import {
  isNimiConnectionRequiredResult,
  requireNimiRuntime,
  type NimiRequireRuntimeBlockedResult,
} from '@nimiplatform/app-shell';
import type { NimiLocalAppTextMessage } from '@nimiplatform/sdk';
import { registerActiveNimiOperation } from './runtime-lifecycle.js';

export const MUSIC_CURATOR_SLOT_ID = 'music_curator';

export type CuratorMode = 'playlist' | 'liner_notes';

export interface ScannedTrackContext {
  readonly id: string;
  readonly title: string;
  readonly artist: string;
  readonly album: string;
  readonly genre?: string;
  readonly year?: number;
  readonly duration: number;
  readonly playCount?: number;
  readonly starred?: boolean;
  readonly rating?: number;
}

export interface ScannedAlbumContext {
  readonly id: string;
  readonly name: string;
  readonly artist: string;
  readonly genre?: string;
  readonly year?: number;
  readonly songCount?: number;
}

export interface NavidromeLibrarySnapshot {
  readonly totalSongs: number;
  readonly totalAlbums: number;
  readonly tracks: readonly ScannedTrackContext[];
  readonly albums: readonly ScannedAlbumContext[];
}

export interface CuratedPlaylistDraft {
  readonly name: string;
  readonly curatorNotes: string;
  readonly trackIds: readonly string[];
  readonly tracks: readonly ScannedTrackContext[];
}

export type MusicCuratorRunResult =
  | {
      readonly status: 'completed';
      readonly text: string;
      readonly draft: CuratedPlaylistDraft | null;
    }
  | {
      readonly status: 'canceled';
      readonly text: string;
    }
  | {
      readonly status: 'connection-required';
      readonly blocked: NimiRequireRuntimeBlockedResult;
    }
  | {
      readonly status: 'failed';
      readonly message: string;
      readonly text: string;
    };

function formatDurationSec(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function buildPlaylistCuratorMessages(
  promptText: string,
  library: NavidromeLibrarySnapshot,
): NimiLocalAppTextMessage[] {
  const catalogLines = library.tracks.length > 0
    ? library.tracks
        .slice(0, 120)
        .map((t) => {
          const meta: string[] = [
            `id=${t.id}`,
            `"${t.title}"`,
            `by ${t.artist || 'Unknown Artist'}`,
            `album="${t.album || 'Unknown Album'}"`,
            formatDurationSec(t.duration),
          ];
          if (t.genre) meta.push(`genre=${t.genre}`);
          if (t.year) meta.push(`year=${t.year}`);
          if (t.playCount) meta.push(`plays=${t.playCount}`);
          if (t.starred) meta.push('starred');
          if (t.rating) meta.push(`rating=${t.rating}/5`);
          return `- ${meta.join(' | ')}`;
        })
        .join('\n')
    : '- (No scanned tracks found yet)';

  const systemText = [
    'You are the Navidrome AI Music Curator.',
    'Build a cohesive playlist grounded STRICTLY in the user\'s real scanned Navidrome tracks below.',
    'NEVER invent tracks or IDs that are not present in the catalog list.',
    '',
    `Scanned Library Summary: ${library.totalSongs} songs across ${library.totalAlbums} albums.`,
    'Available Scanned Tracks:',
    catalogLines,
    '',
    'Respond with 1–2 concise sentences of curator notes followed by a fenced ```json block with this exact schema:',
    '{',
    '  "name": "Late Night Analog Focus",',
    '  "curatorNotes": "A warm, cohesive progression built from your scanned tracks.",',
    '  "trackIds": ["<exact id from Available Scanned Tracks>"]',
    '}',
    'Select between 1 and 20 tracks (or all matching tracks if the library is small). Use ONLY exact IDs from Available Scanned Tracks.',
  ].join('\n');

  const userRequest = promptText.trim()
    || 'Curate a balanced, cohesive listening session from my scanned music library.';

  return [
    { role: 'system', text: systemText },
    { role: 'user', text: userRequest },
  ];
}

export function buildLinerNotesMessages(
  promptText: string,
  library: NavidromeLibrarySnapshot,
): NimiLocalAppTextMessage[] {
  const albumLines = library.albums.length > 0
    ? library.albums
        .slice(0, 40)
        .map((a) => `- "${a.name}" by ${a.artist || 'Unknown Artist'}${a.year ? ` (${a.year})` : ''}${a.genre ? ` · ${a.genre}` : ''}`)
        .join('\n')
    : '- No scanned albums yet';

  const topTrackLines = library.tracks.length > 0
    ? library.tracks
        .slice(0, 40)
        .map((t) => `- "${t.title}" — ${t.artist} [${t.album}]${t.genre ? ` (${t.genre})` : ''}${t.playCount ? ` · ${t.playCount} plays` : ''}${t.starred ? ' ★' : ''}`)
        .join('\n')
    : '- No scanned tracks yet';

  const systemText = [
    'You are the Navidrome AI Music Curator & Musicologist.',
    'Write concise, insightful album liner notes or a listening taste profile grounded strictly in the user\'s real scanned Navidrome catalog below.',
    'Never fabricate albums, artists, or play statistics that are not listed below.',
    '',
    `Library Overview: ${library.totalSongs} songs across ${library.totalAlbums} albums.`,
    'Albums:',
    albumLines,
    '',
    'Highlighted Tracks:',
    topTrackLines,
  ].join('\n');

  const userQuestion = promptText.trim()
    || 'Write rich musicologist liner notes and a listening taste profile based on my Navidrome library.';

  return [
    { role: 'system', text: systemText },
    { role: 'user', text: userQuestion },
  ];
}

function extractJsonObject(rawText: string): Record<string, unknown> | null {
  const fencedMatches = [...rawText.matchAll(/```(?:json)?\s*([\s\S]*?)```/giu)];
  for (const match of fencedMatches) {
    const body = match[1]?.trim();
    if (!body) continue;
    try {
      const parsed: unknown = JSON.parse(body);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Try next block.
    }
  }

  const firstBrace = rawText.indexOf('{');
  const lastBrace = rawText.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    try {
      const parsed: unknown = JSON.parse(rawText.slice(firstBrace, lastBrace + 1));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }

  return null;
}

export function parseCuratedPlaylistDraft(
  rawOutput: string,
  library: NavidromeLibrarySnapshot,
  fallbackPrompt = '',
): CuratedPlaylistDraft | null {
  if (library.tracks.length === 0) {
    return null;
  }

  const byId = new Map(library.tracks.map((track) => [track.id, track]));
  const parsed = extractJsonObject(rawOutput);
  const selectedIds: string[] = [];
  const seen = new Set<string>();

  if (parsed && Array.isArray(parsed.trackIds)) {
    for (const rawId of parsed.trackIds) {
      if (typeof rawId !== 'string') continue;
      const trimmed = rawId.trim();
      if (byId.has(trimmed) && !seen.has(trimmed)) {
        seen.add(trimmed);
        selectedIds.push(trimmed);
      }
    }
  }

  // Secondary title matching if the model cited track titles instead of IDs.
  if (selectedIds.length === 0) {
    const lowerOutput = rawOutput.toLowerCase();
    for (const track of library.tracks) {
      if (track.title && lowerOutput.includes(track.title.toLowerCase()) && !seen.has(track.id)) {
        seen.add(track.id);
        selectedIds.push(track.id);
      }
    }
  }

  // If the model returned notes without exact IDs/titles, ground fallback in library tracks.
  if (selectedIds.length === 0) {
    for (const track of library.tracks.slice(0, Math.min(12, library.tracks.length))) {
      selectedIds.push(track.id);
    }
  }

  const rawName = typeof parsed?.name === 'string' && parsed.name.trim()
    ? parsed.name.trim().slice(0, 100)
    : (fallbackPrompt.trim().slice(0, 60) || 'AI Curated Mix');
  const curatorNotes = typeof parsed?.curatorNotes === 'string' && parsed.curatorNotes.trim()
    ? parsed.curatorNotes.trim()
    : rawOutput.replace(/```(?:json)?[\s\S]*?```/giu, '').trim();

  const tracks = selectedIds
    .map((id) => byId.get(id))
    .filter((item): item is ScannedTrackContext => Boolean(item));

  return {
    name: rawName,
    curatorNotes,
    trackIds: tracks.map((t) => t.id),
    tracks,
  };
}

export interface RunMusicCuratorStreamOptions {
  readonly mode: CuratorMode;
  readonly promptText: string;
  readonly library: NavidromeLibrarySnapshot;
  readonly signal?: AbortSignal;
  readonly onDelta?: (accumulatedText: string) => void;
  readonly requireRuntime?: typeof requireNimiRuntime;
}

export async function runMusicCuratorStream(
  options: RunMusicCuratorStreamOptions,
): Promise<MusicCuratorRunResult> {
  const requireRuntime = options.requireRuntime ?? requireNimiRuntime;
  const runtimeResult = await requireRuntime({
    feature: 'AI Music Curator',
    action: 'ai',
    slotId: MUSIC_CURATOR_SLOT_ID,
  });

  if (isNimiConnectionRequiredResult(runtimeResult)) {
    return {
      status: 'connection-required',
      blocked: runtimeResult,
    };
  }

  if (!runtimeResult.ok) {
    return {
      status: 'failed',
      message: 'Nimi Runtime is unavailable.',
      text: '',
    };
  }

  const { scope } = runtimeResult;
  const messages = options.mode === 'playlist'
    ? buildPlaylistCuratorMessages(options.promptText, options.library)
    : buildLinerNotesMessages(options.promptText, options.library);

  if (options.signal?.aborted || scope.signal.aborted) {
    return { status: 'canceled', text: '' };
  }

  const stream = await scope.client.ai.text.streamTurn({
    selection: { slotId: MUSIC_CURATOR_SLOT_ID },
    messages,
    temperature: options.mode === 'playlist' ? 0.35 : 0.55,
    maxTokens: 1400,
  });

  let accumulated = '';
  let canceled = false;

  const cancelStream = (): void => {
    if (canceled) return;
    canceled = true;
    void Promise.resolve(stream.cancel()).catch(() => undefined);
  };

  const unregisterActiveOp = registerActiveNimiOperation(cancelStream);
  options.signal?.addEventListener('abort', cancelStream, { once: true });
  scope.signal.addEventListener('abort', cancelStream, { once: true });

  try {
    for await (const event of stream) {
      if (canceled || options.signal?.aborted || scope.signal.aborted) {
        cancelStream();
        return { status: 'canceled', text: accumulated };
      }

      if (event.type === 'delta') {
        accumulated += event.text;
        options.onDelta?.(accumulated);
      } else if (event.type === 'failed') {
        return {
          status: 'failed',
          message: event.actionHint || event.reasonCode || 'AI curation failed.',
          text: accumulated,
        };
      } else if (event.type === 'completed') {
        break;
      }
    }

    if (canceled || options.signal?.aborted || scope.signal.aborted) {
      return { status: 'canceled', text: accumulated };
    }

    const draft = options.mode === 'playlist'
      ? parseCuratedPlaylistDraft(accumulated, options.library, options.promptText)
      : null;

    return {
      status: 'completed',
      text: accumulated,
      draft,
    };
  } catch (error) {
    if (canceled || options.signal?.aborted || scope.signal.aborted) {
      return { status: 'canceled', text: accumulated };
    }
    return {
      status: 'failed',
      message: error instanceof Error ? error.message : 'AI request failed.',
      text: accumulated,
    };
  } finally {
    unregisterActiveOp();
    options.signal?.removeEventListener('abort', cancelStream);
    scope.signal.removeEventListener('abort', cancelStream);
  }
}
