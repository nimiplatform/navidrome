import {
  getNimiShell,
  requireNimiRuntime,
  waitForNimiShell,
  type NimiAppScope,
  type NimiRequireRuntimeOptions,
  type NimiRequireRuntimeResult,
  type NimiShellElement,
} from '@nimiplatform/app-shell';
import type {
  NimiAppIntegrationProvider,
  NimiIntegrationProviderOperation,
} from '@nimiplatform/sdk/app';
import { resolvePlaylistTracks } from '@/music/engine';
import { loadLibraryFromStorage } from '@/music/seed';
import type { NavidromeLibraryState, NowPlayingSnapshot } from '@/music/types';

export const NAVIDROME_MUSIC_INTEGRATION_ID = 'io.github.nimiplatform.navidrome.music.v1';
export const NAVIDROME_MUSIC_DISPLAY_NAME = 'Navidrome · High-Fidelity Music Studio';
export const NAVIDROME_LIST_PLAYLISTS_OP = 'music.list_playlists';
export const NAVIDROME_GET_NOW_PLAYING_OP = 'music.get_now_playing';

export interface MusicListPlaylistsInput {
  readonly kind?: 'smart' | 'custom' | 'ai';
  readonly search?: string;
  readonly includeTracks?: boolean;
}

export interface MusicListPlaylistsOutput {
  readonly totalPlaylists: number;
  readonly playlists: readonly {
    readonly id: string;
    readonly name: string;
    readonly kind: 'smart' | 'custom' | 'ai';
    readonly description: string;
    readonly trackCount: number;
    readonly totalDurationSec: number;
    readonly recommendedEqPreset: string | null;
    readonly tracks?: readonly {
      readonly id: string;
      readonly title: string;
      readonly artist: string;
      readonly album: string;
      readonly bpm: number;
      readonly codecBadge: string;
      readonly durationSec: number;
    }[];
  }[];
}

export interface MusicGetNowPlayingOutput {
  readonly playing: boolean;
  readonly currentTimeSec: number;
  readonly durationSec: number;
  readonly eqPreset: string;
  readonly volume: number;
  readonly queueLength: number;
  readonly track: {
    readonly id: string;
    readonly title: string;
    readonly artist: string;
    readonly album: string;
    readonly genre: string;
    readonly bpm: number;
    readonly codecBadge: string;
    readonly favorite: boolean;
    readonly rating: number;
    readonly playCount: number;
  } | null;
  readonly recentScrobbles: readonly {
    readonly trackId: string;
    readonly title: string;
    readonly artist: string;
    readonly playedAt: string;
  }[];
}

export interface NavidromeIntegrationStateReader {
  readonly readLibrary: () => NavidromeLibraryState;
  readonly readNowPlaying: () => NowPlayingSnapshot;
}

const LIST_PLAYLISTS_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    kind: { type: 'string', enum: ['smart', 'custom', 'ai'] },
    search: { type: 'string', maxLength: 128 },
    includeTracks: { type: 'boolean' },
  },
});

const LIST_PLAYLISTS_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    totalPlaylists: { type: 'integer' },
    playlists: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          kind: { type: 'string' },
          description: { type: 'string' },
          trackCount: { type: 'integer' },
          totalDurationSec: { type: 'integer' },
          recommendedEqPreset: { type: ['string', 'null'] },
          tracks: { type: 'array', items: { type: 'object' } },
        },
        required: [
          'id',
          'name',
          'kind',
          'description',
          'trackCount',
          'totalDurationSec',
          'recommendedEqPreset',
        ],
      },
    },
  },
  required: ['totalPlaylists', 'playlists'],
});

const GET_NOW_PLAYING_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {},
});

const GET_NOW_PLAYING_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    playing: { type: 'boolean' },
    currentTimeSec: { type: 'number' },
    durationSec: { type: 'number' },
    eqPreset: { type: 'string' },
    volume: { type: 'number' },
    queueLength: { type: 'integer' },
    track: { type: ['object', 'null'] },
    recentScrobbles: { type: 'array', items: { type: 'object' } },
  },
  required: [
    'playing',
    'currentTimeSec',
    'durationSec',
    'eqPreset',
    'volume',
    'queueLength',
    'track',
    'recentScrobbles',
  ],
});

export const NAVIDROME_MUSIC_OPERATIONS: readonly NimiIntegrationProviderOperation[] =
  Object.freeze([
    {
      name: NAVIDROME_LIST_PLAYLISTS_OP,
      displayName: 'List Navidrome smart, custom, and AI playlists',
      description:
        'Return Navidrome smart playlists, custom playlists, and AI-curated playlists with resolved track counts, durations, and optional tracklists.',
      inputSchemaJson: LIST_PLAYLISTS_INPUT_SCHEMA,
      outputSchemaJson: LIST_PLAYLISTS_OUTPUT_SCHEMA,
      effect: 'read',
      supportsCancel: false,
      retryPolicy: 'none',
    },
    {
      name: NAVIDROME_GET_NOW_PLAYING_OP,
      displayName: 'Get Navidrome now-playing track and playback state',
      description:
        'Return the active track metadata, playback status, position, active EQ preset, play queue size, and recent scrobble history.',
      inputSchemaJson: GET_NOW_PLAYING_INPUT_SCHEMA,
      outputSchemaJson: GET_NOW_PLAYING_OUTPUT_SCHEMA,
      effect: 'read',
      supportsCancel: false,
      retryPolicy: 'none',
    },
  ]);

export function selectPlaylistsSnapshot(
  library: NavidromeLibraryState,
  input: MusicListPlaylistsInput = {},
): MusicListPlaylistsOutput {
  const searchNeedle = input.search?.trim().toLowerCase() ?? '';
  const includeTracks = Boolean(input.includeTracks);

  const filtered = library.playlists.filter((pl) => {
    if (input.kind && pl.kind !== input.kind) return false;
    if (searchNeedle) {
      const hay = `${pl.name} ${pl.description} ${pl.kind}`.toLowerCase();
      if (!hay.includes(searchNeedle)) return false;
    }
    return true;
  });

  const playlists = filtered.map((pl) => {
    const resolved = resolvePlaylistTracks(pl, library.tracks);
    const totalDurationSec = resolved.reduce((sum, t) => sum + Math.round(t.durationSec), 0);
    return {
      id: pl.id,
      name: pl.name,
      kind: pl.kind,
      description: pl.description,
      trackCount: resolved.length,
      totalDurationSec,
      recommendedEqPreset: pl.recommendedEqPreset ?? null,
      ...(includeTracks
        ? {
            tracks: resolved.map((t) => ({
              id: t.id,
              title: t.title,
              artist: t.artist,
              album: t.album,
              bpm: t.bpm,
              codecBadge: t.codecBadge,
              durationSec: Math.round(t.durationSec),
            })),
          }
        : {}),
    };
  });

  return {
    totalPlaylists: playlists.length,
    playlists,
  };
}

export function selectNowPlayingSnapshot(
  library: NavidromeLibraryState,
  nowPlaying: NowPlayingSnapshot,
): MusicGetNowPlayingOutput {
  const fallbackTrack = library.currentTrackId
    ? library.tracks.find((t) => t.id === library.currentTrackId) ?? null
    : null;
  const activeTrack = nowPlaying.track ?? fallbackTrack;

  return {
    playing: nowPlaying.playing,
    currentTimeSec: Math.round(nowPlaying.currentTimeSec * 10) / 10,
    durationSec: Math.round(
      (nowPlaying.durationSec > 0 ? nowPlaying.durationSec : activeTrack?.durationSec ?? 0) * 10,
    ) / 10,
    eqPreset: nowPlaying.eqPreset,
    volume: Math.round(nowPlaying.volume * 100) / 100,
    queueLength: nowPlaying.queueLength,
    track: activeTrack
      ? {
          id: activeTrack.id,
          title: activeTrack.title,
          artist: activeTrack.artist,
          album: activeTrack.album,
          genre: activeTrack.genre,
          bpm: activeTrack.bpm,
          codecBadge: activeTrack.codecBadge,
          favorite: activeTrack.favorite,
          rating: activeTrack.rating,
          playCount: activeTrack.playCount,
        }
      : null,
    recentScrobbles: library.scrobbles.slice(0, 5).map((s) => ({
      trackId: s.trackId,
      title: s.title,
      artist: s.artist,
      playedAt: s.playedAt,
    })),
  };
}

export function dispatchNavidromeMusicOperation(
  reader: NavidromeIntegrationStateReader,
  operation: string,
  inputJson: string,
): unknown {
  let parsed: unknown = {};
  if (inputJson && inputJson.trim()) {
    try {
      parsed = JSON.parse(inputJson);
    } catch {
      throw new Error('NAVIDROME_INVALID_INPUT');
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('NAVIDROME_INVALID_INPUT');
  }
  const obj = parsed as Record<string, unknown>;

  if (operation === NAVIDROME_LIST_PLAYLISTS_OP) {
    const kind =
      obj.kind === 'smart' || obj.kind === 'custom' || obj.kind === 'ai'
        ? obj.kind
        : undefined;
    return selectPlaylistsSnapshot(reader.readLibrary(), {
      kind,
      search: typeof obj.search === 'string' ? obj.search : undefined,
      includeTracks: typeof obj.includeTracks === 'boolean' ? obj.includeTracks : undefined,
    });
  }

  if (operation === NAVIDROME_GET_NOW_PLAYING_OP) {
    return selectNowPlayingSnapshot(reader.readLibrary(), reader.readNowPlaying());
  }

  throw new Error('NAVIDROME_UNSUPPORTED_OPERATION');
}

export async function serveNavidromeIntegrationScope(
  provider: NimiAppIntegrationProvider,
  reader: NavidromeIntegrationStateReader,
  signal: AbortSignal,
): Promise<void> {
  const target = await provider.registerProvider({
    integrationId: NAVIDROME_MUSIC_INTEGRATION_ID,
    displayName: NAVIDROME_MUSIC_DISPLAY_NAME,
    skill:
      'List Navidrome smart, custom, and AI playlists and query the currently playing track, playback position, EQ preset, queue size, and recent scrobbles.',
    operations: [...NAVIDROME_MUSIC_OPERATIONS],
  });

  try {
    while (!signal.aborted) {
      let batch;
      try {
        batch = await provider.pollProvider({ waitMs: 25000 });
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
          const payload = dispatchNavidromeMusicOperation(
            reader,
            call.operation,
            call.inputJson,
          );
          resultJson = JSON.stringify(payload);
        } catch (cause) {
          resultJson = '';
          errorCode =
            cause instanceof Error && /^NAVIDROME_[A-Z_]+$/.test(cause.message)
              ? cause.message
              : 'NAVIDROME_OPERATION_FAILED';
        }
        if (!signal.aborted) {
          await provider
            .completeProvider({
              callId: call.callId,
              resultJson,
              errorCode,
            })
            .catch(() => undefined);
        }
      }
    }
  } finally {
    await provider
      .unregisterProvider({ targetRef: target.targetRef })
      .catch(() => undefined);
  }
}

/**
 * Resolves the integration provider directly from `scope.client.integration`
 * without importing runtime code from `@nimiplatform/sdk`.
 */
export function resolveIntegrationProviderFromScope(
  scope: NimiAppScope,
): NimiAppIntegrationProvider | null {
  const candidate = (
    scope.client as { integration?: Partial<NimiAppIntegrationProvider> }
  ).integration;
  if (
    candidate &&
    typeof candidate.registerProvider === 'function' &&
    typeof candidate.unregisterProvider === 'function' &&
    typeof candidate.pollProvider === 'function' &&
    typeof candidate.completeProvider === 'function'
  ) {
    return candidate as NimiAppIntegrationProvider;
  }
  return null;
}

/**
 * Optional on-demand runtime helper for integration operations.
 * Intentionally omits `action` when calling `requireNimiRuntime` per Nimi integration rules.
 */
export async function requestNavidromeIntegrationRuntime(
  options: {
    readonly feature?: string;
    readonly silent?: boolean;
    readonly signal?: AbortSignal;
    readonly requireRuntimeFn?: (
      opts?: NimiRequireRuntimeOptions,
    ) => Promise<NimiRequireRuntimeResult>;
  } = {},
): Promise<NimiRequireRuntimeResult> {
  const requireFn = options.requireRuntimeFn ?? requireNimiRuntime;
  return requireFn({
    feature: options.feature ?? 'Navidrome Music Integration',
    silent: options.silent,
    signal: options.signal,
  });
}

/**
 * Passively attaches to `<nimi-shell>` and serves `io.github.nimiplatform.navidrome.music.v1`
 * whenever a connected Runtime scope exposes `scope.client.integration`.
 */
export function attachNavidromeIntegrationProvider(
  options: {
    readonly shell?: NimiShellElement | null;
    readonly reader?: NavidromeIntegrationStateReader;
  } = {},
): () => void {
  const reader: NavidromeIntegrationStateReader = options.reader ?? {
    readLibrary: () => loadLibraryFromStorage(),
    readNowPlaying: () => {
      const lib = loadLibraryFromStorage();
      const track = lib.currentTrackId
        ? lib.tracks.find((t) => t.id === lib.currentTrackId) ?? null
        : null;
      return {
        playing: false,
        currentTimeSec: 0,
        durationSec: track?.durationSec ?? 0,
        track,
        eqPreset: lib.eqPreset,
        volume: lib.volume,
        queueLength: lib.queueTrackIds.length,
      };
    },
  };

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

    const provider = resolveIntegrationProviderFromScope(scope);
    if (!provider) return;

    const controller = new AbortController();
    activeController = controller;
    activeScopeRef = scope;

    const onScopeAbort = () => controller.abort();
    scope.signal.addEventListener('abort', onScopeAbort, { once: true });

    void serveNavidromeIntegrationScope(provider, reader, controller.signal)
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

  const onDisconnected = (): void => {
    stopCurrent();
  };

  const onRevoked = (): void => {
    stopCurrent();
  };

  const bind = (shell: NimiShellElement): void => {
    if (disposed || boundShell === shell) return;
    boundShell = shell;
    shell.addEventListener('nimi:scope-change', onScopeChange);
    shell.addEventListener('nimi:disconnected', onDisconnected);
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
      boundShell.removeEventListener('nimi:disconnected', onDisconnected);
      boundShell.removeEventListener('nimi:revoked', onRevoked);
      boundShell = null;
    }
  };
}
