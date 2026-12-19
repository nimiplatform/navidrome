import { describe, expect, it, vi } from 'vitest';
import type { NimiAppIntegrationProvider } from '@nimiplatform/sdk/app';
import {
  MUSIC_CURATOR_SLOT_ID,
  buildLinerNotesMessages,
  buildPlaylistCuratorMessages,
  parseCuratedPlaylistDraft,
  runMusicCuratorStream,
  type NavidromeLibrarySnapshot,
} from './curator.js';
import {
  NAVIDROME_LIBRARY_INTEGRATION_ID,
  NAVIDROME_LIBRARY_OPERATIONS,
  serveNavidromeIntegrationScope,
} from './library-provider.js';

const SAMPLE_LIBRARY: NavidromeLibrarySnapshot = {
  totalSongs: 2,
  totalAlbums: 1,
  tracks: [
    {
      id: 'track-1',
      title: 'Midnight Echo',
      artist: 'Nimi Quartet',
      album: 'Loopback Sessions',
      genre: 'Ambient',
      year: 2026,
      duration: 215,
      playCount: 7,
      starred: true,
    },
    {
      id: 'track-2',
      title: 'Solar Drift',
      artist: 'Nimi Quartet',
      album: 'Loopback Sessions',
      genre: 'Ambient',
      year: 2026,
      duration: 184,
      playCount: 3,
      starred: false,
    },
  ],
  albums: [
    {
      id: 'album-1',
      name: 'Loopback Sessions',
      artist: 'Nimi Quartet',
      genre: 'Ambient',
      year: 2026,
      songCount: 2,
    },
  ],
};

describe('Navidrome AI Music Curator helpers', () => {
  it('builds grounded playlist and liner-notes prompts from real scanned library tracks', () => {
    const playlistMsgs = buildPlaylistCuratorMessages('Late night ambient focus', SAMPLE_LIBRARY);
    expect(playlistMsgs).toHaveLength(2);
    expect(playlistMsgs[0]!.text).toContain('id=track-1');
    expect(playlistMsgs[0]!.text).toContain('Midnight Echo');
    expect(playlistMsgs[1]!.text).toBe('Late night ambient focus');

    const linerMsgs = buildLinerNotesMessages('Write liner notes', SAMPLE_LIBRARY);
    expect(linerMsgs[0]!.text).toContain('Loopback Sessions');
    expect(linerMsgs[0]!.text).toContain('Nimi Quartet');
  });

  it('grounds parsed playlist drafts strictly in real scanned track IDs and drops hallucinated IDs', () => {
    const output = [
      'A nocturnal ambient progression from your scanned catalog.',
      '```json',
      JSON.stringify({
        name: 'Nocturnal Echoes',
        curatorNotes: 'Deep focus vibes.',
        trackIds: ['track-1', 'hallucinated-999', 'track-2', 'track-1'],
      }),
      '```',
    ].join('\n');

    const draft = parseCuratedPlaylistDraft(output, SAMPLE_LIBRARY, 'late night');
    expect(draft).not.toBeNull();
    expect(draft!.name).toBe('Nocturnal Echoes');
    expect(draft!.trackIds).toEqual(['track-1', 'track-2']);
    expect(draft!.tracks.map((t) => t.title)).toEqual(['Midnight Echo', 'Solar Drift']);
  });

  it('streams AI Music Curator output via Nimi Runtime slot music_curator', async () => {
    const deltas: string[] = [];
    const scopeController = new AbortController();
    const fakeRequireRuntime = vi.fn().mockResolvedValue({
      ok: true,
      scope: {
        signal: scopeController.signal,
        client: {
          ai: {
            text: {
              streamTurn: vi.fn().mockResolvedValue({
                cancel: vi.fn(),
                async *[Symbol.asyncIterator]() {
                  yield { type: 'delta', text: 'Warm night flow.\n```json\n' };
                  yield {
                    type: 'delta',
                    text: '{"name":"Night Flow","curatorNotes":"Calm","trackIds":["track-2"]}\n```',
                  };
                  yield { type: 'completed' };
                },
              }),
            },
          },
        },
      },
    });

    const result = await runMusicCuratorStream({
      mode: 'playlist',
      promptText: 'Night flow',
      library: SAMPLE_LIBRARY,
      onDelta: (text) => deltas.push(text),
      requireRuntime: fakeRequireRuntime as never,
    });

    expect(fakeRequireRuntime).toHaveBeenCalledWith({
      feature: 'AI Music Curator',
      action: 'ai',
      slotId: MUSIC_CURATOR_SLOT_ID,
    });
    expect(result.status).toBe('completed');
    if (result.status === 'completed') {
      expect(deltas.length).toBe(2);
      expect(result.draft?.name).toBe('Night Flow');
      expect(result.draft?.trackIds).toEqual(['track-2']);
    }
  });
});

describe('Navidrome library.v1 Integration Provider', () => {
  it('registers io.github.nimiplatform.navidrome.library.v1, dispatches operations, and unregisters on abort', async () => {
    const controller = new AbortController();
    let pollCount = 0;

    const completeProvider = vi.fn().mockResolvedValue(undefined);
    const unregisterProvider = vi.fn().mockResolvedValue(undefined);
    const registerProvider = vi.fn().mockResolvedValue({ targetRef: 'target-navidrome-1' });
    const pollProvider = vi.fn().mockImplementation(async () => {
      pollCount += 1;
      if (pollCount === 1) {
        return {
          calls: [
            {
              callId: 'call-1',
              targetRef: 'target-navidrome-1',
              operation: 'library.server_info',
              inputJson: '{}',
            },
          ],
        };
      }
      controller.abort();
      return { calls: [] };
    });

    const provider = {
      registerProvider,
      pollProvider,
      completeProvider,
      unregisterProvider,
    } as unknown as NimiAppIntegrationProvider;

    const executor = vi.fn().mockResolvedValue({
      openSubsonicUrl: 'http://127.0.0.1:4533',
      port: 4533,
      scannedSongCount: 2,
    });

    await serveNavidromeIntegrationScope(
      provider,
      executor,
      controller.signal,
      () => ({ username: 'admin', token: 'tok', salt: 'slt' }),
    );

    expect(registerProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        integrationId: NAVIDROME_LIBRARY_INTEGRATION_ID,
        operations: [...NAVIDROME_LIBRARY_OPERATIONS],
      }),
    );
    expect(executor).toHaveBeenCalledWith('library.server_info', '{}', {
      username: 'admin',
      token: 'tok',
      salt: 'slt',
    });
    expect(completeProvider).toHaveBeenCalledWith({
      callId: 'call-1',
      resultJson: JSON.stringify({
        openSubsonicUrl: 'http://127.0.0.1:4533',
        port: 4533,
        scannedSongCount: 2,
      }),
      errorCode: '',
    });
    expect(unregisterProvider).toHaveBeenCalledWith({ targetRef: 'target-navidrome-1' });
  });
});
