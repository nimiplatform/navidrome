import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  ListMusic,
  Play,
  Plus,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  exportPlaylistToM3u8,
  formatDuration,
  formatRuleSummary,
  formatTotalDuration,
  parseM3u8Import,
  resolvePlaylistTracks,
} from '@/music/engine';
import type { EqPresetId, Playlist, Track } from '@/music/types';

interface PlaylistsViewProps {
  readonly playlists: readonly Playlist[];
  readonly tracks: readonly Track[];
  readonly selectedPlaylistId: string | null;
  readonly currentTrackId: string | null;
  readonly onSelectPlaylist: (playlistId: string) => void;
  readonly onPlayPlaylist: (playlist: Playlist) => void;
  readonly onCreatePlaylist: (name: string, description: string, trackIds: readonly string[]) => void;
  readonly onDeletePlaylist: (playlistId: string) => void;
  readonly onRemoveTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  readonly onApplyEqPreset: (preset: EqPresetId) => void;
  readonly onOpenAiCurator: () => void;
}

export const PlaylistsView: React.FC<PlaylistsViewProps> = ({
  playlists,
  tracks,
  selectedPlaylistId,
  currentTrackId,
  onSelectPlaylist,
  onPlayPlaylist,
  onCreatePlaylist,
  onDeletePlaylist,
  onRemoveTrackFromPlaylist,
  onApplyEqPreset,
  onOpenAiCurator,
}) => {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [importingM3u8, setImportingM3u8] = useState(false);
  const [m3u8Text, setM3u8Text] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const m3uFileRef = useRef<HTMLInputElement | null>(null);

  const activePlaylist = useMemo(
    () =>
      playlists.find((p) => p.id === selectedPlaylistId) ??
      playlists[0] ??
      null,
    [playlists, selectedPlaylistId],
  );

  const activeTracks = useMemo(
    () => (activePlaylist ? resolvePlaylistTracks(activePlaylist, tracks) : []),
    [activePlaylist, tracks],
  );

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onCreatePlaylist(newName.trim(), newDesc.trim() || 'Custom local studio playlist.', []);
    setNewName('');
    setNewDesc('');
    setCreating(false);
    setNotice(`Created custom playlist "${newName.trim()}".`);
  };

  const handleExportM3u8 = (playlist: Playlist) => {
    const content = exportPlaylistToM3u8(playlist, tracks);
    try {
      const blob = new Blob([content], { type: 'audio/x-mpegurl;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${playlist.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'playlist'}.m3u8`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // Headless fallback
    }
    setNotice(`Exported "${playlist.name}" as Extended M3U8 (${activeTracks.length} tracks).`);
  };

  const handleImportM3u8Text = (raw: string, fallbackName?: string) => {
    const res = parseM3u8Import(raw, tracks, fallbackName);
    if (res.matchedTrackIds.length === 0) {
      setNotice(
        `No tracks in this M3U8 matched your current library (${res.totalEntries} entries checked).`,
      );
      return;
    }
    onCreatePlaylist(
      res.playlistName,
      `Imported from M3U8 (${res.matchedTrackIds.length}/${res.totalEntries} library tracks matched).`,
      res.matchedTrackIds,
    );
    setImportingM3u8(false);
    setM3u8Text('');
    setNotice(
      `Imported "${res.playlistName}" with ${res.matchedTrackIds.length} matched tracks.`,
    );
  };

  const handleM3uFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    handleImportM3u8Text(text, file.name.replace(/\.m3u8?$/i, ''));
    e.target.value = '';
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight">
            Playlists &amp; Smart Playlists
          </h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {playlists.length} playlists · Dynamic smart filters, custom playlists, AI curations, and Extended M3U8 portability
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCreating((v) => !v)}
            className="nd-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            New Playlist
          </button>
          <button
            type="button"
            onClick={() => setImportingM3u8((v) => !v)}
            className="nd-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            Import M3U8
          </button>
          <button
            type="button"
            onClick={onOpenAiCurator}
            className="nd-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--nd-accent)' }} />
            AI Sommelier
          </button>
        </div>
      </div>

      {notice && (
        <div
          className="flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold"
          style={{
            backgroundColor: 'var(--nd-accent-soft)',
            borderColor: 'var(--nd-accent)',
            color: 'var(--nd-accent)',
          }}
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-0.5 cursor-pointer"
            aria-label="Dismiss notice"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {creating && (
        <form onSubmit={handleCreateSubmit} className="nd-card rounded-2xl p-4 space-y-3">
          <div className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--nd-accent)' }}>
            Create Custom Playlist
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Playlist name (e.g. Weekend Vinyl Spin)"
              className="nd-input rounded-xl px-3 py-2 text-xs"
              required
            />
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Optional description"
              className="nd-input rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="nd-btn-secondary rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="nd-btn-primary rounded-lg px-4 py-1.5 text-xs font-bold cursor-pointer"
            >
              Create Playlist
            </button>
          </div>
        </form>
      )}

      {importingM3u8 && (
        <div className="nd-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--nd-accent)' }}>
              Import Extended M3U8 Playlist
            </div>
            <div>
              <input
                ref={m3uFileRef}
                type="file"
                accept=".m3u,.m3u8,text/plain"
                className="hidden"
                onChange={(e) => void handleM3uFileChange(e)}
              />
              <button
                type="button"
                onClick={() => m3uFileRef.current?.click()}
                className="nd-btn-secondary rounded-lg px-3 py-1 text-[11px] font-semibold cursor-pointer"
              >
                Choose .m3u8 File
              </button>
            </div>
          </div>
          <textarea
            rows={4}
            value={m3u8Text}
            onChange={(e) => setM3u8Text(e.target.value)}
            placeholder={'#EXTM3U\n#PLAYLIST:Midnight Desk Mix\n#EXTINF:214,Kairo & The Tape Loop - Rain on Platform 9\nkairo/rain-on-platform-9.flac'}
            className="nd-input w-full rounded-xl p-3 font-mono text-[11px]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setImportingM3u8(false)}
              className="nd-btn-secondary rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!m3u8Text.trim()}
              onClick={() => handleImportM3u8Text(m3u8Text)}
              className="nd-btn-primary rounded-lg px-4 py-1.5 text-xs font-bold cursor-pointer"
            >
              Parse &amp; Import M3U8
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Playlist Sidebar Cards */}
        <div className="lg:col-span-4 space-y-2.5">
          {playlists.map((pl) => {
            const resolved = resolvePlaylistTracks(pl, tracks);
            const selected = activePlaylist?.id === pl.id;
            return (
              <button
                key={pl.id}
                type="button"
                onClick={() => onSelectPlaylist(pl.id)}
                className="w-full text-left rounded-2xl border p-3.5 transition-all cursor-pointer"
                style={{
                  backgroundColor: selected ? 'var(--nd-accent-soft)' : 'var(--bg-card)',
                  borderColor: selected ? 'var(--nd-accent)' : 'var(--border-card)',
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-extrabold text-sm truncate">{pl.name}</div>
                    <p className="text-[11px] line-clamp-2 mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {pl.description}
                    </p>
                  </div>
                  <span
                    className="shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase"
                    style={
                      pl.kind === 'smart'
                        ? { backgroundColor: 'var(--nd-indigo-soft)', color: 'var(--nd-indigo)' }
                        : pl.kind === 'ai'
                          ? { backgroundColor: 'var(--nd-emerald-soft)', color: 'var(--nd-emerald)' }
                          : { backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }
                    }
                  >
                    {pl.kind === 'smart' ? 'Smart' : pl.kind === 'ai' ? 'AI' : 'Custom'}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  <span>{resolved.length} tracks</span>
                  <span>
                    {formatTotalDuration(resolved.reduce((s, t) => s + t.durationSec, 0))}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Playlist Detail */}
        <div className="lg:col-span-8">
          {activePlaylist ? (
            <div className="nd-card rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase"
                      style={{
                        backgroundColor:
                          activePlaylist.kind === 'smart'
                            ? 'var(--nd-indigo-soft)'
                            : activePlaylist.kind === 'ai'
                              ? 'var(--nd-emerald-soft)'
                              : 'var(--nd-accent-soft)',
                        color:
                          activePlaylist.kind === 'smart'
                            ? 'var(--nd-indigo)'
                            : activePlaylist.kind === 'ai'
                              ? 'var(--nd-emerald)'
                              : 'var(--nd-accent)',
                      }}
                    >
                      {activePlaylist.kind === 'smart' ? (
                        <Wand2 className="h-3 w-3" />
                      ) : activePlaylist.kind === 'ai' ? (
                        <Sparkles className="h-3 w-3" />
                      ) : (
                        <ListMusic className="h-3 w-3" />
                      )}
                      {activePlaylist.kind} playlist
                    </span>
                    <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      {activeTracks.length} tracks ·{' '}
                      {formatTotalDuration(activeTracks.reduce((s, t) => s + t.durationSec, 0))}
                    </span>
                  </div>
                  <h2 className="text-lg font-extrabold">{activePlaylist.name}</h2>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {activePlaylist.description}
                  </p>

                  {activePlaylist.kind === 'smart' && activePlaylist.rules && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                        Live Rules:
                      </span>
                      {activePlaylist.rules.map((rule, idx) => (
                        <span
                          key={idx}
                          className="rounded-md px-2 py-0.5 text-[11px] font-semibold"
                          style={{
                            backgroundColor: 'var(--bg-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          {formatRuleSummary(rule)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={activeTracks.length === 0}
                    onClick={() => onPlayPlaylist(activePlaylist)}
                    className="nd-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Play All
                  </button>
                  {activePlaylist.recommendedEqPreset && (
                    <button
                      type="button"
                      onClick={() => {
                        onApplyEqPreset(activePlaylist.recommendedEqPreset!);
                        setNotice(`Applied "${activePlaylist.recommendedEqPreset}" Studio EQ preset.`);
                      }}
                      className="nd-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer"
                    >
                      <Sliders className="h-3.5 w-3.5" />
                      EQ: {activePlaylist.recommendedEqPreset}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleExportM3u8(activePlaylist)}
                    className="nd-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export M3U8
                  </button>
                  {activePlaylist.kind !== 'smart' && (
                    <button
                      type="button"
                      onClick={() => onDeletePlaylist(activePlaylist.id)}
                      className="nd-btn-secondary rounded-xl p-2 cursor-pointer"
                      aria-label={`Delete playlist ${activePlaylist.name}`}
                      title="Delete playlist"
                    >
                      <Trash2 className="h-3.5 w-3.5" style={{ color: 'var(--nd-rose)' }} />
                    </button>
                  )}
                </div>
              </div>

              <div className="divide-y rounded-xl border overflow-hidden" style={{ borderColor: 'var(--border-card)' }}>
                {activeTracks.length === 0 ? (
                  <div className="p-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    No tracks in this playlist yet. Add tracks from the Songs library or ask the AI Music Curator.
                  </div>
                ) : (
                  activeTracks.map((track, idx) => {
                    const isCurrent = track.id === currentTrackId;
                    return (
                      <div
                        key={track.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                        style={{
                          borderColor: 'var(--border-card)',
                          backgroundColor: isCurrent ? 'var(--nd-accent-soft)' : undefined,
                        }}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-5 text-right tabular-nums font-semibold" style={{ color: 'var(--text-muted)' }}>
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <div
                              className="font-bold truncate"
                              style={{ color: isCurrent ? 'var(--nd-accent)' : 'var(--text-primary)' }}
                            >
                              {track.title}
                            </div>
                            <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                              {track.artist} · {track.album} · {track.bpm} BPM
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <span
                            className="hidden sm:inline rounded px-1.5 py-0.5 text-[10px] font-bold"
                            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--nd-accent)' }}
                          >
                            {track.codecBadge}
                          </span>
                          <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                            {formatDuration(track.durationSec)}
                          </span>
                          {activePlaylist.kind !== 'smart' && (
                            <button
                              type="button"
                              onClick={() => onRemoveTrackFromPlaylist(activePlaylist.id, track.id)}
                              className="rounded p-1 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                              aria-label={`Remove ${track.title} from playlist`}
                            >
                              <X className="h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
