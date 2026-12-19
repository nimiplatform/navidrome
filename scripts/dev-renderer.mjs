import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const uiRoot = path.join(appRoot, 'ui');
const viteBin = path.join(uiRoot, 'node_modules', 'vite', 'bin', 'vite.js');

if (!existsSync(viteBin)) {
  throw new Error(`Vite CLI not found at ${viteBin}. Run pnpm install first.`);
}

const extraArgs = process.argv.slice(2);
const child = spawn(
  process.execPath,
  [viteBin, '--host', '127.0.0.1', '--port', '4481', '--strictPort', ...extraArgs],
  {
    cwd: uiRoot,
    env: {
      ...process.env,
      PORT: '4481',
      NIMI_DEV_RENDERER: '1',
    },
    stdio: 'inherit',
  },
);

const forwardSignal = (signal) => {
  if (!child.killed) {
    child.kill(signal);
  }
};

process.on('SIGINT', () => forwardSignal('SIGINT'));
process.on('SIGTERM', () => forwardSignal('SIGTERM'));

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
