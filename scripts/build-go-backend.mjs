import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const forceRebuild = process.argv.includes('--force');
const exeName = process.platform === 'win32' ? 'navidrome.exe' : 'navidrome';
const outDir = path.join(appRoot, 'dist-electron', 'bin');
const outBinary = path.join(outDir, exeName);
const rendererDistDir = path.join(appRoot, 'dist', 'renderer');
const rendererDistIndex = path.join(rendererDistDir, 'index.html');
const uiEmbedDir = path.join(appRoot, 'ui', 'build');

if (!existsSync(rendererDistIndex)) {
  throw new Error(
    `Missing built UI bundle at ${rendererDistIndex}. Run "pnpm run build" before building the Go server binary.`,
  );
}

function resolveGoExecutable() {
  if (process.env.GO_BIN && existsSync(process.env.GO_BIN)) {
    return process.env.GO_BIN;
  }
  if (process.platform === 'win32') {
    const standardPath = 'C:\\Program Files\\Go\\bin\\go.exe';
    if (existsSync(standardPath)) {
      return standardPath;
    }
  }
  return 'go';
}

function resolveWindowsGccDir() {
  if (process.platform !== 'win32') {
    return null;
  }
  if (process.env.CC && existsSync(process.env.CC)) {
    return path.dirname(process.env.CC);
  }
  const pathEntries = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const entry of pathEntries) {
    if (existsSync(path.join(entry, 'gcc.exe'))) {
      return entry;
    }
  }
  const localAppData = process.env.LOCALAPPDATA || '';
  const candidates = [
    'D:\\tools\\w64devkit\\bin',
    path.join(localAppData, 'Microsoft', 'WinGet', 'Links'),
    'C:\\msys64\\mingw64\\bin',
    'C:\\msys64\\ucrt64\\bin',
    'C:\\mingw64\\bin',
    'C:\\TDM-GCC-64\\bin',
  ];
  const wingetPackages = path.join(localAppData, 'Microsoft', 'WinGet', 'Packages');
  if (existsSync(wingetPackages)) {
    for (const entry of readdirSync(wingetPackages, { withFileTypes: true })) {
      if (entry.isDirectory() && /winlibs|mingw|gcc/iu.test(entry.name)) {
        candidates.unshift(
          path.join(wingetPackages, entry.name, 'mingw64', 'bin'),
          path.join(wingetPackages, entry.name, 'mingw32', 'bin'),
        );
      }
    }
  }
  for (const dir of candidates) {
    if (existsSync(path.join(dir, 'gcc.exe'))) {
      return dir;
    }
  }
  return null;
}

function resolveGitSha() {
  const res = spawnSync('git', ['rev-parse', '--short', 'HEAD'], {
    cwd: appRoot,
    encoding: 'utf8',
    windowsHide: true,
  });
  return res.status === 0 && res.stdout.trim() ? res.stdout.trim() : 'nimi';
}

function latestMtimeMs(targetPath) {
  if (!existsSync(targetPath)) {
    return 0;
  }
  const stat = statSync(targetPath);
  if (!stat.isDirectory()) {
    return stat.mtimeMs;
  }
  let latest = stat.mtimeMs;
  for (const entry of readdirSync(targetPath, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist-electron') {
      continue;
    }
    const child = path.join(targetPath, entry.name);
    if (entry.isDirectory()) {
      latest = Math.max(latest, latestMtimeMs(child));
    } else if (
      entry.name.endsWith('.go')
      || entry.name === 'go.mod'
      || entry.name === 'go.sum'
      || targetPath.includes(path.join('dist', 'renderer'))
    ) {
      latest = Math.max(latest, statSync(child).mtimeMs);
    }
  }
  return latest;
}

if (!forceRebuild && existsSync(outBinary)) {
  const binaryMtime = statSync(outBinary).mtimeMs;
  const sourceMtime = Math.max(
    latestMtimeMs(path.join(appRoot, 'package.json')),
    latestMtimeMs(path.join(appRoot, 'main.go')),
    latestMtimeMs(path.join(appRoot, 'go.mod')),
    latestMtimeMs(path.join(appRoot, 'go.sum')),
    latestMtimeMs(path.join(appRoot, 'cmd')),
    latestMtimeMs(path.join(appRoot, 'conf')),
    latestMtimeMs(path.join(appRoot, 'consts')),
    latestMtimeMs(path.join(appRoot, 'core')),
    latestMtimeMs(path.join(appRoot, 'db')),
    latestMtimeMs(path.join(appRoot, 'model')),
    latestMtimeMs(path.join(appRoot, 'persistence')),
    latestMtimeMs(path.join(appRoot, 'scanner')),
    latestMtimeMs(path.join(appRoot, 'server')),
    latestMtimeMs(path.join(appRoot, 'ui', 'embed.go')),
    latestMtimeMs(rendererDistDir),
  );
  if (binaryMtime >= sourceMtime) {
    process.stdout.write(`[navidrome] Go backend binary up-to-date: ${outBinary}\n`);
    process.exit(0);
  }
}

mkdirSync(outDir, { recursive: true });
const pkg = JSON.parse(readFileSync(path.join(appRoot, 'package.json'), 'utf8'));
const version = typeof pkg.version === 'string' && pkg.version ? pkg.version : '0.60.0';
const gitSha = resolveGitSha();
const goBin = resolveGoExecutable();
const gccDir = resolveWindowsGccDir();

if (process.platform === 'win32' && !gccDir) {
  throw new Error(
    'MinGW-w64 gcc.exe not found on PATH or in WinGet/MSYS2 locations. Install WinLibs MinGW-w64 (CGO is required for Navidrome SQLite FTS5).',
  );
}

const env = {
  ...process.env,
  CGO_ENABLED: '1',
  GOTOOLCHAIN: process.env.GOTOOLCHAIN || 'auto',
  ND_ENABLEINSIGHTSCOLLECTOR: 'false',
  ...(gccDir
    ? {
        PATH: `${gccDir}${path.delimiter}${process.env.PATH || ''}`,
        CC: path.join(gccDir, 'gcc.exe'),
      }
    : {}),
};

const ldflags = `-w -s -X github.com/navidrome/navidrome/consts.gitSha=${gitSha} -X github.com/navidrome/navidrome/consts.gitTag=v${version}`;

process.stdout.write(`[navidrome] Staging embedded UI into ui/build and building Go + SQLite + OpenSubsonic binary (${exeName})...\n`);
rmSync(uiEmbedDir, { recursive: true, force: true });
mkdirSync(uiEmbedDir, { recursive: true });
cpSync(rendererDistDir, uiEmbedDir, { recursive: true });

try {
  const result = spawnSync(
    goBin,
    [
      'build',
      '-trimpath',
      '-tags', 'netgo,sqlite_fts5',
      '-ldflags', ldflags,
      '-o', outBinary,
      '.',
    ],
    {
      cwd: appRoot,
      env,
      stdio: 'inherit',
      windowsHide: true,
    },
  );

  if (result.status !== 0) {
    throw result.error || new Error(`Navidrome Go backend build failed with exit code ${String(result.status)}`);
  }
} finally {
  rmSync(uiEmbedDir, { recursive: true, force: true });
}

process.stdout.write(`[navidrome] Built Go backend binary: ${outBinary}\n`);
