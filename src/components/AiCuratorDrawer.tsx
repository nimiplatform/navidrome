import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Disc3,
  Loader2,
  Sliders,
  Sparkles,
  Square,
  Wand2,
  X,
} from 'lucide-react';
import {
  SLOT_DJ_CURATOR,
  streamDjCuratorTurn,
  type StreamDjCuratorOptions,
  type StreamDjCuratorResult,
} from '@/lib/nimi-adapter';
import {
  buildLinerNotesMessages,
  buildPlaylistCuratorMessages,
  parseCuratedPlaylistProposal,
  parseLinerNotesResponse,
  SAMPLE_CURATOR_PROMPT,
  type CuratedPlaylistDraft,
  type ParsedLinerNotes,
} from '@/lib/nimi-dj-curator';
import { formatDuration } from '@/music/engine';
import type { Album, EqPresetId, NavidromeLibraryState } from '@/music/types';

interface AiCuratorDrawerProps {
  readonly open: boolean;
  readonly initialTab?: 'playlist' | 'liner-notes';
  readonly initialAlbumId?: string | null;
  readonly library: NavidromeLibraryState;
  readonly abortNonce: number;
  readonly onClose: () => void;
  readonly onSaveCuratedPlaylist: (draft: CuratedPlaylistDraft) => void;
  readonly onApplyEqPreset: (preset: Exclude<EqPresetId, 'custom'>) => void;
  readonly streamTurnFn?: (
    options: StreamDjCuratorOptions,
  ) => Promise<StreamDjCuratorResult>;
}

const LINER_FOCUS_PRESETS = [
  'Analyze my favorite artists, hi-res codec tastes, and late-night BPM sweet spot',
  'Write collector vinyl liner notes highlighting harmonic mood and instrumentation',
  'Compare the sonic transitions across my top-played tracks',
];

export const AiCuratorDrawer: React.FC<AiCuratorDrawerProps> = ({
  open,
  initialTab = 'playlist',
  initialAlbumId = null,
  library,
  abortNonce,
  onClose,
  onSaveCuratedPlaylist,
  onApplyEqPreset,
  streamTurnFn = streamDjCuratorTurn,
}) => {
  const [tab, setTab] = useState<'playlist' | 'liner-notes'>(initialTab);
  const [vibeInput, setVibeInput] = useState('');
  const [selectedAlbumId, setSelectedAlbumId] = useState<string>(initialAlbumId ?? '');
  const [linerFocus, setLinerFocus] = useState('');

  const [streaming, setStreaming] = useState(false);
  const [streamedText, setStreamedText] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [draft, setDraft] = useState<CuratedPlaylistDraft | null>(null);
  const [linerNotes, setLinerNotes] = useState<ParsedLinerNotes | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      if (initialAlbumId !== undefined) {
        setSelectedAlbumId(initialAlbumId ?? '');
      }
    }
  }, [open, initialTab, initialAlbumId]);

  useEffect(() => {
    if (abortNonce > 0 && abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setStreaming(false);
    }
  }, [abortNonce]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  if (!open) return null;

  const stopStreaming = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setStreaming(false);
  };

  const handleCuratePlaylist = async () => {
    if (streaming || !vibeInput.trim()) return;
    setErrorMessage(null);
    setSavedNotice(null);
    setDraft(null);
    setStreamedText('');

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setStreaming(true);

    const messages = buildPlaylistCuratorMessages(vibeInput, library.tracks);
    const result = await streamTurnFn({
      feature: 'AI Music Curator & Smart Playlist Sommelier',
      messages,
      signal: controller.signal,
      onDelta: (_chunk, fullText) => {
        setStreamedText(fullText);
      },
    });

    if (abortControllerRef.current === controller) {
      abortControllerRef.current = null;
      setStreaming(false);
    }

    if (result.status === 'connection-required') {
      setErrorMessage(
        'Connect to Nimi PC and choose a text model in the model pill above to curate playlists from your library.',
      );
      return;
    }
    if (result.status === 'failed') {
      setErrorMessage(result.message || 'AI playlist curation failed. Please try again.');
      return;
    }
    if (result.status === 'canceled') {
      return;
    }

    const validated = parseCuratedPlaylistProposal(result.text, library.tracks);
    if (!validated.valid || !validated.draft) {
      setErrorMessage(
        validated.errorSummary ??
          'Could not ground a valid playlist against your local track library.',
      );
      return;
    }

    setDraft(validated.draft);
  };

  const handleSaveDraft = () => {
    if (!draft) return;
    onSaveCuratedPlaylist(draft);
    setSavedNotice(
      `Saved "${draft.name}" (${draft.trackIds.length} tracks), queued for playback, and set Studio EQ to ${draft.recommendedEqPreset}.`,
    );
    setDraft(null);
    setStreamedText('');
  };

  const handleGenerateLinerNotes = async () => {
    if (streaming) return;
    setErrorMessage(null);
    setLinerNotes(null);
    setStreamedText('');

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setStreaming(true);

    const targetAlbum: Album | null = selectedAlbumId
      ? library.albums.find((a) => a.id === selectedAlbumId) ?? null
      : null;

    const messages = buildLinerNotesMessages(library, targetAlbum, linerFocus);
    const result = await streamTurnFn({
      feature: 'Listening Taste & Album Liner Notes',
      messages,
      signal: controller.signal,
      onDelta: (_chunk, fullText) => {
        setStreamedText(fullText);
      },
    });

    if (abortControllerRef.current === controller) {
      abortControllerRef.current = null;
      setStreaming(false);
    }

    if (result.status === 'connection-required') {
      setErrorMessage(
        'Connect to Nimi PC and select a text model in the pill above to generate album liner notes and taste insights.',
      );
      return;
    }
    if (result.status === 'failed') {
      setErrorMessage(result.message || 'Could not generate liner notes. Please retry.');
      return;
    }
    if (result.status === 'canceled') {
      return;
    }

    const parsed = parseLinerNotesResponse(result.text);
    if (!parsed.essay && parsed.highlights.length === 0) {
      setErrorMessage('The AI response was empty. Please try generating liner notes again.');
      return;
    }
    setLinerNotes(parsed);
  };

  const trackById = new Map(library.tracks.map((t) => [t.id, t]));

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="navi-ai-drawer-title"
    >
      <div
        data-testid="navi-ai-drawer"
        className="flex h-full w-full max-w-xl flex-col border-l"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-card)',
          boxShadow: 'var(--shadow-pop)',
        }}
      >
        {/* Drawer Header: ONLY location where <nimi-model-pill slot-id="dj_curator"> is mounted */}
        <div
          className="flex items-center justify-between gap-3 border-b px-5 py-4"
          style={{ borderColor: 'var(--border-card)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--nd-accent-soft)', color: 'var(--nd-accent)' }}
            >
              <Sparkles className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <h2 id="navi-ai-drawer-title" className="truncate text-sm font-extrabold">
                AI Music Curator &amp; Sommelier
              </h2>
              <p className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                AI-generated playlists &amp; liner notes grounded in your local library
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <nimi-model-pill slot-id={SLOT_DJ_CURATOR} />
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
              aria-label="Close AI Music Curator drawer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="border-b px-5 py-3" style={{ borderColor: 'var(--border-card)' }}>
          <div
            className="grid grid-cols-2 gap-1 rounded-xl border p-1"
            style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-card)' }}
          >
            <button
              type="button"
              onClick={() => {
                setTab('playlist');
                setErrorMessage(null);
              }}
              className="rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer"
              style={
                tab === 'playlist'
                  ? { backgroundColor: 'var(--bg-card)', color: 'var(--nd-accent)' }
                  : { color: 'var(--text-muted)' }
              }
            >
              Smart Playlist Sommelier
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('liner-notes');
                setErrorMessage(null);
              }}
              className="rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer"
              style={
                tab === 'liner-notes'
                  ? { backgroundColor: 'var(--bg-card)', color: 'var(--nd-accent)' }
                  : { color: 'var(--text-muted)' }
              }
            >
              Taste &amp; Album Liner Notes
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {errorMessage && (
            <div
              data-testid="navi-ai-error"
              className="flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs font-medium"
              style={{
                backgroundColor: 'var(--nd-rose-soft)',
                borderColor: 'var(--nd-rose)',
                color: 'var(--nd-rose)',
              }}
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {savedNotice && (
            <div
              className="flex items-center gap-2 rounded-xl border px-3.5 py-3 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--nd-emerald-soft)',
                borderColor: 'var(--nd-emerald)',
                color: 'var(--nd-emerald)',
              }}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{savedNotice}</span>
            </div>
          )}

          {tab === 'playlist' ? (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="navi-ai-input" className="text-xs font-bold">
                    Describe a Mood, Activity, or BPM Vibe
                  </label>
                  <button
                    type="button"
                    data-testid="navi-ai-sample-btn"
                    onClick={() => {
                      setVibeInput(SAMPLE_CURATOR_PROMPT);
                      setErrorMessage(null);
                      setSavedNotice(null);
                    }}
                    className="nd-btn-secondary rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                  >
                    Use Sample Vibe
                  </button>
                </div>

                <textarea
                  id="navi-ai-input"
                  data-testid="navi-ai-input"
                  rows={3}
                  value={vibeInput}
                  onChange={(e) => setVibeInput(e.target.value)}
                  placeholder='e.g. "Rainy midnight coding session — atmospheric ambient and mellow lo-fi under 100 BPM"'
                  className="nd-input w-full rounded-xl p-3 text-xs leading-relaxed"
                />

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Grounds strictly against {library.tracks.length} tracks in your local library
                  </span>

                  {streaming ? (
                    <button
                      type="button"
                      onClick={stopStreaming}
                      className="nd-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer"
                    >
                      <Square className="h-3.5 w-3.5" />
                      Stop
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="navi-ai-generate-btn"
                      disabled={!vibeInput.trim()}
                      onClick={() => void handleCuratePlaylist()}
                      className="nd-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold cursor-pointer"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      Curate Playlist
                    </button>
                  )}
                </div>
              </div>

              {streaming && (
                <div
                  className="rounded-xl border p-3.5 space-y-2"
                  style={{ borderColor: 'var(--border-card)', backgroundColor: 'var(--bg-subtle)' }}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--nd-accent)' }}>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Sequencing tracks &amp; matching studio EQ contour...
                  </div>
                  {streamedText && (
                    <pre className="max-h-40 overflow-auto whitespace-pre-wrap font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {streamedText}
                    </pre>
                  )}
                </div>
              )}

              {draft && (
                <div
                  className="rounded-2xl border p-4 space-y-4"
                  style={{ borderColor: 'var(--nd-accent)', backgroundColor: 'var(--bg-subtle)' }}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--nd-accent)' }}>
                        Curated Playlist Ready
                      </span>
                      <span
                        className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold"
                        style={{ backgroundColor: 'var(--nd-indigo-soft)', color: 'var(--nd-indigo)' }}
                      >
                        <Sliders className="h-3 w-3" />
                        Recommended EQ: {draft.recommendedEqPreset}
                      </span>
                    </div>
                    <h3 className="text-base font-extrabold">{draft.name}</h3>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      {draft.curatorNotes}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                      Sequenced Library Tracks ({draft.trackIds.length})
                    </div>
                    {draft.trackIds.map((id, index) => {
                      const track = trackById.get(id);
                      if (!track) return null;
                      return (
                        <div
                          key={track.id}
                          className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
                          style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-card)' }}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-4 text-right tabular-nums font-bold" style={{ color: 'var(--nd-accent)' }}>
                              {index + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="font-bold truncate">{track.title}</div>
                              <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                                {track.artist} · {track.bpm} BPM · {track.codecBadge}
                              </div>
                            </div>
                          </div>
                          <span className="tabular-nums text-[11px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                            {formatDuration(track.durationSec)}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    data-testid="navi-ai-save-playlist-btn"
                    onClick={handleSaveDraft}
                    className="nd-btn-primary w-full rounded-xl py-2.5 text-xs font-bold cursor-pointer"
                  >
                    Save Playlist &amp; Queue ({draft.trackIds.length} Tracks)
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* Tab 2: Listening Taste & Album Liner Notes */
            <div className="space-y-4">
              <div className="space-y-2">
                <label htmlFor="navi-liner-album-select" className="text-xs font-bold">
                  Target Scope
                </label>
                <select
                  id="navi-liner-album-select"
                  value={selectedAlbumId}
                  onChange={(e) => setSelectedAlbumId(e.target.value)}
                  className="nd-input w-full rounded-xl px-3 py-2 text-xs font-semibold"
                >
                  <option value="">Full Library Listening Taste Profile</option>
                  {library.albums.map((alb) => (
                    <option key={alb.id} value={alb.id}>
                      Album Liner Notes: {alb.title} — {alb.artist} ({alb.year})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {LINER_FOCUS_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setLinerFocus(preset)}
                    className="nd-btn-secondary rounded-full px-3 py-1 text-[11px] font-medium cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <textarea
                rows={2}
                value={linerFocus}
                onChange={(e) => setLinerFocus(e.target.value)}
                placeholder="Optional angle (e.g. instrumentation, recording texture, or play-count favorites)"
                className="nd-input w-full rounded-xl p-3 text-xs"
              />

              <div className="flex justify-end">
                {streaming ? (
                  <button
                    type="button"
                    onClick={stopStreaming}
                    className="nd-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer"
                  >
                    <Square className="h-3.5 w-3.5" />
                    Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleGenerateLinerNotes()}
                    className="nd-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold cursor-pointer"
                  >
                    <Disc3 className="h-3.5 w-3.5" />
                    Generate Liner Notes
                  </button>
                )}
              </div>

              {streaming && (
                <div
                  className="rounded-xl border p-3.5 space-y-2"
                  style={{ borderColor: 'var(--border-card)', backgroundColor: 'var(--bg-subtle)' }}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--nd-accent)' }}>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Composing grounded musicologist notes...
                  </div>
                  {streamedText && (
                    <pre className="max-h-40 overflow-auto whitespace-pre-wrap font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {streamedText}
                    </pre>
                  )}
                </div>
              )}

              {linerNotes && (
                <div
                  className="rounded-2xl border p-4 space-y-3.5"
                  style={{ borderColor: 'var(--border-card)', backgroundColor: 'var(--bg-subtle)' }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-extrabold">{linerNotes.headline}</h3>
                    {linerNotes.recommendedEqPreset && (
                      <button
                        type="button"
                        onClick={() => {
                          onApplyEqPreset(linerNotes.recommendedEqPreset!);
                          setSavedNotice(
                            `Applied "${linerNotes.recommendedEqPreset}" Studio EQ preset.`,
                          );
                        }}
                        className="nd-btn-secondary shrink-0 inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                      >
                        <Sliders className="h-3 w-3" />
                        Apply {linerNotes.recommendedEqPreset} EQ
                      </button>
                    )}
                  </div>

                  {linerNotes.essay && (
                    <p className="text-xs leading-relaxed whitespace-pre-line" style={{ color: 'var(--text-secondary)' }}>
                      {linerNotes.essay}
                    </p>
                  )}

                  {linerNotes.highlights.length > 0 && (
                    <div className="space-y-2">
                      {linerNotes.highlights.map((item, idx) => (
                        <div
                          key={`${item.heading}-${idx}`}
                          className="rounded-xl border p-3 space-y-1"
                          style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-card)' }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold">{item.heading}</span>
                            <span
                              className="rounded px-2 py-0.5 text-[10px] font-bold"
                              style={{ backgroundColor: 'var(--nd-accent-soft)', color: 'var(--nd-accent)' }}
                            >
                              {item.tag}
                            </span>
                          </div>
                          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                            {item.detail}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
