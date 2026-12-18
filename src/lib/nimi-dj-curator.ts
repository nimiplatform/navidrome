import type { NimiLocalAppTextMessage } from '@nimiplatform/sdk/app';
import { buildArtistSummaries, EQ_PRESETS } from '@/music/engine';
import type { Album, EqPresetId, NavidromeLibraryState, Track } from '@/music/types';

export const SAMPLE_CURATOR_PROMPT =
  'Rainy midnight coding session — atmospheric ambient and mellow lo-fi under 100 BPM';

export interface CuratedPlaylistDraft {
  readonly name: string;
  readonly curatorNotes: string;
  readonly trackIds: readonly string[];
  readonly recommendedEqPreset: Exclude<EqPresetId, 'custom'>;
  readonly droppedUnknownIds: readonly string[];
}

export interface ValidatedPlaylistProposal {
  readonly valid: boolean;
  readonly draft: CuratedPlaylistDraft | null;
  readonly errorSummary: string | null;
}

export interface LinerNotesHighlight {
  readonly heading: string;
  readonly detail: string;
  readonly tag: string;
}

export interface ParsedLinerNotes {
  readonly headline: string;
  readonly essay: string;
  readonly highlights: readonly LinerNotesHighlight[];
  readonly recommendedEqPreset?: Exclude<EqPresetId, 'custom'>;
}

const VALID_EQ_PRESET_IDS = new Set<string>(EQ_PRESETS.map((p) => p.id));

export function normalizeRecommendedEqPreset(
  raw: unknown,
): Exclude<EqPresetId, 'custom'> {
  if (typeof raw !== 'string') return 'studio';
  const cleaned = raw.trim().toLowerCase().replace(/[\s_]+/g, '-');
  if (VALID_EQ_PRESET_IDS.has(cleaned)) {
    return cleaned as Exclude<EqPresetId, 'custom'>;
  }
  if (cleaned.includes('bass')) return 'bass-boost';
  if (cleaned.includes('vocal')) return 'vocal';
  if (cleaned.includes('night') || cleaned.includes('warm') || cleaned.includes('lofi')) {
    return 'late-night';
  }
  if (cleaned.includes('flat') || cleaned.includes('neutral')) return 'flat';
  return 'studio';
}

export function extractJsonBlock(rawText: string): string | null {
  const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]?.trim()) {
    return fenced[1].trim();
  }
  const firstBrace = rawText.indexOf('{');
  const firstBracket = rawText.indexOf('[');
  const start =
    firstBracket >= 0 && (firstBrace < 0 || firstBracket < firstBrace)
      ? firstBracket
      : firstBrace;
  if (start < 0) return null;
  const closeChar = rawText[start] === '[' ? ']' : '}';
  const end = rawText.lastIndexOf(closeChar);
  if (end <= start) return null;
  return rawText.slice(start, end + 1).trim();
}

export function buildPlaylistCuratorMessages(
  vibePrompt: string,
  tracks: readonly Track[],
): readonly NimiLocalAppTextMessage[] {
  const catalog = tracks.map((t) => ({
    id: t.id,
    title: t.title,
    artist: t.artist,
    album: t.album,
    genre: t.genre,
    bpm: t.bpm,
    moods: t.moods,
    codec: t.codecBadge,
    rating: t.rating,
    favorite: t.favorite,
    playCount: t.playCount,
  }));

  return [
    {
      role: 'system',
      text: [
        'You are the Navidrome AI Music Curator & Smart Playlist Sommelier.',
        'Select and sequence ONLY tracks that actually exist in the supplied local music catalog.',
        'Never invent or alter track IDs. Every entry in "trackIds" MUST match an exact "id" from the catalog.',
        'Order the selected tracks thoughtfully by tempo, harmonic mood, and energy flow.',
        '',
        'Return ONLY a strict ```json object with this exact shape:',
        '{',
        '  "name": "Evocative Playlist Title (3-6 words)",',
        '  "curatorNotes": "2 concise sentences explaining the sonic arc and why these library tracks fit the vibe.",',
        '  "trackIds": ["trk-01", "trk-04", "trk-02", "trk-12"],',
        '  "recommendedEqPreset": "flat | bass-boost | vocal | studio | late-night"',
        '}',
        '',
        'Rules:',
        '- Choose 3 to 8 tracks from the catalog that genuinely match the mood, activity, or BPM constraints.',
        '- Use exact track IDs only (e.g. "trk-01").',
        '- Allowed recommendedEqPreset values: flat, bass-boost, vocal, studio, late-night.',
      ].join('\n'),
    },
    {
      role: 'user',
      text: `Requested mood / activity:\n${vibePrompt.trim()}\n\nLocal Navidrome Library Catalog:\n${JSON.stringify(catalog, null, 2)}`,
    },
  ];
}

/**
 * Parses and strictly grounds an AI-generated playlist proposal against the local track library.
 * Strips hallucinated/non-existent IDs, deduplicates tracks, and supports exact title fallback
 * only if a string unambiguously matches a real library track title.
 */
export function parseCuratedPlaylistProposal(
  rawText: string,
  libraryTracks: readonly Track[],
): ValidatedPlaylistProposal {
  const jsonText = extractJsonBlock(rawText);
  if (!jsonText) {
    return {
      valid: false,
      draft: null,
      errorSummary:
        'Could not find a structured JSON playlist in the AI response. Try describing the mood, genre, or BPM range.',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return {
      valid: false,
      draft: null,
      errorSummary: 'The AI response contained malformed JSON. Please retry playlist curation.',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      valid: false,
      draft: null,
      errorSummary: 'AI response must be a JSON object with name, curatorNotes, and trackIds.',
    };
  }

  const obj = parsed as Record<string, unknown>;
  const name =
    typeof obj.name === 'string' && obj.name.trim()
      ? obj.name.trim()
      : typeof obj.title === 'string' && obj.title.trim()
        ? obj.title.trim()
        : '';

  const curatorNotes =
    typeof obj.curatorNotes === 'string' && obj.curatorNotes.trim()
      ? obj.curatorNotes.trim()
      : typeof obj.notes === 'string' && obj.notes.trim()
        ? obj.notes.trim()
        : typeof obj.description === 'string' && obj.description.trim()
          ? obj.description.trim()
          : 'Curated from your local Navidrome catalog.';

  const rawList: unknown[] = Array.isArray(obj.trackIds)
    ? obj.trackIds
    : Array.isArray(obj.track_ids)
      ? obj.track_ids
      : Array.isArray(obj.tracks)
        ? obj.tracks
        : [];

  const byId = new Map(libraryTracks.map((t) => [t.id.toLowerCase(), t]));
  const byTitle = new Map(libraryTracks.map((t) => [t.title.toLowerCase(), t]));

  const groundedIds: string[] = [];
  const seen = new Set<string>();
  const droppedUnknownIds: string[] = [];

  for (const item of rawList) {
    const candidate =
      typeof item === 'string'
        ? item.trim()
        : item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string'
          ? ((item as { id: string }).id).trim()
          : '';
    if (!candidate) continue;

    const matched =
      byId.get(candidate.toLowerCase()) ?? byTitle.get(candidate.toLowerCase()) ?? null;

    if (matched) {
      if (!seen.has(matched.id)) {
        seen.add(matched.id);
        groundedIds.push(matched.id);
      }
    } else {
      droppedUnknownIds.push(candidate);
    }
  }

  if (!name) {
    return {
      valid: false,
      draft: null,
      errorSummary: 'Curated playlist JSON is missing a playlist name.',
    };
  }

  if (groundedIds.length === 0) {
    return {
      valid: false,
      draft: null,
      errorSummary:
        'None of the suggested track IDs matched tracks in your local library. Please try curating again.',
    };
  }

  const recommendedEqPreset = normalizeRecommendedEqPreset(
    obj.recommendedEqPreset ?? obj.recommended_eq_preset ?? obj.eqPreset,
  );

  return {
    valid: true,
    draft: {
      name,
      curatorNotes,
      trackIds: groundedIds,
      recommendedEqPreset,
      droppedUnknownIds,
    },
    errorSummary: null,
  };
}

export function buildLinerNotesMessages(
  library: NavidromeLibraryState,
  selectedAlbum: Album | null,
  focusPrompt: string = '',
): readonly NimiLocalAppTextMessage[] {
  const artists = buildArtistSummaries(library.tracks, library.albums);
  const topTracks = [...library.tracks]
    .sort((a, b) => b.playCount - a.playCount || b.rating - a.rating)
    .slice(0, 8)
    .map((t) => ({
      title: t.title,
      artist: t.artist,
      album: t.album,
      genre: t.genre,
      bpm: t.bpm,
      codec: t.codecBadge,
      rating: t.rating,
      favorite: t.favorite,
      playCount: t.playCount,
    }));

  const albumContext = selectedAlbum
    ? {
        album: {
          title: selectedAlbum.title,
          artist: selectedAlbum.artist,
          year: selectedAlbum.year,
          genre: selectedAlbum.genre,
          codec: selectedAlbum.codecBadge,
          existingNotes: selectedAlbum.linerNotes,
        },
        tracks: library.tracks
          .filter((t) => t.albumId === selectedAlbum.id)
          .sort((a, b) => a.trackNumber - b.trackNumber)
          .map((t) => ({
            trackNumber: t.trackNumber,
            title: t.title,
            bpm: t.bpm,
            moods: t.moods,
            rating: t.rating,
            playCount: t.playCount,
          })),
      }
    : null;

  const snapshot = {
    totalTracks: library.tracks.length,
    totalAlbums: library.albums.length,
    totalScrobbles: library.scrobbles.length,
    activeEqPreset: library.eqPreset,
    favoriteArtists: artists.map((a) => ({
      name: a.name,
      primaryGenre: a.primaryGenre,
      totalPlays: a.totalPlays,
      favoriteCount: a.favoriteCount,
      codec: a.topCodecBadge,
    })),
    topPlayedTracks: topTracks,
    focusedAlbum: albumContext,
  };

  const goal = focusPrompt.trim()
    ? `Musicologist focus: ${focusPrompt.trim()}`
    : selectedAlbum
      ? `Write authentic musicologist liner notes for "${selectedAlbum.title}" by ${selectedAlbum.artist} and explain how it anchors the listener's taste profile.`
      : 'Analyze the listener taste profile across favorite artists, play counts, genres, and codec preferences, and write collector-grade listening notes.';

  return [
    {
      role: 'system',
      text: [
        'You are a musicologist and hi-fi vinyl liner-notes writer for Navidrome.',
        'Base every observation strictly on the supplied JSON library snapshot. Never invent artists, albums, or play counts.',
        'Return a crisp ```json object with this exact shape:',
        '{',
        '  "headline": "Short evocative title for the liner notes or taste profile",',
        '  "essay": "1-2 paragraphs of rich, grounded musicologist liner notes referencing actual artists, tracks, genres, and sonic texture.",',
        '  "recommendedEqPreset": "flat | bass-boost | vocal | studio | late-night",',
        '  "highlights": [',
        '    { "heading": "Sonic Signature", "tag": "Genre / BPM", "detail": "Concise grounded observation" }',
        '  ]',
        '}',
      ].join('\n'),
    },
    {
      role: 'user',
      text: `${goal}\n\nNavidrome Listening Profile Snapshot:\n${JSON.stringify(snapshot, null, 2)}`,
    },
  ];
}

export function parseLinerNotesResponse(rawText: string): ParsedLinerNotes {
  const jsonText = extractJsonBlock(rawText);
  if (jsonText) {
    try {
      const parsed = JSON.parse(jsonText) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const headline =
          typeof parsed.headline === 'string' && parsed.headline.trim()
            ? parsed.headline.trim()
            : 'Studio Liner Notes';
        const essay =
          typeof parsed.essay === 'string' && parsed.essay.trim()
            ? parsed.essay.trim()
            : '';
        const highlights: LinerNotesHighlight[] = [];
        if (Array.isArray(parsed.highlights)) {
          for (const item of parsed.highlights) {
            if (!item || typeof item !== 'object') continue;
            const rec = item as Record<string, unknown>;
            const heading = typeof rec.heading === 'string' ? rec.heading.trim() : '';
            const detail = typeof rec.detail === 'string' ? rec.detail.trim() : '';
            const tag = typeof rec.tag === 'string' ? rec.tag.trim() : 'Insight';
            if (heading && detail) {
              highlights.push({ heading, detail, tag });
            }
          }
        }
        if (essay || highlights.length > 0) {
          return {
            headline,
            essay,
            highlights,
            recommendedEqPreset: parsed.recommendedEqPreset
              ? normalizeRecommendedEqPreset(parsed.recommendedEqPreset)
              : undefined,
          };
        }
      }
    } catch {
      // Fall through to prose extraction
    }
  }

  const prose = rawText.replace(/```(?:json)?[\s\S]*?```/gi, '').trim();
  return {
    headline: 'Studio Liner Notes & Taste Profile',
    essay: prose,
    highlights: [],
  };
}
