import { describe, expect, it, vi } from 'vitest';
import type { NimiAppIntegrationProvider } from '@nimiplatform/sdk/app';
import { createSeedLibrary } from '@/music/seed';
import {
  dispatchNavidromeMusicOperation,
  NAVIDROME_GET_NOW_PLAYING_OP,
  NAVIDROME_LIST_PLAYLISTS_OP,
  NAVIDROME_MUSIC_INTEGRATION_ID,
  NAVIDROME_MUSIC_OPERATIONS,
  requestNavidromeIntegrationRuntime,
  serveNavidromeIntegrationScope,
  type MusicGetNowPlayingOutput,
  type MusicListPlaylistsOutput,
  type NavidromeIntegrationStateReader,
} from './nimi-integrations';

function makeReader(): NavidromeIntegrationStateReader {
  const lib = createSeedLibrary();
  return {
    readLibrary: () => lib,
    readNowPlaying: () => ({
      playing: true,
      currentTimeSec: 42.5,
      durationSec: 214,
      track: lib.tracks[0],
      eqPreset: 'late-night',
      volume: 0.78,
      queueLength: lib.queueTrackIds.length,
    }),
  };
}

describe('Navidrome Cross-App Music Integration Provider', () => {
  it('declares NimiIntegrationProviderOperation metadata with retryPolicy none and supportsCancel false', () => {
    expect(NAVIDROME_MUSIC_INTEGRATION_ID).toBe('io.github.nimiplatform.navidrome.music.v1');
    expect(NAVIDROME_MUSIC_OPERATIONS).toHaveLength(2);
    for (const op of NAVIDROME_MUSIC_OPERATIONS) {
      expect(op.retryPolicy).toBe('none');
      expect(op.supportsCancel).toBe(false);
      expect(op.effect).toBe('read');
      expect(() => JSON.parse(op.inputSchemaJson)).not.toThrow();
      expect(() => JSON.parse(op.outputSchemaJson)).not.toThrow();
    }
    expect(NAVIDROME_MUSIC_OPERATIONS.map((o) => o.name)).toEqual([
      'music.list_playlists',
      'music.get_now_playing',
    ]);
  });

  it('serves music.list_playlists with kind filter and includeTracks option', () => {
    const reader = makeReader();
    const all = dispatchNavidromeMusicOperation(
      reader,
      NAVIDROME_LIST_PLAYLISTS_OP,
      JSON.stringify({ includeTracks: true }),
    ) as MusicListPlaylistsOutput;

    expect(all.totalPlaylists).toBe(4);
    expect(all.playlists[0].tracks?.length).toBeGreaterThan(0);

    const smartOnly = dispatchNavidromeMusicOperation(
      reader,
      NAVIDROME_LIST_PLAYLISTS_OP,
      JSON.stringify({ kind: 'smart', search: 'focus' }),
    ) as MusicListPlaylistsOutput;
    expect(smartOnly.totalPlaylists).toBe(1);
    expect(smartOnly.playlists[0].name).toBe('Late Night Focus');
  });

  it('serves music.get_now_playing with active track, playback state, EQ preset, and scrobbles', () => {
    const reader = makeReader();
    const out = dispatchNavidromeMusicOperation(
      reader,
      NAVIDROME_GET_NOW_PLAYING_OP,
      '{}',
    ) as MusicGetNowPlayingOutput;

    expect(out.playing).toBe(true);
    expect(out.currentTimeSec).toBe(42.5);
    expect(out.eqPreset).toBe('late-night');
    expect(out.track?.id).toBe('trk-01');
    expect(out.track?.codecBadge).toBe('FLAC 24-bit/96kHz');
    expect(out.recentScrobbles.length).toBe(5);
  });

  it('rejects malformed input JSON and unsupported operations with structured error codes', () => {
    const reader = makeReader();
    expect(() =>
      dispatchNavidromeMusicOperation(reader, NAVIDROME_LIST_PLAYLISTS_OP, '{bad-json'),
    ).toThrow('NAVIDROME_INVALID_INPUT');
    expect(() =>
      dispatchNavidromeMusicOperation(reader, 'music.delete_library', '{}'),
    ).toThrow('NAVIDROME_UNSUPPORTED_OPERATION');
  });

  it('registers provider, responds to polled calls, and unregisters cleanly on abort', async () => {
    const reader = makeReader();
    const controller = new AbortController();
    const completed: Array<{ callId: string; resultJson: string; errorCode: string }> = [];

    let pollCount = 0;
    const provider: NimiAppIntegrationProvider = {
      registerProvider: vi.fn().mockResolvedValue({ targetRef: 'target-nd-1' }),
      unregisterProvider: vi.fn().mockResolvedValue(undefined),
      pollProvider: vi.fn().mockImplementation(async () => {
        pollCount += 1;
        if (pollCount === 1) {
          return {
            calls: [
              {
                callId: 'call-1',
                targetRef: 'target-nd-1',
                operation: NAVIDROME_GET_NOW_PLAYING_OP,
                inputJson: '{}',
              },
            ],
          };
        }
        controller.abort();
        return { calls: [] };
      }),
      completeProvider: vi.fn().mockImplementation(async (req) => {
        completed.push(req);
      }),
    };

    await serveNavidromeIntegrationScope(provider, reader, controller.signal);

    expect(provider.registerProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        integrationId: 'io.github.nimiplatform.navidrome.music.v1',
      }),
    );
    expect(completed).toHaveLength(1);
    expect(completed[0].errorCode).toBe('');
    const parsed = JSON.parse(completed[0].resultJson) as MusicGetNowPlayingOutput;
    expect(parsed.track?.title).toBe('Rain on Platform 9');
    expect(provider.unregisterProvider).toHaveBeenCalledWith({ targetRef: 'target-nd-1' });
  });

  it('omits action when calling requireNimiRuntime for integration requests', async () => {
    const mockRequire = vi.fn().mockResolvedValue({ ok: false, reason: 'disconnected' });
    await requestNavidromeIntegrationRuntime({
      feature: 'Navidrome Music Integration',
      silent: true,
      requireRuntimeFn: mockRequire,
    });
    expect(mockRequire).toHaveBeenCalledTimes(1);
    const passedOpts = mockRequire.mock.calls[0][0] as Record<string, unknown>;
    expect(passedOpts.feature).toBe('Navidrome Music Integration');
    expect('action' in passedOpts).toBe(false);
  });
});
