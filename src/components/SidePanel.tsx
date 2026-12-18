import React, { useMemo } from 'react';
import { Clock, Disc3, ListMusic, Mic2, Play, Trash2, X } from 'lucide-react';
import { formatDuration, getActiveLyricIndex, parseLrc } from '@/music/engine';
import type { ScrobbleEntry, Track } from '@/music/types';

interface SidePanelProps {
  readonly activeTab: 'queue' | 'lyrics' | 'history' | null;
  readonly queueTracks: readonly Track[];
  readonly currentTrack: Track | null;
  readonly playing: boolean;
  readonly currentTimeSec: number;
  readonly scrobbles: readonly ScrobbleEntry[];
  readonly onChangeTab: (tab: 'queue' | 'lyrics' | 'history') => void;
  readonly onClose: () => void;
  readonly onPlayTrack: (trackId: string) => void;
  readonly onRemoveFromQueue: (trackId: string) => void;
  readonly onSeek: (timeSec: number) => void;
}

export const SidePanel: React.FC<SidePanelProps> = ({
  activeTab,
  queueTracks,
  currentTrack,
  playing,
  currentTimeSec,
  scrobbles,
  onChangeTab,
  onClose,
  onPlayTrack,
  onRemoveFromQueue,
  onSeek,
}) => {
  const parsedLrc = useMemo(
    () => parseLrc(currentTrack?.lrcLyrics ?? ''),
    [currentTrack?.lrcLyrics],
  );
  const activeLyricIdx = getActiveLyricIndex(parsedLrc.lines, currentTimeSec);

  if (!activeTab) return null;

  return (
    <aside
      className="w-full lg:w-80 shrink-0 border-l flex flex-col overflow-hidden"
      style={{
        backgroundColor: 'var(--bg-card)',
        borderColor: 'var(--border-card)',
      }}
    >
      <div
        className="flex items-center justify-between gap-2 border-b px-3.5 py-3"
        style={{ borderColor: 'var(--border-card)' }}
      >
        <div
          className="grid grid-cols-3 gap-1 rounded-lg border p-0.5 flex-1"
          style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-card)' }}
        >
          {(
            [
              { id: 'queue', label: 'Queue', icon: ListMusic },
              { id: 'lyrics', label: 'Lyrics', icon: Mic2 },
              { id: 'history', label: 'History', icon: Clock },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onChangeTab(id)}
              className="inline-flex items-center justify-center gap-1 rounded-md py-1 text-[11px] font-bold cursor-pointer transition-colors"
              style={
                activeTab === id
                  ? { backgroundColor: 'var(--bg-card)', color: 'var(--nd-accent)' }
                  : { color: 'var(--text-muted)' }
              }
            >
              <Icon className="h-3 w-3" />
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
          style={{ color: 'var(--text-muted)' }}
          aria-label="Close side panel"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-2">
        {activeTab === 'queue' && (
          <>
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              <span>Play Queue ({queueTracks.length})</span>
            </div>
            {queueTracks.map((track) => {
              const isCurrent = track.id === currentTrack?.id;
              return (
                <div
                  key={track.id}
                  className="flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-xs"
                  style={{
                    borderColor: isCurrent ? 'var(--nd-accent)' : 'var(--border-card)',
                    backgroundColor: isCurrent ? 'var(--nd-accent-soft)' : 'var(--bg-subtle)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => onPlayTrack(track.id)}
                    className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    {isCurrent && playing ? (
                      <Disc3 className="h-3.5 w-3.5 shrink-0 animate-spin" style={{ color: 'var(--nd-accent)' }} />
                    ) : (
                      <Play className="h-3 w-3 shrink-0 fill-current" style={{ color: 'var(--text-muted)' }} />
                    )}
                    <div className="min-w-0">
                      <div className="truncate font-bold">{track.title}</div>
                      <div className="truncate text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {track.artist} · {formatDuration(track.durationSec)}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveFromQueue(track.id)}
                    className="rounded p-1 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer shrink-0"
                    aria-label={`Remove ${track.title} from queue`}
                  >
                    <Trash2 className="h-3 w-3" style={{ color: 'var(--text-muted)' }} />
                  </button>
                </div>
              );
            })}
          </>
        )}

        {activeTab === 'lyrics' && (
          <div className="space-y-2">
            {currentTrack && (
              <div className="pb-2 border-b" style={{ borderColor: 'var(--border-card)' }}>
                <div className="text-xs font-extrabold truncate">{currentTrack.title}</div>
                <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                  {currentTrack.artist} · Click any line to jump
                </div>
              </div>
            )}
            {parsedLrc.lines.length === 0 ? (
              <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                No synchronized LRC lyrics for this track.
              </p>
            ) : (
              parsedLrc.lines.map((line, i) => {
                const active = i === activeLyricIdx;
                return (
                  <button
                    key={`${line.timeSec}-${i}`}
                    type="button"
                    onClick={() => onSeek(line.timeSec)}
                    className="w-full rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer flex items-baseline gap-2"
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--nd-accent-soft)',
                            color: 'var(--nd-accent)',
                            fontWeight: 700,
                          }
                        : { color: 'var(--text-secondary)' }
                    }
                  >
                    <span className="text-[10px] font-mono tabular-nums opacity-70 shrink-0">
                      {formatDuration(line.timeSec)}
                    </span>
                    <span className="leading-relaxed">{line.text}</span>
                  </button>
                );
              })
            )}
          </div>
        )}

        {activeTab === 'history' && (
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Recent Scrobbles ({scrobbles.length})
            </div>
            {scrobbles.slice(0, 20).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onPlayTrack(item.trackId)}
                className="w-full rounded-xl border px-3 py-2 text-left text-xs transition-colors hover:border-sky-500 cursor-pointer"
                style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-card)' }}
              >
                <div className="font-bold truncate">{item.title}</div>
                <div className="flex items-center justify-between text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  <span className="truncate">{item.artist}</span>
                  <span className="tabular-nums shrink-0 ml-2">
                    {new Date(item.playedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};
