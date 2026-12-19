import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const uiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workboxDir = path.join(uiRoot, 'public', '3rdparty', 'workbox');
const tempDir = path.join(uiRoot, 'build', '3rdparty');

const filesToCopy = [
  'workbox-sw.js',
  'workbox-core.prod.js',
  'workbox-strategies.prod.js',
  'workbox-routing.prod.js',
  'workbox-navigation-preload.prod.js',
  'workbox-precaching.prod.js',
];

const require = createRequire(import.meta.url);
let copyWorkboxLibraries;
try {
  ({ copyWorkboxLibraries } = require('workbox-build'));
} catch {
  // workbox-build may not be present during partial workspace installs; skip safely.
  process.exit(0);
}

rmSync(workboxDir, { recursive: true, force: true });
mkdirSync(tempDir, { recursive: true });
const copiedRelDir = await copyWorkboxLibraries(tempDir);
const copiedFullDir = path.isAbsolute(copiedRelDir)
  ? copiedRelDir
  : path.join(tempDir, copiedRelDir);

const resolvedSourceDir = existsSync(copiedFullDir)
  ? copiedFullDir
  : path.join(
      tempDir,
      readdirSync(tempDir).find((name) => name.startsWith('workbox-')) || '',
    );

mkdirSync(workboxDir, { recursive: true });
for (const fileName of filesToCopy) {
  const src = path.join(resolvedSourceDir, fileName);
  if (existsSync(src)) {
    cpSync(src, path.join(workboxDir, fileName));
  }
}

for (const entry of readdirSync(tempDir)) {
  if (entry.startsWith('workbox-')) {
    rmSync(path.join(tempDir, entry), { recursive: true, force: true });
  }
}
