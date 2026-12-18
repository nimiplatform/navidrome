import { describe, expect, it } from 'vitest';
import {
  clampEqGain,
  createTrackFromLocalFile,
  EQ_FREQUENCIES,
  EQ_PRESETS,
  exportPlaylistToM3u8,
  getActiveLyricIndex,
  getEqPresetGains,
  matchEqPresetId,
  matchesSmartRule,
  parseLrc,
  parseM3u8Import,
  resolvePlaylistTracks,
} from './engine';
import { createSeedLibrary, SEED_TRACKS } from './seed';
import type { Playlist } from './types';

describe('Navidrome Smart Playlist Filter Rules', () => {
  it('evaluates Recently Played, Top Rated, and Late Night Focus smart playlists accurately', () => {
    const lib = createSeedLibrary();
    const recentPl = lib.playlists.find((p) => p.id === 'pl-smart-recent')!;
    const topRatedPl = lib.playlists.find((p) => p.id === 'pl-smart-top-rated')!;
    const lateNightPl = lib.playlists.find((p) => p.id === 'pl-smart-late-night')!;

    const recentTracks = resolvePlaylistTracks(recentPl, lib.tracks);
    expect(recentTracks.length).toBe(12);
    expect(recentTracks[0].id).toBe('trk-01');

    const topRatedTracks = resolvePlaylistTracks(topRatedPl, lib.tracks);
    expect(topRatedTracks.length).toBeGreaterThanOrEqual(8);
    expect(topRatedTracks.every((t) => t.rating >= 4)).toBe(true);

    const lateNightTracks = resolvePlaylistTracks(lateNightPl, lib.tracks);
    expect(lateNightTracks.length).toBeGreaterThanOrEqual(4);
    expect(
      lateNightTracks.every((t) => t.bpm <= 96 && t.moods.includes('focus')),
    ).toBe(true);
    // Sorted ascending by BPM
    for (let i = 1; i < lateNightTracks.length; i += 1) {
      expect(lateNightTracks[i].bpm).toBeGreaterThanOrEqual(lateNightTracks[i - 1].bpm);
    }
  });

  it('supports matchMode "any" and favorite/codec rules', () => {
    const losslessOrFav: Playlist = {
      id: 'pl-test-any',
      name: 'ALAC or Favorites',
      description: 'Test',
      kind: 'smart',
      trackIds: [],
      matchMode: 'any',
      rules: [
        { field: 'format', operator: 'eq', value: 'ALAC' },
        { field: 'favorite', operator: 'eq', value: true },
      ],
      sortBy: 'title',
      sortDirection: 'asc',
      createdAt: '2026-12-18T00:00:00Z',
      updatedAt: '2026-12-18T00:00:00Z',
    };

    const resolved = resolvePlaylistTracks(losslessOrFav, SEED_TRACKS);
    expect(resolved.length).toBeGreaterThan(0);
    expect(resolved.every((t) => t.format === 'ALAC' || t.favorite)).toBe(true);
    expect(
      matchesSmartRule(SEED_TRACKS[0], { field: 'genre', operator: 'includes', value: 'ambient' }),
    ).toBe(true);
  });
});

describe('Navidrome LRC Synchronized Lyrics Parser', () => {
  it('parses metadata tags, centisecond/millisecond timestamps, and multi-timestamp lines chronologically', () => {
    const sampleLrc = `[ti:Midnight Loop]
[ar:Kairo]
[00:20.500] Second chorus arrives
[00:05.25][00:35.00] Repeating refrain line
[00:00.00] Intro fade in`;

    const parsed = parseLrc(sampleLrc);
    expect(parsed.metadata.ti).toBe('Midnight Loop');
    expect(parsed.metadata.ar).toBe('Kairo');
    expect(parsed.lines).toEqual([
      { timeSec: 0, text: 'Intro fade in' },
      { timeSec: 5.25, text: 'Repeating refrain line' },
      { timeSec: 20.5, text: 'Second chorus arrives' },
      { timeSec: 35, text: 'Repeating refrain line' },
    ]);
  });

  it('resolves the active lyric index accurately at any playback timestamp', () => {
    const parsed = parseLrc(SEED_TRACKS[0].lrcLyrics);
    expect(parsed.lines.length).toBeGreaterThan(5);
    expect(getActiveLyricIndex(parsed.lines, 0)).toBe(0);
    expect(getActiveLyricIndex(parsed.lines, 9.0)).toBe(1);
    expect(getActiveLyricIndex(parsed.lines, 18.0)).toBe(2);
    expect(getActiveLyricIndex([], 12)).toBe(-1);
  });
});

describe('Navidrome M3U8 Export & Import', () => {
  it('exports playlists to standard Extended M3U8 and roundtrips cleanly', () => {
    const lib = createSeedLibrary();
    const audiophile = lib.playlists.find((p) => p.id === 'pl-custom-audiophile')!;

    const exported = exportPlaylistToM3u8(audiophile, lib.tracks);
    expect(exported).toContain('#EXTM3U');
    expect(exported).toContain('#PLAYLIST:Lossless Reference Shelf');
    expect(exported).toContain('#EXTINF:214,Kairo & The Tape Loop - Rain on Platform 9');
    expect(exported).toContain('#EXT-X-NAVIDROME-ID:trk-01');

    const imported = parseM3u8Import(exported, lib.tracks);
    expect(imported.playlistName).toBe('Lossless Reference Shelf');
    expect(imported.matchedTrackIds).toEqual(audiophile.trackIds);
    expect(imported.unmatchedEntries).toEqual([]);
  });

  it('imports third-party M3U8 files without Navidrome IDs using Artist - Title matching and reports misses', () => {
    const rawM3u8 = `#EXTM3U
#PLAYLIST:Rainy Desk Imports
#EXTINF:248,Maren Solberg - Fjord Light at 04:00
music/fjord.alac
#EXTINF:224,The Blue Note Collective - Afterhours Rhodes
music/afterhours.mp3
#EXTINF:190,Unknown Artist - Missing Cut
music/missing-cut.flac`;

    const result = parseM3u8Import(rawM3u8, SEED_TRACKS);
    expect(result.playlistName).toBe('Rainy Desk Imports');
    expect(result.matchedTrackIds).toEqual(['trk-04', 'trk-12']);
    expect(result.unmatchedEntries).toHaveLength(1);
    expect(result.totalEntries).toBe(3);
  });
});

describe('Navidrome 5-Band Equalizer Presets & Local Audio Import', () => {
  it('defines exact 5-band frequencies, valid preset gain curves, and clamps dB bounds', () => {
    expect(EQ_FREQUENCIES).toEqual([60, 230, 910, 3600, 14000]);
    expect(EQ_PRESETS.map((p) => p.id)).toEqual([
      'flat',
      'bass-boost',
      'vocal',
      'studio',
      'late-night',
    ]);

    expect(getEqPresetGains('flat')).toEqual([0, 0, 0, 0, 0]);
    expect(getEqPresetGains('bass-boost')[0]).toBe(6);
    expect(getEqPresetGains('vocal')[3]).toBe(4.5);
    expect(matchEqPresetId(getEqPresetGains('studio'))).toBe('studio');
    expect(matchEqPresetId([4.5, -1, 0, 2.5, -3])).toBe('custom');

    expect(clampEqGain(18)).toBe(12);
    expect(clampEqGain(-25)).toBe(-12);
    expect(clampEqGain(2.3)).toBe(2.5);
  });

  it('creates a lossless local audio track from a dropped FLAC filename', () => {
    const track = createTrackFromLocalFile({
      id: 'trk-local-1',
      fileName: 'Nujabes - Feather.flac',
      objectUrl: 'blob:local-test',
      durationSec: 175.4,
      trackNumber: 1,
    });
    expect(track.artist).toBe('Nujabes');
    expect(track.title).toBe('Feather');
    expect(track.format).toBe('FLAC');
    expect(track.codecBadge).toBe('FLAC 24-bit/96kHz');
    expect(track.sourceKind).toBe('local-file');
    expect(track.durationSec).toBe(175);
  });
});
