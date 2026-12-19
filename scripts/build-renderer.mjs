import { cp, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const uiRoot = path.join(appRoot, 'ui');
const viteBin = path.join(uiRoot, 'node_modules', 'vite', 'bin', 'vite.js');
const uiBuildDir = path.join(uiRoot, 'build');
const targetDistDir = path.join(appRoot, 'dist', 'renderer');

if (!existsSync(viteBin)) {
  throw new Error(`Vite CLI not found at ${viteBin}. Run pnpm install first.`);
}

process.stdout.write('[navidrome] Building upstream React Web UI (ui/ -> dist/renderer)...\n');
const result = spawnSync(
  process.execPath,
  [viteBin, 'build'],
  {
    cwd: uiRoot,
    env: {
      ...process.env,
      NODE_ENV: 'production',
    },
    stdio: 'inherit',
    windowsHide: true,
  },
);

if (result.status !== 0) {
  throw result.error || new Error(`Navidrome UI build failed with exit code ${String(result.status)}`);
}

if (!existsSync(path.join(uiBuildDir, 'index.html'))) {
  throw new Error(`Expected built Navidrome UI at ${path.join(uiBuildDir, 'index.html')}`);
}

await rm(targetDistDir, { recursive: true, force: true });
await mkdir(targetDistDir, { recursive: true });
await cp(uiBuildDir, targetDistDir, { recursive: true });
// Keep compiled renderer output strictly under dist/renderer; build-go-backend.mjs stages ui/build during go build.
await rm(uiBuildDir, { recursive: true, force: true });
process.stdout.write(`[navidrome] UI built to ${targetDistDir}\n`);
