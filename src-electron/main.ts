import path from 'node:path';
import { existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { app, BrowserWindow, dialog, ipcMain, Menu, net, protocol, session, shell, webContents } from 'electron';
import { configureNimiElectronAppHostProfile } from '@nimiplatform/kit/shell/electron/host-profile';
import {
  hydrateNavidromeIndexHtml,
  NavidromeBackend,
  shouldProxyToBackend,
} from './backend.js';
import {
  dispatchLibraryIntegrationOperation,
  NavidromeLibraryCompanion,
  type SubsonicAuthCredentials,
} from './library-companion.js';
import { createNavidromeSessionLifecycle } from './session-lifecycle.js';

declare const __NIMI_ELECTRON_PRODUCTION__: boolean;

// Bind user data, session data and temp to the Nimi-assigned Host profile before
// any session, window, or companion process initializes.
try {
  configureNimiElectronAppHostProfile(app);
} catch (error) {
  process.stderr.write(`[nimi-app-host-profile] ${error instanceof Error ? error.message : String(error)}\n`);
  app.exit(78);
  throw error;
}

const {
  createNimiElectronAppChromeHost,
  isAllowedElectronRendererUrl,
  NIMI_ELECTRON_APP_ASSET_PROTOCOL_REGISTRATION,
  registerNimiElectronAppBridge,
} = await import('@nimiplatform/kit/shell/electron/main');

const APP_ID = 'io.github.nimiplatform.navidrome';
const NATIVE_BUNDLE_IDENTIFIER = 'ai.nimi.apps.io.github.nimiplatform.navidrome';
const IS_PRODUCTION_BUNDLE = typeof __NIMI_ELECTRON_PRODUCTION__ !== 'undefined'
  && __NIMI_ELECTRON_PRODUCTION__;
const currentDir = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(currentDir, '..');
const appIconPath = path.join(
  currentDir,
  process.platform === 'win32'
    ? 'app-icon.ico'
    : process.platform === 'darwin'
      ? 'app-icon-macos.png'
      : 'app-icon.png',
);
if (IS_PRODUCTION_BUNDLE && !existsSync(appIconPath)) {
  throw new Error('Packaged App icon is missing.');
}
const windowIcon = existsSync(appIconPath) ? appIconPath : undefined;
const preloadPath = path.join(currentDir, 'preload.cjs');
const productionRendererUrl = 'https://navidrome.invalid/';
const developmentRendererUrl = readDevelopmentRendererUrl();
const rendererUrl = developmentRendererUrl || productionRendererUrl;
const allowedRendererUrls = [rendererUrl];

let resettingRenderer = false;
let rendererResetEpoch = 0;
let quitting = false;
let shutdownCompleted = false;

const sessionLifecycle = createNavidromeSessionLifecycle<NavidromeBackend, NavidromeLibraryCompanion>({
  createBackend: () => new NavidromeBackend(appRoot, app.getPath('userData'), IS_PRODUCTION_BUNDLE),
  createCompanion: (activeBackend) => new NavidromeLibraryCompanion(activeBackend),
  onResetRenderer: (afterTeardown) => {
    resetAccountScopedRenderer(afterTeardown);
  },
});

app.setName('Navidrome');
if (process.platform === 'win32') {
  app.setAppUserModelId(IS_PRODUCTION_BUNDLE ? NATIVE_BUNDLE_IDENTIFIER : `ai.nimi.dev.apps.${APP_ID}`);
}

const chromeHost = createNimiElectronAppChromeHost({
  metadata: { name: 'Navidrome', version: '0.60.0' },
  allowedRendererUrls,
  app,
  titleBarStyle: 'native',
  menu: {
    buildFromTemplate: (template) => Menu.buildFromTemplate(template as Electron.MenuItemConstructorOptions[]),
    setApplicationMenu: (menu) => Menu.setApplicationMenu(menu as Electron.Menu | null),
  },
});

protocol.registerSchemesAsPrivileged([
  NIMI_ELECTRON_APP_ASSET_PROTOCOL_REGISTRATION,
]);

function assertAllowedIpcSender(event: Electron.IpcMainInvokeEvent): void {
  const senderUrl = event.senderFrame?.url || event.sender.getURL();
  if (!isAllowedElectronRendererUrl(senderUrl, allowedRendererUrls)) {
    throw new Error('Unauthorized renderer origin.');
  }
}

void app.whenReady().then(async () => {
  if (process.platform === 'darwin' && !IS_PRODUCTION_BUNDLE && windowIcon) {
    app.dock?.setIcon(windowIcon);
  }

  try {
    const { backend } = await sessionLifecycle.ensureBackend();
    await backend.waitForReady();
  } catch (error) {
    process.stderr.write(`[navidrome-backend] ${error instanceof Error ? error.message : String(error)}\n`);
  }

  registerNimiElectronAppBridge({
    chromeHost,
    appId: APP_ID,
    allowedRendererUrls,
    assetMediaPlatform: { protocol, webRequest: session.defaultSession.webRequest, webContents },
    ipcMain,
    onSessionReady: () => {
      sessionLifecycle.onSessionReady();
    },
    onSessionInvalidated: (cause) => {
      void sessionLifecycle.onSessionInvalidated(cause);
    },
  });

  ipcMain.handle('navidrome:get-server-info', async (event) => {
    assertAllowedIpcSender(event);
    const { backend } = await sessionLifecycle.ensureBackend();
    return backend.waitForReady();
  });

  ipcMain.handle('navidrome:open-music-folder', async (event) => {
    assertAllowedIpcSender(event);
    const activeBackend = sessionLifecycle.getActiveBackend();
    if (!activeBackend) {
      return false;
    }
    const info = await activeBackend.waitForReady();
    const errText = await shell.openPath(info.musicFolder);
    return errText === '';
  });

  ipcMain.handle('navidrome:choose-music-folder', async (event) => {
    assertAllowedIpcSender(event);
    const { backend } = await sessionLifecycle.ensureBackend();
    const current = await backend.waitForReady();
    const targetWindow = BrowserWindow.fromWebContents(event.sender) ?? BrowserWindow.getAllWindows()[0];
    const dialogOptions: Electron.OpenDialogOptions = {
      title: 'Select Music Library Folder',
      defaultPath: current.musicFolder,
      properties: ['openDirectory', 'createDirectory'],
    };
    const picked = targetWindow
      ? await dialog.showOpenDialog(targetWindow, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions);
    if (picked.canceled || picked.filePaths.length === 0) {
      return null;
    }
    const selected = picked.filePaths[0];
    if (!selected) {
      return null;
    }
    return backend.updateMusicFolder(selected);
  });

  ipcMain.handle(
    'navidrome:library-op',
    async (
      event,
      payload: { operation?: unknown; inputJson?: unknown; auth?: SubsonicAuthCredentials | null },
    ) => {
      assertAllowedIpcSender(event);
      const companion = sessionLifecycle.getActiveCompanion();
      if (!companion) {
        throw new Error('NAVIDROME_UNAVAILABLE');
      }
      const operation = typeof payload?.operation === 'string' ? payload.operation : '';
      const inputJson = typeof payload?.inputJson === 'string' ? payload.inputJson : '{}';
      return dispatchLibraryIntegrationOperation(
        companion,
        operation,
        inputJson,
        payload?.auth ?? null,
      );
    },
  );

  const renderer = new URL(rendererUrl);
  protocol.handle(renderer.protocol.slice(0, -1), async (request) => {
    const url = new URL(request.url);
    if (url.host !== renderer.host) {
      return new Response(null, { status: 403 });
    }

    if (shouldProxyToBackend(url.pathname)) {
      const origin = request.headers.get('origin');
      if ((origin && origin !== renderer.origin) || request.headers.get('sec-fetch-site') === 'cross-site') {
        return new Response(null, { status: 403 });
      }
      if (sessionLifecycle.isQuitting()) {
        return Response.json(
          { error: 'Navidrome local music server is not running.' },
          { status: 503 },
        );
      }
      try {
        const { backend } = await sessionLifecycle.ensureBackend();
        return await backend.proxyRequest(url.pathname, url.search, request);
      } catch (error) {
        process.stderr.write(`[navidrome-proxy] ${error instanceof Error ? error.message : String(error)}\n`);
        return Response.json(
          { error: 'Navidrome local music server is temporarily unavailable.' },
          { status: 503 },
        );
      }
    }

    const isRootHtml = url.pathname === '/' || url.pathname === '/index.html' || url.pathname === '/app' || url.pathname === '/app/';

    if (developmentRendererUrl) {
      if (isRootHtml && request.method === 'GET') {
        const devHtmlRequest = url.pathname === '/' || url.pathname === '/index.html'
          ? request
          : new Request(new URL('/', renderer.origin), { method: 'GET', headers: request.headers });
        const devRes = await net.fetch(devHtmlRequest, { bypassCustomProtocolHandlers: true });
        if (devRes.ok) {
          const rawHtml = await devRes.text();
          const liveConfig = await sessionLifecycle.ensureBackend()
            .then(({ backend }) => backend.fetchLiveAppConfig())
            .catch(() => ({ appConfigLiteral: '"{}"', version: 'v0.60.0' }));
          const hydrated = hydrateNavidromeIndexHtml(rawHtml, liveConfig);
          const headers = new Headers(devRes.headers);
          headers.delete('content-length');
          headers.delete('content-encoding');
          headers.set('content-type', 'text/html; charset=utf-8');
          headers.set('cache-control', 'no-store');
          return new Response(hydrated, { status: devRes.status, headers });
        }
        return devRes;
      }
      return net.fetch(request, { bypassCustomProtocolHandlers: true });
    }

    const baseDir = path.join(appRoot, 'dist', 'renderer');
    if (isRootHtml) {
      const indexFile = path.join(baseDir, 'index.html');
      if (!existsSync(indexFile)) {
        return new Response(null, { status: 404 });
      }
      const rawHtml = await readFile(indexFile, 'utf8');
      const liveConfig = await sessionLifecycle.ensureBackend()
        .then(({ backend }) => backend.fetchLiveAppConfig())
        .catch(() => ({ appConfigLiteral: '"{}"', version: 'v0.60.0' }));
      const hydrated = hydrateNavidromeIndexHtml(rawHtml, liveConfig);
      return new Response(hydrated, {
        status: 200,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-store',
        },
      });
    }

    const normalizedPath = url.pathname.startsWith('/app/')
      ? url.pathname.slice('/app'.length)
      : url.pathname;
    let requestedPath: string;
    try {
      requestedPath = decodeURIComponent(normalizedPath);
    } catch {
      return new Response(null, { status: 400 });
    }
    if (requestedPath.includes('\0')) {
      return new Response(null, { status: 400 });
    }
    const resolvedFile = path.resolve(baseDir, `.${requestedPath}`);
    const normalizedBase = path.resolve(baseDir);
    const within = process.platform === 'win32'
      ? resolvedFile.toLowerCase().startsWith(`${normalizedBase.toLowerCase()}${path.sep}`)
      : resolvedFile.startsWith(`${normalizedBase}${path.sep}`);
    if (within && existsSync(resolvedFile) && statSync(resolvedFile).isFile()) {
      return net.fetch(pathToFileURL(resolvedFile).href);
    }

    return new Response(null, { status: 404 });
  });

  await createMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && !resettingRenderer && BrowserWindow.getAllWindows().length === 0) {
    app.quit();
  }
});

app.on('before-quit', (event) => {
  quitting = true;
  if (shutdownCompleted) {
    return;
  }
  event.preventDefault();
  void Promise.race([
    sessionLifecycle.shutdown(),
    new Promise<void>((resolve) => setTimeout(resolve, 1500)),
  ]).finally(() => {
    shutdownCompleted = true;
    app.exit(0);
  });
});

// Unconditionally tears down renderer windows after sessionLifecycle stops the
// Navidrome backend and library companion; recreates a clean window once the
// previous backend process has cleanly exited (unless the app is quitting).
function resetAccountScopedRenderer(afterTeardown?: Promise<void>): void {
  const windows = BrowserWindow.getAllWindows();
  if (quitting || windows.length === 0) {
    return;
  }
  const myResetEpoch = ++rendererResetEpoch;
  resettingRenderer = true;
  for (const win of windows) {
    win.destroy();
  }
  void Promise.resolve(afterTeardown)
    .catch(() => undefined)
    .then(async () => {
      if (quitting || myResetEpoch !== rendererResetEpoch) {
        return;
      }
      await createMainWindow();
    })
    .catch((error: unknown) => {
      process.stderr.write(`[nimi-app-session-reset] ${error instanceof Error ? error.message : String(error)}\n`);
    })
    .finally(() => {
      if (myResetEpoch === rendererResetEpoch) {
        resettingRenderer = false;
      }
    });
}

async function createMainWindow(): Promise<void> {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 480,
    minHeight: 600,
    title: 'Navidrome',
    icon: windowIcon,
    autoHideMenuBar: true,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  chromeHost.bindWindow(win);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    try {
      const parsed = new URL(url);
      if (!isAllowedElectronRendererUrl(url, allowedRendererUrls) || shouldProxyToBackend(parsed.pathname)) {
        event.preventDefault();
      }
    } catch {
      event.preventDefault();
    }
  });
  try {
    await win.loadURL(rendererUrl);
  } catch (error) {
    if (!win.isDestroyed()) {
      throw error;
    }
  }
}

function readDevelopmentRendererUrl(): string {
  const flag = '--nimi-dev-renderer-url';
  const prefix = '--nimi-dev-renderer-url=';
  const hasDevelopmentRendererArgument = process.argv.some((value) => value === flag || value.startsWith(prefix));
  if (IS_PRODUCTION_BUNDLE && hasDevelopmentRendererArgument) {
    throw new Error('The production Electron bundle rejects --nimi-dev-renderer-url.');
  }
  if (process.argv.includes(flag)) {
    throw new Error('Nimi development renderer URL is missing.');
  }
  const values = process.argv.filter((value) => value.startsWith(prefix));
  if (values.length === 0) {
    return '';
  }
  if (values.length !== 1) {
    throw new Error('Nimi development renderer URL must be singular.');
  }
  const selected = values[0];
  if (!selected) {
    throw new Error('Nimi development renderer URL is missing.');
  }
  const raw = selected.slice(prefix.length);
  const parsed = new URL(raw);
  if (
    parsed.protocol !== 'http:'
    || !['127.0.0.1', 'localhost', '[::1]', '::1'].includes(parsed.hostname.toLowerCase())
    || !parsed.port
    || parsed.username
    || parsed.password
    || (parsed.pathname !== '/' && parsed.pathname !== '')
    || parsed.search
    || parsed.hash
  ) {
    throw new Error('Nimi development renderer URL must be exact loopback.');
  }
  return parsed.origin;
}
