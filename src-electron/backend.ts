import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';

export const DEFAULT_OPENSUBSONIC_PORT = 4533;
const FALLBACK_PORT_RANGE_END = 4560;
const SETTINGS_FILENAME = 'navidrome-nimi-settings.json';

const BACKEND_PROXY_PREFIXES = [
  '/api/',
  '/auth/',
  '/rest/',
  '/share/',
  '/backgrounds/',
  '/jellyfin/',
] as const;

const BACKEND_PROXY_EXACT_PATHS = new Set<string>([
  '/ping',
  '/api',
  '/rest',
  '/backgrounds',
]);

const FORWARDED_REQUEST_HEADERS = [
  'content-type',
  'accept',
  'accept-language',
  'authorization',
  'x-nd-authorization',
  'x-nd-client-unique-id',
  'range',
  'if-none-match',
  'if-modified-since',
  'cache-control',
  'last-event-id',
] as const;

export interface NavidromeHostSettings {
  readonly musicFolder?: string;
  readonly preferredPort?: number;
}

export interface NavidromeServerInfo {
  readonly openSubsonicUrl: string;
  readonly port: number;
  readonly musicFolder: string;
  readonly dataFolder: string;
  readonly ffmpegPath: string | null;
  readonly status: 'ready' | 'starting';
}

export interface NavidromeBackendEnvOptions {
  readonly port: number;
  readonly dataFolder: string;
  readonly cacheFolder: string;
  readonly musicFolder: string;
  readonly ffmpegPath?: string | null;
  readonly baseEnv?: NodeJS.ProcessEnv;
}

export interface NavidromeBackendOptions {
  readonly preferredPort?: number;
  readonly musicFolder?: string;
  readonly startupTimeoutMs?: number;
}

export interface LiveAppConfigPayload {
  readonly appConfigLiteral: string;
  readonly version: string;
}

export function shouldProxyToBackend(pathname: string): boolean {
  if (BACKEND_PROXY_EXACT_PATHS.has(pathname)) {
    return true;
  }
  return BACKEND_PROXY_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export function isSandboxProtectedBackendPath(pathname: string): boolean {
  return pathname === '/api'
    || pathname.startsWith('/api/')
    || pathname.startsWith('/auth/')
    || pathname === '/rest'
    || pathname.startsWith('/rest/');
}

export function findFfmpegPath(baseEnv: NodeJS.ProcessEnv = process.env): string | null {
  const explicit = baseEnv.ND_FFMPEGPATH || baseEnv.FFMPEG_PATH;
  if (explicit && existsSync(explicit)) {
    return explicit;
  }

  const exeName = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  const pathEntries = (baseEnv.PATH || '').split(path.delimiter).filter(Boolean);
  for (const dir of pathEntries) {
    const candidate = path.join(dir, exeName);
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  if (process.platform === 'win32') {
    const localAppData = baseEnv.LOCALAPPDATA || '';
    const wingetCandidate = path.join(localAppData, 'Microsoft', 'WinGet', 'Links', 'ffmpeg.exe');
    if (localAppData && existsSync(wingetCandidate)) {
      return wingetCandidate;
    }
  }

  return null;
}

export function buildNavidromeBackendEnv(
  options: NavidromeBackendEnvOptions,
): Record<string, string | undefined> {
  const baseEnv = options.baseEnv ?? process.env;
  const env: Record<string, string | undefined> = {
    HOME: baseEnv.HOME,
    USERPROFILE: baseEnv.USERPROFILE,
    SYSTEMROOT: baseEnv.SYSTEMROOT,
    TEMP: baseEnv.TEMP,
    TMP: baseEnv.TMP,
    TMPDIR: baseEnv.TMPDIR,
    PATH: baseEnv.PATH,
    TZ: baseEnv.TZ,
    LOCALAPPDATA: baseEnv.LOCALAPPDATA,
    ND_ADDRESS: '127.0.0.1',
    ND_PORT: String(options.port),
    ND_DATAFOLDER: options.dataFolder,
    ND_CACHEFOLDER: options.cacheFolder,
    ND_MUSICFOLDER: options.musicFolder,
    ND_ENABLEINSIGHTSCOLLECTOR: 'false',
    ND_ENABLEEXTERNALSERVICES: 'false',
    ND_ENABLEGRAVATAR: 'false',
    ND_AUTOIMPORTPLAYLISTS: 'true',
    ND_SCANNER_SCHEDULE: '0',
    ND_LOGLEVEL: 'info',
    ND_EXTAUTH_TRUSTEDSOURCES: '',
    ND_DEVACTIVITYPANEL: 'true',
    ND_ENABLEFAVOURITES: 'true',
    ND_ENABLESTARRATING: 'true',
    ND_ENABLEDOWNLOADS: 'true',
    ND_ENABLETRANSCODINGCONFIG: 'true',
    ND_ENABLEUSEREDITING: 'true',
  };

  if (options.ffmpegPath) {
    env.ND_FFMPEGPATH = options.ffmpegPath;
  }

  return env;
}

function tryListenPort(port: number): Promise<number | null> {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.once('error', () => {
      resolve(null);
    });
    server.listen({ host: '127.0.0.1', port, exclusive: true }, () => {
      const addr = server.address();
      const boundPort = typeof addr === 'object' && addr ? addr.port : null;
      server.close(() => resolve(boundPort));
    });
  });
}

export async function selectAvailablePort(
  preferredPort: number = DEFAULT_OPENSUBSONIC_PORT,
): Promise<number> {
  if (preferredPort === 0) {
    const ephemeral = await tryListenPort(0);
    if (!ephemeral) {
      throw new Error('Unable to allocate a free loopback port for Navidrome.');
    }
    return ephemeral;
  }

  if (Number.isInteger(preferredPort) && preferredPort > 0 && preferredPort <= 65535) {
    const preferred = await tryListenPort(preferredPort);
    if (preferred !== null) {
      return preferred;
    }
  }

  for (let candidate = DEFAULT_OPENSUBSONIC_PORT; candidate <= FALLBACK_PORT_RANGE_END; candidate += 1) {
    if (candidate === preferredPort) continue;
    const available = await tryListenPort(candidate);
    if (available !== null) {
      return available;
    }
  }

  const fallback = await tryListenPort(0);
  if (!fallback) {
    throw new Error('Unable to allocate a free loopback port for Navidrome.');
  }
  return fallback;
}

export async function loadNavidromeHostSettings(userDataDir: string): Promise<NavidromeHostSettings> {
  const settingsPath = path.join(userDataDir, SETTINGS_FILENAME);
  try {
    const raw = await readFile(settingsPath, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const musicFolder = typeof parsed.musicFolder === 'string' && parsed.musicFolder.trim()
      ? parsed.musicFolder.trim()
      : undefined;
    const preferredPort = typeof parsed.preferredPort === 'number'
      && Number.isInteger(parsed.preferredPort)
      && parsed.preferredPort > 0
      && parsed.preferredPort <= 65535
      ? parsed.preferredPort
      : undefined;
    return { musicFolder, preferredPort };
  } catch {
    return {};
  }
}

const settingsWriteQueues = new Map<string, Promise<void>>();

function canonicalQueueKey(filePath: string): string {
  const resolved = path.resolve(filePath);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function enqueueSerializedFileWrite(filePath: string, task: () => Promise<void>): Promise<void> {
  const key = canonicalQueueKey(filePath);
  const previous = settingsWriteQueues.get(key) ?? Promise.resolve();
  const next = previous.then(task, task);
  const tracked = next.then(
    () => undefined,
    () => undefined,
  );
  settingsWriteQueues.set(key, tracked);
  void tracked.finally(() => {
    if (settingsWriteQueues.get(key) === tracked) {
      settingsWriteQueues.delete(key);
    }
  });
  return next;
}

export async function saveNavidromeHostSettings(
  userDataDir: string,
  settings: NavidromeHostSettings,
): Promise<void> {
  const settingsPath = path.join(userDataDir, SETTINGS_FILENAME);
  await enqueueSerializedFileWrite(settingsPath, async () => {
    await mkdir(userDataDir, { recursive: true, mode: 0o700 });
    const tempPath = path.join(userDataDir, `.${SETTINGS_FILENAME}.${randomUUID()}.tmp`);
    try {
      await writeFile(tempPath, `${JSON.stringify(settings, null, 2)}\n`, {
        encoding: 'utf8',
        mode: 0o600,
      });
      await rename(tempPath, settingsPath);
    } catch (error) {
      await rm(tempPath, { force: true }).catch(() => undefined);
      throw error;
    }
  });
}

export function extractLiveAppConfigFromGoHtml(goHtml: string): LiveAppConfigPayload {
  const configMatch = goHtml.match(/window\.__APP_CONFIG__\s*=\s*("(?:\\.|[^"\\])*")/u);
  const versionMatch = goHtml.match(/Navidrome Music Server - ([^"\n<]+)/u);
  return {
    appConfigLiteral: configMatch?.[1] ?? '"{}"',
    version: versionMatch?.[1]?.trim() || 'v0.60.0',
  };
}

export function hydrateNavidromeIndexHtml(
  html: string,
  liveConfig: LiveAppConfigPayload,
): string {
  return html
    .replace(/\{\{\s*\.AppConfig\s*\}\}/gu, () => liveConfig.appConfigLiteral)
    .replace(/\{\{\s*\.ShareInfo\s*\}\}/gu, () => '""')
    .replace(/\{\{\s*\.Version\s*\}\}/gu, () => liveConfig.version)
    .replace(/\{\{\s*\.ShareURL\s*\}\}/gu, () => '')
    .replace(/\{\{\s*\.ShareDescription\s*\}\}/gu, () => '')
    .replace(/\{\{\s*\.ShareImageURL\s*\}\}/gu, () => '');
}

async function waitForPingReady(
  port: number,
  signal: AbortSignal,
  timeoutMs: number,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  const pingUrl = `http://127.0.0.1:${port}/ping`;

  while (Date.now() < deadline) {
    signal.throwIfAborted();
    try {
      const response = await fetch(pingUrl, {
        method: 'GET',
        signal: AbortSignal.any([signal, AbortSignal.timeout(1500)]),
      });
      if (response.status === 200) {
        return;
      }
    } catch {
      // Server is still booting; retry briefly.
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }

  throw new Error(`Navidrome backend did not respond on ${pingUrl} within ${timeoutMs}ms.`);
}

export class NavidromeBackend {
  private child?: ChildProcessWithoutNullStreams;
  private lifetime = new AbortController();
  private disposed = false;
  private folderMutationEpoch = 0;
  private folderMutationQueue: Promise<void> = Promise.resolve();
  private ready: Promise<NavidromeServerInfo>;
  private activeInfo?: NavidromeServerInfo;
  private readonly ffmpegPath: string | null;
  private readonly startupTimeoutMs: number;

  constructor(
    private readonly appRoot: string,
    private readonly userDataDir: string,
    private readonly packaged: boolean,
    private readonly options: NavidromeBackendOptions = {},
  ) {
    this.ffmpegPath = findFfmpegPath();
    this.startupTimeoutMs = options.startupTimeoutMs ?? 30_000;
    this.ready = this.start();
    this.ready.catch(() => this.stopChildProcess());
  }

  isStopped(): boolean {
    return this.disposed;
  }

  resolveBinaryPath(): string {
    const exeName = process.platform === 'win32' ? 'navidrome.exe' : 'navidrome';
    if (this.packaged) {
      return path.join(process.resourcesPath, 'navidrome-backend', exeName);
    }
    return path.join(this.appRoot, 'dist-electron', 'bin', exeName);
  }

  private async start(overrideMusicFolder?: string): Promise<NavidromeServerInfo> {
    const settings = await loadNavidromeHostSettings(this.userDataDir);
    const dataFolder = path.join(this.userDataDir, 'navidrome-data');
    const cacheFolder = path.join(dataFolder, 'cache');
    const defaultMusicFolder = path.join(this.userDataDir, 'music');
    const musicFolder = overrideMusicFolder
      || this.options.musicFolder
      || (settings.musicFolder && existsSync(settings.musicFolder) ? settings.musicFolder : defaultMusicFolder);

    await mkdir(dataFolder, { recursive: true, mode: 0o700 });
    await mkdir(cacheFolder, { recursive: true, mode: 0o700 });
    await mkdir(musicFolder, { recursive: true, mode: 0o700 });
    this.lifetime.signal.throwIfAborted();

    const binaryPath = this.resolveBinaryPath();
    if (!existsSync(binaryPath)) {
      throw new Error(
        `Navidrome Go backend binary not found at ${binaryPath}. Run "pnpm run build && pnpm run build:backend" first.`,
      );
    }

    const preferredPort = this.options.preferredPort !== undefined
      ? this.options.preferredPort
      : (settings.preferredPort ?? DEFAULT_OPENSUBSONIC_PORT);
    const port = await selectAvailablePort(preferredPort);
    this.lifetime.signal.throwIfAborted();

    if (this.options.preferredPort === undefined) {
      await saveNavidromeHostSettings(this.userDataDir, {
        musicFolder,
        preferredPort: port,
      }).catch(() => undefined);
    }

    const env = buildNavidromeBackendEnv({
      port,
      dataFolder,
      cacheFolder,
      musicFolder,
      ffmpegPath: this.ffmpegPath,
    });

    const child = spawn(binaryPath, [], {
      cwd: dataFolder,
      stdio: 'pipe',
      windowsHide: true,
      env,
    });
    this.child = child;

    let recentStderr = '';
    child.stderr.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8');
      recentStderr = `${recentStderr}${text}`.slice(-2000);
      process.stderr.write(text);
    });
    child.stdout.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8');
      recentStderr = `${recentStderr}${text}`.slice(-2000);
    });

    const processExitController = new AbortController();
    let exitError: Error | null = null;

    child.once('error', (err) => {
      exitError = err;
      processExitController.abort();
    });
    child.once('exit', (code, signal) => {
      exitError = new Error(
        `Navidrome backend exited unexpectedly (${signal || `code ${String(code)}`}).${recentStderr ? `\n${recentStderr}` : ''}`,
      );
      processExitController.abort();
    });

    const bootSignal = AbortSignal.any([this.lifetime.signal, processExitController.signal]);
    try {
      await waitForPingReady(port, bootSignal, this.startupTimeoutMs);
    } catch (err) {
      if (exitError) {
        throw exitError;
      }
      throw err;
    }

    const info: NavidromeServerInfo = {
      openSubsonicUrl: `http://127.0.0.1:${port}`,
      port,
      musicFolder,
      dataFolder,
      ffmpegPath: this.ffmpegPath,
      status: 'ready',
    };
    this.activeInfo = info;
    return info;
  }

  async waitForReady(): Promise<NavidromeServerInfo> {
    return this.ready;
  }

  async waitForPort(): Promise<number> {
    const info = await this.ready;
    return info.port;
  }

  getCurrentInfo(): NavidromeServerInfo | null {
    return this.activeInfo ?? null;
  }

  async fetchLiveAppConfig(): Promise<LiveAppConfigPayload> {
    const info = await this.ready;
    const response = await fetch(`${info.openSubsonicUrl}/app/`, {
      method: 'GET',
      signal: AbortSignal.any([this.lifetime.signal, AbortSignal.timeout(5000)]),
    });
    if (!response.ok) {
      return { appConfigLiteral: '"{}"', version: 'v0.60.0' };
    }
    const html = await response.text();
    return extractLiveAppConfigFromGoHtml(html);
  }

  async updateMusicFolder(nextMusicFolder: string): Promise<NavidromeServerInfo> {
    if (this.disposed) {
      throw new Error('Navidrome backend has been stopped.');
    }
    const normalized = path.resolve(nextMusicFolder);
    if (!existsSync(normalized)) {
      throw new Error(`Selected music folder does not exist: ${normalized}`);
    }

    const mutationEpoch = ++this.folderMutationEpoch;
    const run = this.folderMutationQueue.then(async () => {
      if (this.disposed) {
        throw new Error('Navidrome backend has been stopped.');
      }
      if (mutationEpoch !== this.folderMutationEpoch) {
        throw new Error('Music folder update was superseded by a newer request.');
      }
      const prevPort = this.activeInfo?.port;
      await saveNavidromeHostSettings(this.userDataDir, {
        musicFolder: normalized,
        ...(prevPort ? { preferredPort: prevPort } : {}),
      });
      if (this.disposed || mutationEpoch !== this.folderMutationEpoch) {
        throw new Error(
          this.disposed
            ? 'Navidrome backend has been stopped.'
            : 'Music folder update was superseded by a newer request.',
        );
      }
      await this.stopChildProcessAsync();
      if (this.disposed || mutationEpoch !== this.folderMutationEpoch) {
        throw new Error(
          this.disposed
            ? 'Navidrome backend has been stopped.'
            : 'Music folder update was superseded by a newer request.',
        );
      }
      this.lifetime = new AbortController();
      const nextReady = this.start(normalized);
      this.ready = nextReady;
      nextReady.catch(() => this.stopChildProcess());
      return nextReady;
    });
    this.folderMutationQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  async proxyRequest(pathname: string, search: string, request: Request): Promise<Response> {
    const info = await this.ready;
    const signal = AbortSignal.any([request.signal, this.lifetime.signal]);
    signal.throwIfAborted();

    const targetUrl = new URL(info.openSubsonicUrl);
    targetUrl.pathname = pathname;
    targetUrl.search = search;

    const headers = new Headers();
    for (const name of FORWARDED_REQUEST_HEADERS) {
      const value = request.headers.get(name);
      if (value) {
        headers.set(name, value);
      }
    }

    const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
    const upstream = await fetch(targetUrl, {
      method: request.method,
      headers,
      ...(hasBody ? { body: request.body, duplex: 'half' } : {}),
      signal,
      redirect: 'manual',
    } as RequestInit);

    const responseHeaders = new Headers(upstream.headers);
    responseHeaders.delete('set-cookie');
    responseHeaders.delete('content-encoding');
    responseHeaders.delete('content-length');
    responseHeaders.delete('transfer-encoding');
    responseHeaders.set('x-content-type-options', 'nosniff');
    if (isSandboxProtectedBackendPath(pathname)) {
      responseHeaders.set('content-security-policy', "sandbox; default-src 'none'");
    }

    return new Response(upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  }

  private stopChildProcess(): ChildProcessWithoutNullStreams | undefined {
    if (!this.lifetime.signal.aborted) {
      this.lifetime.abort();
    }
    this.activeInfo = undefined;
    const child = this.child;
    if (child && !child.killed) {
      child.kill();
    }
    this.child = undefined;
    return child;
  }

  private async stopChildProcessAsync(): Promise<void> {
    const child = this.stopChildProcess();
    if (!child || child.exitCode !== null) {
      return;
    }
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 3000);
      child.once('exit', () => {
        clearTimeout(timer);
        resolve();
      });
    });
  }

  stop(): void {
    this.disposed = true;
    this.folderMutationEpoch += 1;
    this.stopChildProcess();
  }

  async stopAsync(): Promise<void> {
    this.disposed = true;
    this.folderMutationEpoch += 1;
    await this.stopChildProcessAsync();
  }
}
