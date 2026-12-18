import { describe, expect, it } from 'vitest';
import {
  buildLinerNotesMessages,
  buildPlaylistCuratorMessages,
  normalizeRecommendedEqPreset,
  parseCuratedPlaylistProposal,
  parseLinerNotesResponse,
  SAMPLE_CURATOR_PROMPT,
} from './nimi-dj-curator';
import { createSeedLibrary, SEED_TRACKS } from '@/music/seed';

describe('Navidrome AI Music Curator & Track ID Grounding', () => {
  it('builds grounded catalog messages including all library track IDs, BPM, and moods', () => {
    const messages = buildPlaylistCuratorMessages(SAMPLE_CURATOR_PROMPT, SEED_TRACKS);
    expect(messages).toHaveLength(2);
    expect(messages[0].role).toBe('system');
    expect(messages[1].text).toContain('trk-01');
    expect(messages[1].text).toContain('Rain on Platform 9');
    expect(messages[1].text).toContain(SAMPLE_CURATOR_PROMPT);
  });

  it('parses fenced JSON playlist, grounds valid track IDs, deduplicates, and strips hallucinated IDs', () => {
    const aiReply = `Here is your rainy midnight coding arc:
\`\`\`json
{
  "name": "Rainy Midnight Code",
  "curatorNotes": "Starts with misty 74 BPM ambient loops and glides into warm midnight Rhodes.",
  "trackIds": ["trk-01", "trk-999-hallucinated", "trk-04", "trk-01", "trk-02", "Afterhours Rhodes"],
  "recommendedEqPreset": "late-night"
}
\`\`\``;

    const result = parseCuratedPlaylistProposal(aiReply, SEED_TRACKS);
    expect(result.valid).toBe(true);
    expect(result.errorSummary).toBeNull();
    expect(result.draft).not.toBeNull();
    expect(result.draft?.name).toBe('Rainy Midnight Code');
    // Hallucinated ID dropped, duplicate trk-01 deduplicated, exact title matched to trk-12
    expect(result.draft?.trackIds).toEqual(['trk-01', 'trk-04', 'trk-02', 'trk-12']);
    expect(result.draft?.droppedUnknownIds).toEqual(['trk-999-hallucinated']);
    expect(result.draft?.recommendedEqPreset).toBe('late-night');
  });

  it('fails closed when AI returns only hallucinated track IDs or malformed JSON', () => {
    const badIds = parseCuratedPlaylistProposal(
      JSON.stringify({
        name: 'Imaginary Mix',
        curatorNotes: 'Fake tracks',
        trackIds: ['fake-1', 'fake-2'],
        recommendedEqPreset: 'flat',
      }),
      SEED_TRACKS,
    );
    expect(badIds.valid).toBe(false);
    expect(badIds.draft).toBeNull();
    expect(badIds.errorSummary).toMatch(/matched tracks/i);

    const malformed = parseCuratedPlaylistProposal('{ "name": broken }', SEED_TRACKS);
    expect(malformed.valid).toBe(false);
    expect(malformed.errorSummary).toMatch(/malformed JSON/i);

    const noJson = parseCuratedPlaylistProposal('Just plain text with no JSON', SEED_TRACKS);
    expect(noJson.valid).toBe(false);
    expect(noJson.errorSummary).toMatch(/structured JSON/i);
  });

  it('normalizes EQ preset strings gracefully', () => {
    expect(normalizeRecommendedEqPreset('Bass Boost')).toBe('bass-boost');
    expect(normalizeRecommendedEqPreset('vocal')).toBe('vocal');
    expect(normalizeRecommendedEqPreset('unknown-preset')).toBe('studio');
  });

  it('builds grounded album liner notes messages and parses structured highlights', () => {
    const lib = createSeedLibrary();
    const album = lib.albums[0];
    const messages = buildLinerNotesMessages(lib, album, 'Highlight tape warmth');
    expect(messages[1].text).toContain('Midnight Terminal');
    expect(messages[1].text).toContain('Kairo & The Tape Loop');

    const parsed = parseLinerNotesResponse(`\`\`\`json
{
  "headline": "Tape Warmth at 96kHz",
  "essay": "Midnight Terminal anchors the library with 92 combined plays across three ambient lo-fi studies.",
  "recommendedEqPreset": "late-night",
  "highlights": [
    { "heading": "Hi-Res Mastering", "tag": "FLAC 24-bit", "detail": "Captured at 96kHz for gentle analog roll-off." }
  ]
}
\`\`\``);
    expect(parsed.headline).toBe('Tape Warmth at 96kHz');
    expect(parsed.highlights).toHaveLength(1);
    expect(parsed.recommendedEqPreset).toBe('late-night');
  });
});
