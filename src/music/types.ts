export type AudioFormat = 'FLAC' | 'ALAC' | 'WAV' | 'MP3' | 'OGG' | 'M4A';

export type EqPresetId =
  | 'flat'
  | 'bass-boost'
  | 'vocal'
  | 'studio'
  | 'late-night'
  | 'custom';

export type EqGains = [number, number, number, number, number];

export type RepeatMode = 'off' | 'all' | 'one';

export type AlbumCoverMotif =
  | 'vinyl-waves'
  | 'nordic-mist'
  | 'neon-grid'
  | 'amber-tape'
  | 'imported';

export interface SynthRecipe {
  /** Root MIDI note for the composition's tonal center (e.g. 57 = A3). */
  readonly rootMidi: number;
  /** Scale intervals in semitones relative to rootMidi. */
  readonly scale: readonly number[];
  /** Chord progression expressed as scale degree offsets. */
  readonly chordDegrees: readonly (readonly number[])[];
  /** Melodic motif steps expressed as scale index or null for rest. */
  readonly melodySteps: readonly (number | null)[];
  /** Primary oscillator voice waveform. */
  readonly voiceWave: OscillatorType;
  /** Pad/chord waveform. */
  readonly padWave: OscillatorType;
  /** Low-pass filter cutoff frequency in Hz for tonal warmth. */
  readonly filterCutoffHz: number;
  /** Subtle ambient texture intensity (0..1). */
  readonly warmth: number;
}

export interface Track {
  readonly id: string;
  readonly title: string;
  readonly artist: string;
  readonly albumId: string;
  readonly album: string;
  readonly trackNumber: number;
  readonly year: number;
  readonly genre: string;
  readonly bpm: number;
  readonly moods: readonly string[];
  readonly durationSec: number;
  readonly format: AudioFormat;
  readonly bitDepth?: number;
  readonly sampleRateKhz?: number;
  readonly bitrateKbps: number;
  readonly codecBadge: string;
  readonly favorite: boolean;
  readonly rating: 0 | 1 | 2 | 3 | 4 | 5;
  readonly playCount: number;
  readonly lastPlayedAt: string | null;
  readonly addedAt: string;
  readonly lrcLyrics: string;
  readonly sourceKind: 'synth' | 'local-file';
  readonly synthRecipe?: SynthRecipe;
  readonly objectUrl?: string;
  readonly fileName?: string;
  readonly accentHue: number;
}

export interface Album {
  readonly id: string;
  readonly title: string;
  readonly artist: string;
  readonly year: number;
  readonly genre: string;
  readonly codecBadge: string;
  readonly coverMotif: AlbumCoverMotif;
  readonly accentFrom: string;
  readonly accentTo: string;
  readonly accentRing: string;
  readonly linerNotes: string;
}

export type SmartRuleField =
  | 'rating'
  | 'playCount'
  | 'favorite'
  | 'bpm'
  | 'genre'
  | 'mood'
  | 'format';

export type SmartRuleOperator = 'gte' | 'lte' | 'eq' | 'includes';

export interface SmartPlaylistRule {
  readonly field: SmartRuleField;
  readonly operator: SmartRuleOperator;
  readonly value: string | number | boolean;
}

export type PlaylistSortKey = 'lastPlayedAt' | 'rating' | 'playCount' | 'bpm' | 'title';

export interface Playlist {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly kind: 'smart' | 'custom' | 'ai';
  readonly trackIds: readonly string[];
  readonly rules?: readonly SmartPlaylistRule[];
  readonly matchMode?: 'all' | 'any';
  readonly sortBy?: PlaylistSortKey;
  readonly sortDirection?: 'asc' | 'desc';
  readonly recommendedEqPreset?: EqPresetId;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ScrobbleEntry {
  readonly id: string;
  readonly trackId: string;
  readonly title: string;
  readonly artist: string;
  readonly album: string;
  readonly playedAt: string;
}

export interface LrcLine {
  readonly timeSec: number;
  readonly text: string;
}

export interface ParsedLrc {
  readonly metadata: Readonly<Record<string, string>>;
  readonly lines: readonly LrcLine[];
}

export interface M3u8ImportResult {
  readonly playlistName: string;
  readonly matchedTrackIds: readonly string[];
  readonly unmatchedEntries: readonly string[];
  readonly totalEntries: number;
}

export interface ArtistSummary {
  readonly name: string;
  readonly albumCount: number;
  readonly trackCount: number;
  readonly totalPlays: number;
  readonly favoriteCount: number;
  readonly primaryGenre: string;
  readonly topCodecBadge: string;
  readonly accentFrom: string;
  readonly accentTo: string;
  readonly trackIds: readonly string[];
}

export interface NavidromeLibraryState {
  readonly tracks: readonly Track[];
  readonly albums: readonly Album[];
  readonly playlists: readonly Playlist[];
  readonly scrobbles: readonly ScrobbleEntry[];
  readonly queueTrackIds: readonly string[];
  readonly currentTrackId: string | null;
  readonly eqPreset: EqPresetId;
  readonly eqGains: EqGains;
  readonly volume: number;
  readonly shuffle: boolean;
  readonly repeat: RepeatMode;
}

export interface NowPlayingSnapshot {
  readonly playing: boolean;
  readonly currentTimeSec: number;
  readonly durationSec: number;
  readonly track: Track | null;
  readonly eqPreset: EqPresetId;
  readonly volume: number;
  readonly queueLength: number;
}
