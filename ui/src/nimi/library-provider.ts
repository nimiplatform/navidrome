import {
  getNimiShell,
  waitForNimiShell,
  type NimiAppScope,
  type NimiShellElement,
} from '@nimiplatform/app-shell';
import {
  getLocalIntegrationProvider,
  type NimiAppIntegrationProvider,
  type NimiIntegrationProviderOperation,
} from '@nimiplatform/sdk/app';

export const NAVIDROME_LIBRARY_INTEGRATION_ID = 'io.github.nimiplatform.navidrome.library.v1';
export const NAVIDROME_LIBRARY_DISPLAY_NAME = 'Navidrome · Music Library';

export interface RendererSubsonicAuth {
  readonly username: string;
  readonly token: string;
  readonly salt: string;
}

export interface NavidromeHostBridge {
  readonly getServerInfo: () => Promise<{
    readonly openSubsonicUrl: string;
    readonly port: number;
    readonly musicFolder: string;
    readonly dataFolder: string;
    readonly ffmpegPath: string | null;
    readonly status: 'ready' | 'starting';
  }>;
  readonly chooseMusicFolder: () => Promise<{
    readonly openSubsonicUrl: string;
    readonly port: number;
    readonly musicFolder: string;
    readonly dataFolder: string;
    readonly ffmpegPath: string | null;
    readonly status: 'ready' | 'starting';
  } | null>;
  readonly openMusicFolder: () => Promise<boolean>;
  readonly invokeLibraryOperation: (
    operation: string,
    inputJson: string,
    auth: RendererSubsonicAuth | null,
  ) => Promise<unknown>;
}

const SERVER_INFO_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {},
});

const SERVER_INFO_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    openSubsonicUrl: { type: 'string' },
    port: { type: 'number' },
    musicFolder: { type: 'string' },
    status: { type: 'string' },
    serverVersion: { type: 'string' },
    openSubsonicVersion: { type: 'string' },
    authenticated: { type: 'boolean' },
    scanning: { type: 'boolean' },
    scannedSongCount: { type: 'number' },
    scannedAlbumCount: { type: 'number' },
    scannedArtistCount: { type: 'number' },
    playlistCount: { type: 'number' },
  },
  required: [
    'openSubsonicUrl',
    'port',
    'musicFolder',
    'status',
    'serverVersion',
    'openSubsonicVersion',
    'authenticated',
    'scanning',
    'scannedSongCount',
    'scannedAlbumCount',
    'scannedArtistCount',
    'playlistCount',
  ],
});

const SEARCH_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    query: { type: 'string', maxLength: 256 },
    artistCount: { type: 'number', minimum: 0, maximum: 100 },
    albumCount: { type: 'number', minimum: 0, maximum: 100 },
    songCount: { type: 'number', minimum: 0, maximum: 200 },
  },
  required: ['query'],
});

const SEARCH_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    query: { type: 'string' },
    artists: { type: 'array', items: { type: 'object' } },
    albums: { type: 'array', items: { type: 'object' } },
    songs: { type: 'array', items: { type: 'object' } },
  },
  required: ['query', 'artists', 'albums', 'songs'],
});

const LIST_PLAYLISTS_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {},
});

const LIST_PLAYLISTS_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    playlists: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          songCount: { type: 'number' },
          duration: { type: 'number' },
          public: { type: 'boolean' },
        },
      },
    },
  },
  required: ['playlists'],
});

const CREATE_PLAYLIST_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    name: { type: 'string', minLength: 1, maxLength: 128 },
    songIds: {
      type: 'array',
      items: { type: 'string' },
      maxItems: 500,
    },
  },
  required: ['name'],
});

const CREATE_PLAYLIST_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    ok: { type: 'boolean' },
    playlist: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        name: { type: 'string' },
        songCount: { type: 'number' },
        duration: { type: 'number' },
        public: { type: 'boolean' },
      },
      required: ['id', 'name', 'songCount', 'duration', 'public'],
    },
  },
  required: ['ok', 'playlist'],
});

export const NAVIDROME_LIBRARY_OPERATIONS: readonly NimiIntegrationProviderOperation[] = Object.freeze([
  {
    name: 'library.server_info',
    displayName: 'Get local Navidrome server info',
    description: 'Return the local loopback OpenSubsonic URL, music folder path, and live scanned library statistics.',
    inputSchemaJson: SERVER_INFO_INPUT_SCHEMA,
    outputSchemaJson: SERVER_INFO_OUTPUT_SCHEMA,
    effect: 'read',
    supportsCancel: false,
    retryPolicy: 'none',
  },
  {
    name: 'library.search',
    displayName: 'Search scanned Navidrome music library',
    description: 'Search real scanned artists, albums, and songs in the local Navidrome catalog via OpenSubsonic search3.',
    inputSchemaJson: SEARCH_INPUT_SCHEMA,
    outputSchemaJson: SEARCH_OUTPUT_SCHEMA,
    effect: 'read',
    supportsCancel: false,
    retryPolicy: 'none',
  },
  {
    name: 'library.list_playlists',
    displayName: 'List Navidrome playlists',
    description: 'List saved playlists stored in the local Navidrome SQLite database via OpenSubsonic getPlaylists.',
    inputSchemaJson: LIST_PLAYLISTS_INPUT_SCHEMA,
    outputSchemaJson: LIST_PLAYLISTS_OUTPUT_SCHEMA,
    effect: 'read',
    supportsCancel: false,
    retryPolicy: 'none',
  },
  {
    name: 'library.create_playlist',
    displayName: 'Create a Navidrome playlist',
    description: 'Create a new playlist with scanned Navidrome track IDs directly inside the local Navidrome SQLite database.',
    inputSchemaJson: CREATE_PLAYLIST_INPUT_SCHEMA,
    outputSchemaJson: CREATE_PLAYLIST_OUTPUT_SCHEMA,
    effect: 'write',
    supportsCancel: false,
    retryPolicy: 'none',
  },
]);

export function readStoredSubsonicAuth(): RendererSubsonicAuth | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const username = localStorage.getItem('username')?.trim() || '';
    const token = localStorage.getItem('subsonic-token')?.trim() || '';
    const salt = localStorage.getItem('subsonic-salt')?.trim() || '';
    if (!username || !token || !salt) {
      return null;
    }
    return { username, token, salt };
  } catch {
    return null;
  }
}

export function getNavidromeHostBridge(): NavidromeHostBridge | null {
  const win = typeof window !== 'undefined'
    ? (window as unknown as { navidromeHost?: NavidromeHostBridge })
    : undefined;
  return win?.navidromeHost ?? null;
}

export type LibraryOperationExecutor = (
  operation: string,
  inputJson: string,
  auth: RendererSubsonicAuth | null,
) => Promise<unknown>;

async function defaultExecutor(
  operation: string,
  inputJson: string,
  auth: RendererSubsonicAuth | null,
): Promise<unknown> {
  const host = getNavidromeHostBridge();
  if (!host) {
    throw new Error('NAVIDROME_HOST_UNAVAILABLE');
  }
  return host.invokeLibraryOperation(operation, inputJson, auth);
}

export async function serveNavidromeIntegrationScope(
  provider: NimiAppIntegrationProvider,
  executor: LibraryOperationExecutor,
  signal: AbortSignal,
  readAuth: () => RendererSubsonicAuth | null = readStoredSubsonicAuth,
): Promise<void> {
  const target = await provider.registerProvider({
    integrationId: NAVIDROME_LIBRARY_INTEGRATION_ID,
    displayName: NAVIDROME_LIBRARY_DISPLAY_NAME,
    skill: 'Inspect the local Navidrome OpenSubsonic music server, search scanned artists/albums/tracks, list playlists, and create playlists directly in Navidrome SQLite.',
    operations: [...NAVIDROME_LIBRARY_OPERATIONS],
  });

  try {
    while (!signal.aborted) {
      let batch;
      try {
        batch = await provider.pollProvider({ waitMs: 25_000 });
      } catch {
        if (signal.aborted) break;
        await new Promise((resolve) => setTimeout(resolve, 1500));
        continue;
      }

      for (const call of batch.calls) {
        if (signal.aborted) return;
        let resultJson = '';
        let errorCode = '';
        try {
          if (call.targetRef !== target.targetRef) {
            throw new Error('NAVIDROME_TARGET_MISMATCH');
          }
          const payload = await executor(call.operation, call.inputJson, readAuth());
          resultJson = JSON.stringify(payload);
        } catch (cause) {
          resultJson = '';
          const message = cause instanceof Error ? cause.message : '';
          const codeMatch = message.match(/NAVIDROME_[A-Z_]+/u);
          errorCode = codeMatch ? codeMatch[0] : 'NAVIDROME_OPERATION_FAILED';
        }
        if (!signal.aborted) {
          await provider.completeProvider({
            callId: call.callId,
            resultJson,
            errorCode,
          }).catch(() => undefined);
        }
      }
    }
  } finally {
    await provider.unregisterProvider({ targetRef: target.targetRef }).catch(() => undefined);
  }
}

/**
 * Passively attaches to `<nimi-shell>` and registers Navidrome as a local
 * `integration.provide` provider whenever the Runtime scope is connected.
 * Never opens Nimi Center or interrupts local/offline usage.
 */
export function attachNavidromeIntegrationProvider(
  options: {
    readonly shell?: NimiShellElement | null;
    readonly executor?: LibraryOperationExecutor;
    readonly readAuth?: () => RendererSubsonicAuth | null;
  } = {},
): () => void {
  const executor = options.executor ?? defaultExecutor;
  const readAuth = options.readAuth ?? readStoredSubsonicAuth;

  let disposed = false;
  let activeController: AbortController | null = null;
  let activeScopeRef: NimiAppScope | null = null;
  let boundShell: NimiShellElement | null = null;

  const stopCurrent = (): void => {
    activeController?.abort();
    activeController = null;
    activeScopeRef = null;
  };

  const startForScope = (scope: NimiAppScope | null | undefined): void => {
    if (disposed) return;
    if (!scope || scope.signal.aborted) {
      stopCurrent();
      return;
    }
    if (activeScopeRef === scope) return;
    stopCurrent();

    const provider = getLocalIntegrationProvider(scope.client);
    if (!provider) return;

    const controller = new AbortController();
    activeController = controller;
    activeScopeRef = scope;

    const onScopeAbort = () => controller.abort();
    scope.signal.addEventListener('abort', onScopeAbort, { once: true });

    void serveNavidromeIntegrationScope(provider, executor, controller.signal, readAuth)
      .catch(() => {
        // Provider unavailable or integration.provide not active on this session.
      })
      .finally(() => {
        scope.signal.removeEventListener('abort', onScopeAbort);
        if (activeController === controller) {
          activeController = null;
          activeScopeRef = null;
        }
      });
  };

  const onScopeChange = (event: Event): void => {
    const detail = (event as CustomEvent<{ scope?: NimiAppScope | null }>).detail;
    startForScope(detail?.scope ?? null);
  };

  const onRevoked = (): void => {
    stopCurrent();
  };

  const bind = (shell: NimiShellElement): void => {
    if (disposed || boundShell === shell) return;
    boundShell = shell;
    shell.addEventListener('nimi:scope-change', onScopeChange);
    shell.addEventListener('nimi:revoked', onRevoked);
    startForScope(shell.scope);
  };

  const immediate = options.shell ?? getNimiShell();
  if (immediate) {
    bind(immediate);
  } else if (typeof document !== 'undefined') {
    void waitForNimiShell({ timeoutMs: 15_000 })
      .then((shell) => bind(shell))
      .catch(() => undefined);
  }

  return () => {
    disposed = true;
    stopCurrent();
    if (boundShell) {
      boundShell.removeEventListener('nimi:scope-change', onScopeChange);
      boundShell.removeEventListener('nimi:revoked', onRevoked);
      boundShell = null;
    }
  };
}
