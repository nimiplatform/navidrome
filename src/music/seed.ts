import { getEqPresetGains } from './engine';
import type {
  Album,
  NavidromeLibraryState,
  Playlist,
  ScrobbleEntry,
  Track,
} from './types';

export const LIBRARY_STORAGE_KEY = 'navidrome.nimi.library.v1';

export const SEED_ALBUMS: readonly Album[] = Object.freeze([
  {
    id: 'alb-midnight-terminal',
    title: 'Midnight Terminal',
    artist: 'Kairo & The Tape Loop',
    year: 2025,
    genre: 'Ambient Lo-Fi',
    codecBadge: 'FLAC 24-bit/96kHz',
    coverMotif: 'vinyl-waves',
    accentFrom: '#0c2340',
    accentTo: '#0085ff',
    accentRing: '#38bdf8',
    linerNotes:
      'Recorded live onto quarter-inch reel-to-reel tape between midnight and 4 AM in a Kyoto loft studio, blending rain-soaked field recordings with warm Rhodes chords.',
  },
  {
    id: 'alb-glass-harbor',
    title: 'Glass Harbor Sessions',
    artist: 'Maren Solberg',
    year: 2024,
    genre: 'Nordic Chamber Jazz',
    codecBadge: 'ALAC 24-bit/48kHz',
    coverMotif: 'nordic-mist',
    accentFrom: '#162838',
    accentTo: '#3897a8',
    accentRing: '#7dd3fc',
    linerNotes:
      'Close-miked felt piano, upright bass, and bowed harmonics captured in a timber boathouse overlooking Bergen fjord at dawn.',
  },
  {
    id: 'alb-analog-horizon',
    title: 'Analog Horizon',
    artist: 'Vektor 84',
    year: 2023,
    genre: 'Synthwave',
    codecBadge: 'FLAC 16-bit/44.1kHz',
    coverMotif: 'neon-grid',
    accentFrom: '#23164d',
    accentTo: '#6d5dfc',
    accentRing: '#c084fc',
    linerNotes:
      'Polyphonic analog arpeggios, chorus-drenched Juno pads, and crisp drum-machine telemetry built for late-night highway drives.',
  },
  {
    id: 'alb-velvet-groove',
    title: 'Velvet Groove Archive',
    artist: 'The Blue Note Collective',
    year: 2022,
    genre: 'Nu-Jazz',
    codecBadge: 'MP3 320',
    coverMotif: 'amber-tape',
    accentFrom: '#3a1f16',
    accentTo: '#d97706',
    accentRing: '#fbbf24',
    linerNotes:
      'Late-set studio cuts fusing electric piano voicings, swung pocket drums, and warm muted brass textures.',
  },
]);

export const SEED_TRACKS: readonly Track[] = Object.freeze([
  {
    id: 'trk-01',
    title: 'Rain on Platform 9',
    artist: 'Kairo & The Tape Loop',
    albumId: 'alb-midnight-terminal',
    album: 'Midnight Terminal',
    trackNumber: 1,
    year: 2025,
    genre: 'Ambient Lo-Fi',
    bpm: 74,
    moods: ['rainy', 'ambient', 'focus', 'mellow', 'coding'],
    durationSec: 214,
    format: 'FLAC',
    bitDepth: 24,
    sampleRateKhz: 96,
    bitrateKbps: 2890,
    codecBadge: 'FLAC 24-bit/96kHz',
    favorite: true,
    rating: 5,
    playCount: 42,
    lastPlayedAt: '2026-12-18T21:10:00Z',
    addedAt: '2026-11-02T10:00:00Z',
    sourceKind: 'synth',
    accentHue: 206,
    synthRecipe: {
      rootMidi: 57, // A3
      scale: [0, 2, 3, 5, 7, 8, 10, 12],
      chordDegrees: [
        [0, 2, 4, 6],
        [3, 5, 7, 9],
        [5, 7, 9, 11],
        [4, 6, 8, 10],
      ],
      melodySteps: [4, null, 6, 5, 4, null, 2, 3, 4, null, 7, 6, 5, 4, null, 2],
      voiceWave: 'triangle',
      padWave: 'sine',
      filterCutoffHz: 1150,
      warmth: 0.72,
    },
    lrcLyrics: `[ti:Rain on Platform 9]
[ar:Kairo & The Tape Loop]
[00:00.00] [Warm tape hiss · rain tapping the awning]
[00:08.50] Neon reflections pool across the quiet rail
[00:17.20] Last express departing through the silver veil
[00:26.00] Soft electric chords humming in the midnight air
[00:35.40] Coffee steam rising while the code compiles downstairs
[00:46.00] Keep the needle steady on the twenty-four bit groove
[00:56.80] Every drop of rain becomes a rhythm we can move
[01:08.00] [Instrumental tape loop drift]
[01:24.00] Signals blinking emerald down the empty line
[01:36.50] Breathing in the quiet till the morning sun aligns`,
  },
  {
    id: 'trk-02',
    title: 'Sodium Vapor Drift',
    artist: 'Kairo & The Tape Loop',
    albumId: 'alb-midnight-terminal',
    album: 'Midnight Terminal',
    trackNumber: 2,
    year: 2025,
    genre: 'Ambient Lo-Fi',
    bpm: 82,
    moods: ['nocturnal', 'coding', 'focus', 'lo-fi', 'atmospheric'],
    durationSec: 196,
    format: 'FLAC',
    bitDepth: 24,
    sampleRateKhz: 96,
    bitrateKbps: 2740,
    codecBadge: 'FLAC 24-bit/96kHz',
    favorite: true,
    rating: 5,
    playCount: 31,
    lastPlayedAt: '2026-12-18T19:45:00Z',
    addedAt: '2026-11-02T10:02:00Z',
    sourceKind: 'synth',
    accentHue: 212,
    synthRecipe: {
      rootMidi: 53, // F3
      scale: [0, 2, 4, 5, 7, 9, 11, 12],
      chordDegrees: [
        [0, 2, 4, 6],
        [5, 7, 9, 11],
        [3, 5, 7, 9],
        [4, 6, 8, 10],
      ],
      melodySteps: [2, 4, null, 6, 7, null, 4, 2, 0, null, 4, 5, 4, null, 2, null],
      voiceWave: 'sine',
      padWave: 'triangle',
      filterCutoffHz: 1350,
      warmth: 0.65,
    },
    lrcLyrics: `[ti:Sodium Vapor Drift]
[ar:Kairo & The Tape Loop]
[00:00.00] Amber streetlights stretching over wet concrete
[00:11.00] Eighty-two beats breathing underneath our feet
[00:22.40] Analog delay trails curling through the room
[00:34.00] Cursor blinking softly in the cobalt midnight bloom
[00:47.00] Let the bassline anchor every wandering thought
[01:00.00] Quiet focus settles in the stillness that we sought`,
  },
  {
    id: 'trk-03',
    title: 'Subway Sleeper (Tape Edit)',
    artist: 'Kairo & The Tape Loop',
    albumId: 'alb-midnight-terminal',
    album: 'Midnight Terminal',
    trackNumber: 3,
    year: 2025,
    genre: 'Chillhop',
    bpm: 78,
    moods: ['warm', 'analog', 'mellow', 'focus'],
    durationSec: 184,
    format: 'FLAC',
    bitDepth: 24,
    sampleRateKhz: 96,
    bitrateKbps: 2680,
    codecBadge: 'FLAC 24-bit/96kHz',
    favorite: false,
    rating: 4,
    playCount: 19,
    lastPlayedAt: '2026-12-17T22:15:00Z',
    addedAt: '2026-11-02T10:04:00Z',
    sourceKind: 'synth',
    accentHue: 200,
    synthRecipe: {
      rootMidi: 55, // G3
      scale: [0, 2, 3, 5, 7, 9, 10, 12],
      chordDegrees: [
        [0, 2, 4, 6],
        [2, 4, 6, 8],
        [3, 5, 7, 9],
        [1, 3, 5, 7],
      ],
      melodySteps: [0, null, 2, 4, null, 5, 4, 2, 3, null, 2, 0, null, 4, 2, null],
      voiceWave: 'triangle',
      padWave: 'sine',
      filterCutoffHz: 1050,
      warmth: 0.8,
    },
    lrcLyrics: `[00:00.00] Swaying gently through the subterranean glow
[00:12.00] Warm cassette saturation spinning nice and slow
[00:25.00] Station signs blur softly into indigo and gold
[00:39.00] Holding onto melodies before the night grows old`,
  },
  {
    id: 'trk-04',
    title: 'Fjord Light at 04:00',
    artist: 'Maren Solberg',
    albumId: 'alb-glass-harbor',
    album: 'Glass Harbor Sessions',
    trackNumber: 1,
    year: 2024,
    genre: 'Ambient Jazz',
    bpm: 68,
    moods: ['serene', 'atmospheric', 'ambient', 'late-night', 'rainy'],
    durationSec: 248,
    format: 'ALAC',
    bitDepth: 24,
    sampleRateKhz: 48,
    bitrateKbps: 1640,
    codecBadge: 'ALAC 24-bit/48kHz',
    favorite: true,
    rating: 5,
    playCount: 37,
    lastPlayedAt: '2026-12-18T18:20:00Z',
    addedAt: '2026-11-05T14:00:00Z',
    sourceKind: 'synth',
    accentHue: 192,
    synthRecipe: {
      rootMidi: 60, // C4
      scale: [0, 2, 4, 6, 7, 9, 11, 12], // Lydian
      chordDegrees: [
        [0, 2, 4, 6],
        [1, 3, 5, 7],
        [4, 6, 8, 10],
        [0, 2, 4, 6],
      ],
      melodySteps: [4, null, null, 6, 7, null, 4, null, 3, 2, null, 0, null, 4, 2, null],
      voiceWave: 'sine',
      padWave: 'sine',
      filterCutoffHz: 1450,
      warmth: 0.58,
    },
    lrcLyrics: `[ti:Fjord Light at 04:00]
[ar:Maren Solberg]
[00:00.00] [Felt piano resonance across still water]
[00:10.50] Pale blue horizon waking on the northern pier
[00:23.00] Soft wooden hammers ringing crystal clear
[00:36.20] Mist curling upward off the mirror of the bay
[00:50.00] Holding the last stillness before the rush of day`,
  },
  {
    id: 'trk-05',
    title: 'Cedar & Soft Felt Piano',
    artist: 'Maren Solberg',
    albumId: 'alb-glass-harbor',
    album: 'Glass Harbor Sessions',
    trackNumber: 2,
    year: 2024,
    genre: 'Modern Classical',
    bpm: 76,
    moods: ['introspective', 'focus', 'mellow', 'coding', 'acoustic'],
    durationSec: 205,
    format: 'ALAC',
    bitDepth: 24,
    sampleRateKhz: 48,
    bitrateKbps: 1580,
    codecBadge: 'ALAC 24-bit/48kHz',
    favorite: true,
    rating: 4,
    playCount: 24,
    lastPlayedAt: '2026-12-18T11:30:00Z',
    addedAt: '2026-11-05T14:02:00Z',
    sourceKind: 'synth',
    accentHue: 186,
    synthRecipe: {
      rootMidi: 58, // Bb3
      scale: [0, 2, 4, 5, 7, 9, 10, 12],
      chordDegrees: [
        [0, 2, 4],
        [5, 7, 9],
        [3, 5, 7],
        [4, 6, 8],
      ],
      melodySteps: [0, 2, 4, null, 7, 5, 4, null, 2, 4, 5, 4, 2, null, 0, null],
      voiceWave: 'triangle',
      padWave: 'sine',
      filterCutoffHz: 1500,
      warmth: 0.55,
    },
    lrcLyrics: `[00:00.00] Cedar walls breathing with the upright strings
[00:14.00] Dampened felts softening the overtone rings
[00:28.50] Every pause between the notes carries its own weight
[00:44.00] Quiet architecture for the thoughts we cultivate`,
  },
  {
    id: 'trk-06',
    title: 'Harbor Bell Nocturne',
    artist: 'Maren Solberg',
    albumId: 'alb-glass-harbor',
    album: 'Glass Harbor Sessions',
    trackNumber: 3,
    year: 2024,
    genre: 'Chamber Jazz',
    bpm: 92,
    moods: ['acoustic', 'warm', 'vinyl', 'mellow'],
    durationSec: 229,
    format: 'ALAC',
    bitDepth: 24,
    sampleRateKhz: 48,
    bitrateKbps: 1620,
    codecBadge: 'ALAC 24-bit/48kHz',
    favorite: false,
    rating: 4,
    playCount: 15,
    lastPlayedAt: '2026-12-16T20:10:00Z',
    addedAt: '2026-11-05T14:05:00Z',
    sourceKind: 'synth',
    accentHue: 196,
    synthRecipe: {
      rootMidi: 52, // E3
      scale: [0, 2, 3, 5, 7, 8, 10, 12],
      chordDegrees: [
        [0, 2, 4, 6],
        [3, 5, 7, 9],
        [6, 8, 10, 12],
        [4, 6, 8, 10],
      ],
      melodySteps: [4, 3, 2, null, 4, 6, 7, null, 5, 4, 2, 0, null, 2, 4, null],
      voiceWave: 'sine',
      padWave: 'triangle',
      filterCutoffHz: 1600,
      warmth: 0.52,
    },
    lrcLyrics: `[00:00.00] Distant buoy chiming in three-four time
[00:13.00] Brushed snare whispering a coastal rhyme
[00:27.00] Lanterns bobbing softly by the timber quay
[00:42.00] Carrying the midnight tide out to open sea`,
  },
  {
    id: 'trk-07',
    title: 'Chrome Telemetry',
    artist: 'Vektor 84',
    albumId: 'alb-analog-horizon',
    album: 'Analog Horizon',
    trackNumber: 1,
    year: 2023,
    genre: 'Synthwave',
    bpm: 116,
    moods: ['energetic', 'driving', 'retro', 'synth'],
    durationSec: 232,
    format: 'FLAC',
    bitDepth: 16,
    sampleRateKhz: 44.1,
    bitrateKbps: 1045,
    codecBadge: 'FLAC 16-bit/44.1kHz',
    favorite: true,
    rating: 5,
    playCount: 29,
    lastPlayedAt: '2026-12-18T16:40:00Z',
    addedAt: '2026-11-10T09:00:00Z',
    sourceKind: 'synth',
    accentHue: 256,
    synthRecipe: {
      rootMidi: 50, // D3
      scale: [0, 2, 3, 5, 7, 8, 10, 12],
      chordDegrees: [
        [0, 2, 4],
        [5, 7, 9],
        [2, 4, 6],
        [6, 8, 10],
      ],
      melodySteps: [0, 4, 7, 4, 5, 4, 2, 4, 0, 4, 7, 9, 7, 5, 4, 2],
      voiceWave: 'sawtooth',
      padWave: 'sawtooth',
      filterCutoffHz: 2100,
      warmth: 0.4,
    },
    lrcLyrics: `[ti:Chrome Telemetry]
[ar:Vektor 84]
[00:00.00] [Analog arpeggiator locks onto 116 BPM]
[00:09.00] Dashboard vectors glowing in electric indigo
[00:18.50] Turbo oscillators climbing as the skyline starts to glow
[00:28.00] Horizon grid unfolding at a hundred miles an hour
[00:38.50] Chasing violet starlight through the broadcast tower`,
  },
  {
    id: 'trk-08',
    title: 'Cassette Sunsets',
    artist: 'Vektor 84',
    albumId: 'alb-analog-horizon',
    album: 'Analog Horizon',
    trackNumber: 2,
    year: 2023,
    genre: 'Downtempo',
    bpm: 98,
    moods: ['nostalgic', 'warm', 'synth', 'mellow'],
    durationSec: 218,
    format: 'FLAC',
    bitDepth: 16,
    sampleRateKhz: 44.1,
    bitrateKbps: 980,
    codecBadge: 'FLAC 16-bit/44.1kHz',
    favorite: false,
    rating: 4,
    playCount: 18,
    lastPlayedAt: '2026-12-17T17:20:00Z',
    addedAt: '2026-11-10T09:04:00Z',
    sourceKind: 'synth',
    accentHue: 268,
    synthRecipe: {
      rootMidi: 55, // G3
      scale: [0, 2, 4, 5, 7, 9, 11, 12],
      chordDegrees: [
        [0, 2, 4, 6],
        [4, 6, 8, 10],
        [5, 7, 9, 11],
        [3, 5, 7, 9],
      ],
      melodySteps: [4, null, 6, 7, 4, null, 2, 4, 5, null, 4, 2, 0, null, 2, null],
      voiceWave: 'triangle',
      padWave: 'sawtooth',
      filterCutoffHz: 1650,
      warmth: 0.55,
    },
    lrcLyrics: `[00:00.00] Magnetic oxide warming in the golden afternoon
[00:12.00] Chorus pedal shimmering across an eighties tune
[00:25.00] Palm silhouettes fading in the coastal haze
[00:38.00] Rewinding every memory of bright electric days`,
  },
  {
    id: 'trk-09',
    title: 'Neon Overpass',
    artist: 'Vektor 84',
    albumId: 'alb-analog-horizon',
    album: 'Analog Horizon',
    trackNumber: 3,
    year: 2023,
    genre: 'Electronic',
    bpm: 112,
    moods: ['upbeat', 'night-drive', 'synth', 'energetic'],
    durationSec: 204,
    format: 'FLAC',
    bitDepth: 16,
    sampleRateKhz: 44.1,
    bitrateKbps: 1015,
    codecBadge: 'FLAC 16-bit/44.1kHz',
    favorite: false,
    rating: 3,
    playCount: 11,
    lastPlayedAt: '2026-12-15T23:00:00Z',
    addedAt: '2026-11-10T09:06:00Z',
    sourceKind: 'synth',
    accentHue: 245,
    synthRecipe: {
      rootMidi: 52, // E3
      scale: [0, 2, 3, 5, 7, 8, 10, 12],
      chordDegrees: [
        [0, 2, 4],
        [3, 5, 7],
        [6, 8, 10],
        [5, 7, 9],
      ],
      melodySteps: [7, 4, 2, 4, 7, null, 5, 4, 2, 0, 2, 4, 5, 4, 2, null],
      voiceWave: 'sawtooth',
      padWave: 'triangle',
      filterCutoffHz: 1950,
      warmth: 0.42,
    },
    lrcLyrics: `[00:00.00] Headlights streaming under steel and glass
[00:11.00] Sub-bass pulsing on the neon overpass
[00:23.00] Midnight traffic flowing in geometric lines
[00:35.00] Chasing crystal pulses till the city shines`,
  },
  {
    id: 'trk-10',
    title: 'Espresso at Dusk',
    artist: 'The Blue Note Collective',
    albumId: 'alb-velvet-groove',
    album: 'Velvet Groove Archive',
    trackNumber: 1,
    year: 2022,
    genre: 'Nu-Jazz',
    bpm: 95,
    moods: ['groove', 'cafe', 'mellow', 'warm'],
    durationSec: 210,
    format: 'MP3',
    bitrateKbps: 320,
    codecBadge: 'MP3 320',
    favorite: false,
    rating: 4,
    playCount: 22,
    lastPlayedAt: '2026-12-18T14:05:00Z',
    addedAt: '2026-11-14T16:00:00Z',
    sourceKind: 'synth',
    accentHue: 36,
    synthRecipe: {
      rootMidi: 54, // F#3
      scale: [0, 2, 3, 5, 7, 9, 10, 12], // Dorian
      chordDegrees: [
        [0, 2, 4, 6],
        [3, 5, 7, 9],
        [1, 3, 5, 7],
        [4, 6, 8, 10],
      ],
      melodySteps: [2, 4, 6, null, 5, 4, 2, null, 0, 2, 3, 5, 4, null, 2, null],
      voiceWave: 'triangle',
      padWave: 'sine',
      filterCutoffHz: 1550,
      warmth: 0.68,
    },
    lrcLyrics: `[00:00.00] Steam rising behind the walnut espresso bar
[00:12.50] Rhodes ninth chords swinging underneath the evening star
[00:26.00] Upright bass walking cleanly down the avenue
[00:40.00] Pour another double shot and let the groove break through`,
  },
  {
    id: 'trk-11',
    title: 'Brass Section Blueprint',
    artist: 'The Blue Note Collective',
    albumId: 'alb-velvet-groove',
    album: 'Velvet Groove Archive',
    trackNumber: 2,
    year: 2022,
    genre: 'Jazz Funk',
    bpm: 108,
    moods: ['energetic', 'groove', 'brass', 'upbeat'],
    durationSec: 241,
    format: 'MP3',
    bitrateKbps: 320,
    codecBadge: 'MP3 320',
    favorite: false,
    rating: 3,
    playCount: 9,
    lastPlayedAt: '2026-12-14T19:30:00Z',
    addedAt: '2026-11-14T16:04:00Z',
    sourceKind: 'synth',
    accentHue: 28,
    synthRecipe: {
      rootMidi: 53, // F3
      scale: [0, 2, 3, 5, 7, 9, 10, 12],
      chordDegrees: [
        [0, 2, 4, 6],
        [3, 5, 7, 9],
        [4, 6, 8, 10],
        [0, 2, 4, 6],
      ],
      melodySteps: [0, 3, 5, 6, 7, null, 5, 3, 2, 0, 3, 5, 7, 5, 3, null],
      voiceWave: 'sawtooth',
      padWave: 'triangle',
      filterCutoffHz: 1850,
      warmth: 0.5,
    },
    lrcLyrics: `[00:00.00] Syncopated horns punching right across the one
[00:11.50] Tight studio snare locking in the pocket run
[00:24.00] Clavinet and bassline trading bright electric sparks
[00:37.00] Lighting up the basement club well after dark`,
  },
  {
    id: 'trk-12',
    title: 'Afterhours Rhodes',
    artist: 'The Blue Note Collective',
    albumId: 'alb-velvet-groove',
    album: 'Velvet Groove Archive',
    trackNumber: 3,
    year: 2022,
    genre: 'Lo-Fi Jazz',
    bpm: 88,
    moods: ['late-night', 'rainy', 'coding', 'mellow', 'focus'],
    durationSec: 224,
    format: 'MP3',
    bitrateKbps: 320,
    codecBadge: 'MP3 320',
    favorite: true,
    rating: 5,
    playCount: 34,
    lastPlayedAt: '2026-12-18T20:50:00Z',
    addedAt: '2026-11-14T16:08:00Z',
    sourceKind: 'synth',
    accentHue: 42,
    synthRecipe: {
      rootMidi: 56, // Ab3
      scale: [0, 2, 4, 5, 7, 9, 11, 12],
      chordDegrees: [
        [0, 2, 4, 6],
        [1, 3, 5, 7],
        [4, 6, 8, 10],
        [5, 7, 9, 11],
      ],
      melodySteps: [6, 4, null, 2, 4, null, 6, 7, 6, 4, null, 2, 0, null, 2, null],
      voiceWave: 'sine',
      padWave: 'sine',
      filterCutoffHz: 1250,
      warmth: 0.74,
    },
    lrcLyrics: `[ti:Afterhours Rhodes]
[ar:The Blue Note Collective]
[00:00.00] Chairs stacked quietly around the empty stage
[00:12.00] Tremolo Rhodes ringing like a sunlit golden cage
[00:25.00] Raindrops tracing patterns down the studio glass
[00:39.00] Unhurried chords drifting as the midnight hours pass`,
  },
]);

export const SEED_PLAYLISTS: readonly Playlist[] = Object.freeze([
  {
    id: 'pl-smart-recent',
    name: 'Recently Played',
    description: 'Smart playlist — automatically tracks songs you played most recently.',
    kind: 'smart',
    trackIds: [],
    rules: [{ field: 'playCount', operator: 'gte', value: 1 }],
    matchMode: 'all',
    sortBy: 'lastPlayedAt',
    sortDirection: 'desc',
    recommendedEqPreset: 'studio',
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-12-18T21:10:00Z',
  },
  {
    id: 'pl-smart-top-rated',
    name: 'Top Rated',
    description: 'Smart playlist — your 4-star and 5-star studio favorites.',
    kind: 'smart',
    trackIds: [],
    rules: [{ field: 'rating', operator: 'gte', value: 4 }],
    matchMode: 'all',
    sortBy: 'rating',
    sortDirection: 'desc',
    recommendedEqPreset: 'studio',
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-12-18T21:10:00Z',
  },
  {
    id: 'pl-smart-late-night',
    name: 'Late Night Focus',
    description: 'Smart playlist — mellow atmospheric tracks under 96 BPM for deep focus.',
    kind: 'smart',
    trackIds: [],
    rules: [
      { field: 'bpm', operator: 'lte', value: 96 },
      { field: 'mood', operator: 'includes', value: 'focus' },
    ],
    matchMode: 'all',
    sortBy: 'bpm',
    sortDirection: 'asc',
    recommendedEqPreset: 'late-night',
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-12-18T21:10:00Z',
  },
  {
    id: 'pl-custom-audiophile',
    name: 'Lossless Reference Shelf',
    description: 'Hand-picked 24-bit FLAC & ALAC studio masters for headphone calibration.',
    kind: 'custom',
    trackIds: ['trk-01', 'trk-04', 'trk-02', 'trk-05', 'trk-07'],
    recommendedEqPreset: 'flat',
    createdAt: '2026-11-12T12:00:00Z',
    updatedAt: '2026-12-18T12:00:00Z',
  },
]);

export const SEED_SCROBBLES: readonly ScrobbleEntry[] = Object.freeze([
  {
    id: 'scr-01',
    trackId: 'trk-01',
    title: 'Rain on Platform 9',
    artist: 'Kairo & The Tape Loop',
    album: 'Midnight Terminal',
    playedAt: '2026-12-18T21:10:00Z',
  },
  {
    id: 'scr-02',
    trackId: 'trk-12',
    title: 'Afterhours Rhodes',
    artist: 'The Blue Note Collective',
    album: 'Velvet Groove Archive',
    playedAt: '2026-12-18T20:50:00Z',
  },
  {
    id: 'scr-03',
    trackId: 'trk-02',
    title: 'Sodium Vapor Drift',
    artist: 'Kairo & The Tape Loop',
    album: 'Midnight Terminal',
    playedAt: '2026-12-18T19:45:00Z',
  },
  {
    id: 'scr-04',
    trackId: 'trk-04',
    title: 'Fjord Light at 04:00',
    artist: 'Maren Solberg',
    album: 'Glass Harbor Sessions',
    playedAt: '2026-12-18T18:20:00Z',
  },
  {
    id: 'scr-05',
    trackId: 'trk-07',
    title: 'Chrome Telemetry',
    artist: 'Vektor 84',
    album: 'Analog Horizon',
    playedAt: '2026-12-18T16:40:00Z',
  },
]);

export function createSeedLibrary(): NavidromeLibraryState {
  return {
    tracks: SEED_TRACKS.map((t) => ({ ...t, moods: [...t.moods] })),
    albums: SEED_ALBUMS.map((a) => ({ ...a })),
    playlists: SEED_PLAYLISTS.map((p) => ({
      ...p,
      trackIds: [...p.trackIds],
      rules: p.rules ? p.rules.map((r) => ({ ...r })) : undefined,
    })),
    scrobbles: SEED_SCROBBLES.map((s) => ({ ...s })),
    queueTrackIds: SEED_TRACKS.map((t) => t.id),
    currentTrackId: 'trk-01',
    eqPreset: 'studio',
    eqGains: getEqPresetGains('studio'),
    volume: 0.78,
    shuffle: false,
    repeat: 'all',
  };
}

export function loadLibraryFromStorage(): NavidromeLibraryState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createSeedLibrary();
  }
  try {
    const raw = window.localStorage.getItem(LIBRARY_STORAGE_KEY);
    if (!raw) return createSeedLibrary();
    const parsed = JSON.parse(raw) as Partial<NavidromeLibraryState>;
    if (
      !parsed ||
      !Array.isArray(parsed.tracks) ||
      parsed.tracks.length === 0 ||
      !Array.isArray(parsed.albums) ||
      !Array.isArray(parsed.playlists)
    ) {
      return createSeedLibrary();
    }

    // Rehydrate synth recipes for starter tracks and drop stale blob URLs from previous sessions
    const seedById = new Map(SEED_TRACKS.map((t) => [t.id, t]));
    const tracks = parsed.tracks
      .filter((t) => t && typeof t.id === 'string' && t.sourceKind !== 'local-file')
      .map((t) => {
        const seed = seedById.get(t.id);
        return seed
          ? { ...seed, ...t, synthRecipe: seed.synthRecipe, sourceKind: 'synth' as const }
          : t;
      });

    if (tracks.length === 0) return createSeedLibrary();

    const validIds = new Set(tracks.map((t) => t.id));
    const queueTrackIds = Array.isArray(parsed.queueTrackIds)
      ? parsed.queueTrackIds.filter((id) => validIds.has(id))
      : tracks.map((t) => t.id);

    const currentTrackId =
      typeof parsed.currentTrackId === 'string' && validIds.has(parsed.currentTrackId)
        ? parsed.currentTrackId
        : tracks[0].id;

    return {
      tracks,
      albums: parsed.albums.filter((a) => a && a.id !== 'alb-local-imports'),
      playlists: parsed.playlists,
      scrobbles: Array.isArray(parsed.scrobbles) ? parsed.scrobbles.slice(0, 100) : [],
      queueTrackIds: queueTrackIds.length > 0 ? queueTrackIds : tracks.map((t) => t.id),
      currentTrackId,
      eqPreset: parsed.eqPreset ?? 'studio',
      eqGains:
        Array.isArray(parsed.eqGains) && parsed.eqGains.length === 5
          ? (parsed.eqGains as NavidromeLibraryState['eqGains'])
          : getEqPresetGains('studio'),
      volume:
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(1, parsed.volume))
          : 0.78,
      shuffle: Boolean(parsed.shuffle),
      repeat: parsed.repeat === 'one' || parsed.repeat === 'off' ? parsed.repeat : 'all',
    };
  } catch {
    return createSeedLibrary();
  }
}

export function saveLibraryToStorage(state: NavidromeLibraryState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    // Strip transient blob URLs before saving metadata
    const serializable: NavidromeLibraryState = {
      ...state,
      tracks: state.tracks.map((t) =>
        t.objectUrl ? { ...t, objectUrl: undefined } : t,
      ),
    };
    window.localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(serializable));
  } catch {
    // Ignore storage quota issues gracefully.
  }
}
