import type {
  Album,
  ArtistSummary,
  AudioFormat,
  EqGains,
  EqPresetId,
  LrcLine,
  M3u8ImportResult,
  ParsedLrc,
  Playlist,
  SmartPlaylistRule,
  Track,
} from './types';

export const EQ_FREQUENCIES = [60, 230, 910, 3600, 14000] as const;

export const EQ_BAND_LABELS = ['60Hz', '230Hz', '910Hz', '3.6kHz', '14kHz'] as const;

export const EQ_BAND_ROLES = [
  'Sub Bass',
  'Warmth',
  'Midrange',
  'Presence',
  'Air / Brilliance',
] as const;

export interface EqPresetDefinition {
  readonly id: Exclude<EqPresetId, 'custom'>;
  readonly label: string;
  readonly description: string;
  readonly gains: EqGains;
}

export const EQ_PRESETS: readonly EqPresetDefinition[] = Object.freeze([
  {
    id: 'flat',
    label: 'Flat',
    description: 'Reference transparent response (0 dB across all 5 bands)',
    gains: [0, 0, 0, 0, 0],
  },
  {
    id: 'bass-boost',
    label: 'Bass Boost',
    description: 'Deep sub-bass punch and low-mid warmth for headphones & lo-fi',
    gains: [6, 3.5, -0.5, 1, 1.5],
  },
  {
    id: 'vocal',
    label: 'Vocal',
    description: 'Sculpted midrange clarity and presence for vocals & acoustics',
    gains: [-2, 0.5, 3.5, 4.5, 1.5],
  },
  {
    id: 'studio',
    label: 'Studio',
    description: 'Balanced mastering curve with tight lows and crisp studio air',
    gains: [2, 0.5, 0, 2, 3],
  },
  {
    id: 'late-night',
    label: 'Late Night',
    description: 'Warm intimate contour with softened highs for midnight listening',
    gains: [3, 2, 0.5, -1.5, -2.5],
  },
]);

export function clampEqGain(db: number): number {
  if (!Number.isFinite(db)) return 0;
  return Math.round(Math.max(-12, Math.min(12, db)) * 2) / 2;
}

export function getEqPresetGains(preset: EqPresetId): EqGains {
  const found = EQ_PRESETS.find((p) => p.id === preset);
  if (!found) return [0, 0, 0, 0, 0];
  return [...found.gains] as EqGains;
}

export function matchEqPresetId(gains: readonly number[]): EqPresetId {
  for (const preset of EQ_PRESETS) {
    const exact = preset.gains.every(
      (value, index) => Math.abs(value - (gains[index] ?? 0)) < 0.05,
    );
    if (exact) return preset.id;
  }
  return 'custom';
}

export function formatDuration(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatTotalDuration(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) return `${hours}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

/**
 * Evaluates a single Navidrome smart playlist rule against a track.
 */
export function matchesSmartRule(track: Track, rule: SmartPlaylistRule): boolean {
  switch (rule.field) {
    case 'rating': {
      const target = Number(rule.value);
      if (rule.operator === 'gte') return track.rating >= target;
      if (rule.operator === 'lte') return track.rating <= target;
      return track.rating === target;
    }
    case 'playCount': {
      const target = Number(rule.value);
      if (rule.operator === 'gte') return track.playCount >= target;
      if (rule.operator === 'lte') return track.playCount <= target;
      return track.playCount === target;
    }
    case 'bpm': {
      const target = Number(rule.value);
      if (rule.operator === 'gte') return track.bpm >= target;
      if (rule.operator === 'lte') return track.bpm <= target;
      return track.bpm === target;
    }
    case 'favorite': {
      const want = rule.value === true || rule.value === 'true';
      return track.favorite === want;
    }
    case 'genre': {
      const needle = String(rule.value).trim().toLowerCase();
      const hay = track.genre.toLowerCase();
      return rule.operator === 'eq' ? hay === needle : hay.includes(needle);
    }
    case 'mood': {
      const needle = String(rule.value).trim().toLowerCase();
      return track.moods.some((m) =>
        rule.operator === 'eq' ? m.toLowerCase() === needle : m.toLowerCase().includes(needle),
      );
    }
    case 'format': {
      const needle = String(rule.value).trim().toUpperCase();
      const hay = track.format.toUpperCase();
      return rule.operator === 'eq' ? hay === needle : hay.includes(needle);
    }
    default:
      return false;
  }
}

/**
 * Resolves the ordered list of tracks for a Smart, Custom, or AI playlist.
 */
export function resolvePlaylistTracks(
  playlist: Playlist,
  allTracks: readonly Track[],
): readonly Track[] {
  if (playlist.kind !== 'smart') {
    const byId = new Map(allTracks.map((t) => [t.id, t]));
    return playlist.trackIds
      .map((id) => byId.get(id))
      .filter((t): t is Track => Boolean(t));
  }

  const rules = playlist.rules ?? [];
  const mode = playlist.matchMode ?? 'all';
  const filtered =
    rules.length === 0
      ? [...allTracks]
      : allTracks.filter((track) =>
          mode === 'any'
            ? rules.some((rule) => matchesSmartRule(track, rule))
            : rules.every((rule) => matchesSmartRule(track, rule)),
        );

  const dir = playlist.sortDirection === 'asc' ? 1 : -1;
  const sortBy = playlist.sortBy ?? 'title';

  return [...filtered].sort((a, b) => {
    switch (sortBy) {
      case 'lastPlayedAt': {
        const ta = a.lastPlayedAt ? Date.parse(a.lastPlayedAt) : 0;
        const tb = b.lastPlayedAt ? Date.parse(b.lastPlayedAt) : 0;
        return (ta - tb) * dir || b.playCount - a.playCount;
      }
      case 'rating':
        return (a.rating - b.rating) * dir || b.playCount - a.playCount;
      case 'playCount':
        return (a.playCount - b.playCount) * dir || b.rating - a.rating;
      case 'bpm':
        return (a.bpm - b.bpm) * dir || a.title.localeCompare(b.title);
      case 'title':
      default:
        return a.title.localeCompare(b.title) * dir;
    }
  });
}

/**
 * Parses standard & multi-timestamp LRC synchronized lyrics (`[mm:ss.xx]`).
 */
export function parseLrc(lrcText: string): ParsedLrc {
  const metadata: Record<string, string> = {};
  const lines: LrcLine[] = [];

  if (!lrcText || !lrcText.trim()) {
    return { metadata, lines };
  }

  const rawLines = lrcText.replace(/\r\n?/g, '\n').split('\n');
  const timeTagRegex = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g;
  const metaTagRegex = /^\[(ar|ti|al|by|offset|length):([^\]]*)\]$/i;

  for (const raw of rawLines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;

    const metaMatch = trimmed.match(metaTagRegex);
    if (metaMatch) {
      metadata[metaMatch[1].toLowerCase()] = metaMatch[2].trim();
      continue;
    }

    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    timeTagRegex.lastIndex = 0;
    while ((match = timeTagRegex.exec(trimmed)) !== null) {
      const mins = Number(match[1]);
      const secs = Number(match[2]);
      const fracStr = match[3] ?? '0';
      const frac =
        fracStr.length === 3
          ? Number(fracStr) / 1000
          : fracStr.length === 2
            ? Number(fracStr) / 100
            : Number(fracStr) / 10;
      timestamps.push(Math.round((mins * 60 + secs + frac) * 1000) / 1000);
    }

    if (timestamps.length === 0) continue;

    const text = trimmed.replace(timeTagRegex, '').trim();
    if (!text) continue;

    for (const timeSec of timestamps) {
      lines.push({ timeSec, text });
    }
  }

  lines.sort((a, b) => a.timeSec - b.timeSec);
  return { metadata, lines };
}

/**
 * Finds the active LRC line index for a given playback timestamp.
 */
export function getActiveLyricIndex(
  lines: readonly LrcLine[],
  currentTimeSec: number,
): number {
  if (lines.length === 0) return -1;
  let active = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (currentTimeSec + 0.05 >= lines[i].timeSec) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}

function slugifyPathPart(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Exports a Navidrome playlist (smart, custom, or AI) to standard Extended M3U8.
 */
export function exportPlaylistToM3u8(
  playlist: Playlist,
  allTracks: readonly Track[],
): string {
  const tracks = resolvePlaylistTracks(playlist, allTracks);
  const out: string[] = [
    '#EXTM3U',
    `#PLAYLIST:${playlist.name}`,
    `#EXT-X-NAVIDROME-KIND:${playlist.kind}`,
  ];

  for (const track of tracks) {
    const ext = track.format.toLowerCase();
    const safeArtist = slugifyPathPart(track.artist);
    const safeTitle = slugifyPathPart(track.title);
    out.push(`#EXTINF:${Math.round(track.durationSec)},${track.artist} - ${track.title}`);
    out.push(`#EXT-X-NAVIDROME-ID:${track.id}`);
    out.push(track.fileName ?? `${safeArtist}/${safeTitle}.${ext}`);
  }

  return `${out.join('\n')}\n`;
}

/**
 * Imports an Extended M3U8 playlist by matching against tracks in the local library.
 * Matches by explicit `#EXT-X-NAVIDROME-ID`, `#EXTINF` artist/title, filename, or slug path.
 */
export function parseM3u8Import(
  m3u8Text: string,
  libraryTracks: readonly Track[],
  fallbackName: string = 'Imported M3U8 Playlist',
): M3u8ImportResult {
  const lines = m3u8Text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  let playlistName = fallbackName;
  let pendingId: string | null = null;
  let pendingExtInf: string | null = null;
  const matchedIds: string[] = [];
  const seen = new Set<string>();
  const unmatched: string[] = [];
  let totalEntries = 0;

  const byId = new Map(libraryTracks.map((t) => [t.id.toLowerCase(), t]));

  const matchTrack = (
    idHint: string | null,
    extInf: string | null,
    locationLine: string,
  ): Track | null => {
    if (idHint) {
      const direct = byId.get(idHint.toLowerCase());
      if (direct) return direct;
    }

    const normalizedLoc = locationLine.toLowerCase();
    const baseName = normalizedLoc.split(/[\\/]/).pop() ?? normalizedLoc;
    const baseStem = baseName.replace(/\.[^.]+$/, '');

    // Match by direct track id inside path or filename
    for (const track of libraryTracks) {
      if (track.fileName && track.fileName.toLowerCase() === baseName) {
        return track;
      }
      if (slugifyPathPart(track.title) === baseStem) {
        return track;
      }
    }

    if (extInf) {
      const commaIdx = extInf.indexOf(',');
      const label = (commaIdx >= 0 ? extInf.slice(commaIdx + 1) : extInf).trim();
      const lowerLabel = label.toLowerCase();

      for (const track of libraryTracks) {
        const pair = `${track.artist} - ${track.title}`.toLowerCase();
        if (lowerLabel === pair || lowerLabel === track.title.toLowerCase()) {
          return track;
        }
      }

      const dashParts = label.split(/\s+-\s+/);
      if (dashParts.length >= 2) {
        const titleNeedle = dashParts.slice(1).join(' - ').trim().toLowerCase();
        const artistNeedle = dashParts[0].trim().toLowerCase();
        const fuzzy = libraryTracks.find(
          (t) =>
            t.title.toLowerCase() === titleNeedle &&
            t.artist.toLowerCase().includes(artistNeedle),
        );
        if (fuzzy) return fuzzy;
      }
    }

    return null;
  };

  for (const line of lines) {
    if (line.startsWith('#PLAYLIST:')) {
      const name = line.slice('#PLAYLIST:'.length).trim();
      if (name) playlistName = name;
      continue;
    }
    if (line.startsWith('#EXT-X-NAVIDROME-ID:')) {
      pendingId = line.slice('#EXT-X-NAVIDROME-ID:'.length).trim();
      continue;
    }
    if (line.startsWith('#EXTINF:')) {
      pendingExtInf = line.slice('#EXTINF:'.length).trim();
      continue;
    }
    if (line.startsWith('#')) {
      continue;
    }

    totalEntries += 1;
    const matched = matchTrack(pendingId, pendingExtInf, line);
    if (matched) {
      if (!seen.has(matched.id)) {
        seen.add(matched.id);
        matchedIds.push(matched.id);
      }
    } else {
      unmatched.push(pendingExtInf ? `${pendingExtInf} (${line})` : line);
    }
    pendingId = null;
    pendingExtInf = null;
  }

  return {
    playlistName,
    matchedTrackIds: matchedIds,
    unmatchedEntries: unmatched,
    totalEntries,
  };
}

/**
 * Infers audio format and hi-res codec badge from a dropped local audio file.
 */
export function inferAudioFormatFromFileName(fileName: string): {
  readonly format: AudioFormat;
  readonly codecBadge: string;
  readonly bitrateKbps: number;
  readonly bitDepth?: number;
  readonly sampleRateKhz?: number;
} {
  const ext = fileName.split('.').pop()?.trim().toLowerCase() ?? '';
  switch (ext) {
    case 'flac':
      return {
        format: 'FLAC',
        codecBadge: 'FLAC 24-bit/96kHz',
        bitrateKbps: 2840,
        bitDepth: 24,
        sampleRateKhz: 96,
      };
    case 'wav':
      return {
        format: 'WAV',
        codecBadge: 'WAV PCM 24-bit/48kHz',
        bitrateKbps: 2304,
        bitDepth: 24,
        sampleRateKhz: 48,
      };
    case 'm4a':
      return {
        format: 'ALAC',
        codecBadge: 'ALAC / M4A',
        bitrateKbps: 1024,
        bitDepth: 16,
        sampleRateKhz: 44.1,
      };
    case 'ogg':
      return {
        format: 'OGG',
        codecBadge: 'OGG Vorbis 320',
        bitrateKbps: 320,
      };
    case 'mp3':
    default:
      return {
        format: 'MP3',
        codecBadge: 'MP3 320',
        bitrateKbps: 320,
      };
  }
}

export function createTrackFromLocalFile(params: {
  readonly id: string;
  readonly fileName: string;
  readonly objectUrl: string;
  readonly durationSec: number;
  readonly albumId?: string;
  readonly albumTitle?: string;
  readonly trackNumber: number;
}): Track {
  const stem = params.fileName.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
  const dashSplit = stem.split(/\s+-\s+/);
  const artist = dashSplit.length >= 2 ? dashSplit[0].trim() : 'Local Studio Import';
  const title =
    dashSplit.length >= 2 ? dashSplit.slice(1).join(' - ').trim() : stem || 'Untitled Audio';
  const formatMeta = inferAudioFormatFromFileName(params.fileName);

  return {
    id: params.id,
    title,
    artist,
    albumId: params.albumId ?? 'alb-local-imports',
    album: params.albumTitle ?? 'Local Studio Imports',
    trackNumber: params.trackNumber,
    year: new Date().getFullYear(),
    genre: 'Local Audio',
    bpm: 100,
    moods: ['local', 'lossless'],
    durationSec: Number.isFinite(params.durationSec) && params.durationSec > 1 ? Math.round(params.durationSec) : 180,
    format: formatMeta.format,
    bitDepth: formatMeta.bitDepth,
    sampleRateKhz: formatMeta.sampleRateKhz,
    bitrateKbps: formatMeta.bitrateKbps,
    codecBadge: formatMeta.codecBadge,
    favorite: false,
    rating: 0,
    playCount: 0,
    lastPlayedAt: null,
    addedAt: new Date().toISOString(),
    lrcLyrics: `[00:00.00] Playing local audio file: ${params.fileName}\n[00:06.00] Routed live through Navidrome 5-Band Parametric EQ & Spectrum Analyzer`,
    sourceKind: 'local-file',
    objectUrl: params.objectUrl,
    fileName: params.fileName,
    accentHue: 208,
  };
}

export function buildArtistSummaries(
  tracks: readonly Track[],
  albums: readonly Album[],
): readonly ArtistSummary[] {
  const albumById = new Map(albums.map((a) => [a.id, a]));
  const grouped = new Map<string, Track[]>();

  for (const track of tracks) {
    const list = grouped.get(track.artist) ?? [];
    list.push(track);
    grouped.set(track.artist, list);
  }

  return Array.from(grouped.entries())
    .map(([name, artistTracks]) => {
      const albumIds = new Set(artistTracks.map((t) => t.albumId));
      const firstAlbum = albumById.get(artistTracks[0].albumId);
      const totalPlays = artistTracks.reduce((sum, t) => sum + t.playCount, 0);
      const favoriteCount = artistTracks.filter((t) => t.favorite).length;
      return {
        name,
        albumCount: albumIds.size,
        trackCount: artistTracks.length,
        totalPlays,
        favoriteCount,
        primaryGenre: artistTracks[0].genre,
        topCodecBadge: artistTracks[0].codecBadge,
        accentFrom: firstAlbum?.accentFrom ?? '#0085ff',
        accentTo: firstAlbum?.accentTo ?? '#5f5fc4',
        trackIds: artistTracks.map((t) => t.id),
      };
    })
    .sort((a, b) => b.totalPlays - a.totalPlays || a.name.localeCompare(b.name));
}

export function formatRuleSummary(rule: SmartPlaylistRule): string {
  const fieldLabels: Record<SmartPlaylistRule['field'], string> = {
    rating: 'Rating',
    playCount: 'Plays',
    favorite: 'Favorite',
    bpm: 'BPM',
    genre: 'Genre',
    mood: 'Mood',
    format: 'Codec',
  };
  const opLabels: Record<SmartPlaylistRule['operator'], string> = {
    gte: '≥',
    lte: '≤',
    eq: '=',
    includes: 'contains',
  };
  return `${fieldLabels[rule.field]} ${opLabels[rule.operator]} ${String(rule.value)}`;
}
