import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Disc3,
  Heart,
  ListPlus,
  Play,
  Plus,
  Star,
} from 'lucide-react';
import { formatDuration } from '@/music/engine';
import type { Playlist, Track } from '@/music/types';

type SortField = 'title' | 'artist' | 'album' | 'bpm' | 'rating' | 'playCount' | 'durationSec';

interface SongsViewProps {
  readonly tracks: readonly Track[];
  readonly customPlaylists: readonly Playlist[];
  readonly currentTrackId: string | null;
  readonly playing: boolean;
  readonly searchQuery: string;
  readonly onPlayTrack: (trackId: string, queueIds?: readonly string[]) => void;
  readonly onQueueTracks: (trackIds: readonly string[]) => void;
  readonly onToggleFavorite: (trackId: string) => void;
  readonly onSetRating: (trackId: string, rating: Track['rating']) => void;
  readonly onAddTrackToPlaylist: (playlistId: string, trackId: string) => void;
}

export const SongsView: React.FC<SongsViewProps> = ({
  tracks,
  customPlaylists,
  currentTrackId,
  playing,
  searchQuery,
  onPlayTrack,
  onQueueTracks,
  onToggleFavorite,
  onSetRating,
  onAddTrackToPlaylist,
}) => {
  const [sortField, setSortField] = useState<SortField>('playCount');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [formatFilter, setFormatFilter] = useState<string>('ALL');
  const [playlistMenuTrackId, setPlaylistMenuTrackId] = useState<string | null>(null);

  const formats = useMemo(() => {
    const set = new Set(tracks.map((t) => t.format));
    return ['ALL', ...Array.from(set)];
  }, [tracks]);

  const sortedTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = tracks.filter((t) => {
      if (onlyFavorites && !t.favorite) return false;
      if (formatFilter !== 'ALL' && t.format !== formatFilter) return false;
      if (!q) return true;
      const hay = `${t.title} ${t.artist} ${t.album} ${t.genre} ${t.codecBadge} ${t.moods.join(' ')}`.toLowerCase();
      return hay.includes(q);
    });

    const mult = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortField) {
        case 'title':
          return a.title.localeCompare(b.title) * mult;
        case 'artist':
          return a.artist.localeCompare(b.artist) * mult;
        case 'album':
          return a.album.localeCompare(b.album) * mult;
        case 'bpm':
          return (a.bpm - b.bpm) * mult;
        case 'rating':
          return (a.rating - b.rating) * mult;
        case 'durationSec':
          return (a.durationSec - b.durationSec) * mult;
        case 'playCount':
        default:
          return (a.playCount - b.playCount) * mult;
      }
    });
  }, [tracks, searchQuery, onlyFavorites, formatFilter, sortField, sortDir]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'title' || field === 'artist' || field === 'album' ? 'asc' : 'desc');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight">Songs Library</h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Showing {sortedTracks.length} of {tracks.length} tracks · Click headers to sort, heart to favorite, or rate 1–5 stars
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyFavorites((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border cursor-pointer transition-colors"
            style={
              onlyFavorites
                ? {
                    backgroundColor: 'var(--nd-rose-soft)',
                    borderColor: 'var(--nd-rose)',
                    color: 'var(--nd-rose)',
                  }
                : {
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-card)',
                    color: 'var(--text-secondary)',
                  }
            }
          >
            <Heart className={`h-3.5 w-3.5 ${onlyFavorites ? 'fill-current' : ''}`} />
            Favorites Only
          </button>

          <div
            className="inline-flex items-center rounded-lg border p-0.5"
            style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-card)' }}
          >
            {formats.map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFormatFilter(fmt)}
                className="rounded-md px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors"
                style={
                  formatFilter === fmt
                    ? { backgroundColor: 'var(--bg-card)', color: 'var(--nd-accent)' }
                    : { color: 'var(--text-muted)' }
                }
              >
                {fmt}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="nd-card rounded-2xl overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr
              className="border-b text-[11px] uppercase tracking-wider"
              style={{ borderColor: 'var(--border-card)', color: 'var(--text-muted)' }}
            >
              <th className="py-3 pl-4 pr-2 w-10">#</th>
              <th className="py-3 px-2">
                <button
                  type="button"
                  onClick={() => toggleSort('title')}
                  className="inline-flex items-center gap-1 font-bold hover:underline cursor-pointer"
                >
                  Title <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="py-3 px-2 hidden md:table-cell">
                <button
                  type="button"
                  onClick={() => toggleSort('album')}
                  className="inline-flex items-center gap-1 font-bold hover:underline cursor-pointer"
                >
                  Album <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="py-3 px-2 hidden lg:table-cell">Codec</th>
              <th className="py-3 px-2 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('bpm')}
                  className="inline-flex items-center gap-1 font-bold hover:underline cursor-pointer"
                >
                  BPM <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="py-3 px-2 text-center">
                <button
                  type="button"
                  onClick={() => toggleSort('rating')}
                  className="inline-flex items-center gap-1 font-bold hover:underline cursor-pointer"
                >
                  Rating <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="py-3 px-2 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('playCount')}
                  className="inline-flex items-center gap-1 font-bold hover:underline cursor-pointer"
                >
                  Plays <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="py-3 px-2 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('durationSec')}
                  className="inline-flex items-center gap-1 font-bold hover:underline cursor-pointer"
                >
                  Time <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="py-3 pl-2 pr-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: 'var(--border-card)' }}>
            {sortedTracks.map((track) => {
              const isCurrent = track.id === currentTrackId;
              const queueIds = sortedTracks.map((t) => t.id);
              return (
                <tr
                  key={track.id}
                  className="transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.03]"
                  style={{
                    borderColor: 'var(--border-card)',
                    backgroundColor: isCurrent ? 'var(--nd-accent-soft)' : undefined,
                  }}
                >
                  <td className="py-2.5 pl-4 pr-2">
                    <button
                      type="button"
                      onClick={() => onPlayTrack(track.id, queueIds)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer"
                      style={{
                        backgroundColor: isCurrent ? 'var(--nd-accent)' : 'var(--bg-subtle)',
                        color: isCurrent ? '#ffffff' : 'var(--text-secondary)',
                      }}
                      aria-label={`Play ${track.title}`}
                    >
                      {isCurrent && playing ? (
                        <Disc3 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Play className="h-3 w-3 fill-current" />
                      )}
                    </button>
                  </td>
                  <td className="py-2.5 px-2 max-w-[230px]">
                    <div
                      className="font-bold truncate"
                      style={{ color: isCurrent ? 'var(--nd-accent)' : 'var(--text-primary)' }}
                    >
                      {track.title}
                    </div>
                    <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                      {track.artist} · {track.genre}
                    </div>
                  </td>
                  <td className="py-2.5 px-2 hidden md:table-cell max-w-[170px] truncate" style={{ color: 'var(--text-secondary)' }}>
                    {track.album}
                  </td>
                  <td className="py-2.5 px-2 hidden lg:table-cell whitespace-nowrap">
                    <span
                      className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                      style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--nd-accent)' }}
                    >
                      {track.codecBadge}
                    </span>
                  </td>
                  <td className="py-2.5 px-2 text-right tabular-nums font-medium" style={{ color: 'var(--text-secondary)' }}>
                    {track.bpm}
                  </td>
                  <td className="py-2.5 px-2">
                    <div className="flex items-center justify-center gap-0.5">
                      {([1, 2, 3, 4, 5] as const).map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() =>
                            onSetRating(track.id, track.rating === star ? 0 : star)
                          }
                          className="p-0.5 cursor-pointer"
                          aria-label={`Rate ${track.title} ${star} stars`}
                        >
                          <Star
                            className="h-3.5 w-3.5"
                            style={{
                              color:
                                star <= track.rating
                                  ? 'var(--nd-amber)'
                                  : 'var(--border-input)',
                              fill: star <= track.rating ? 'var(--nd-amber)' : 'none',
                            }}
                          />
                        </button>
                      ))}
                    </div>
                  </td>
                  <td className="py-2.5 px-2 text-right tabular-nums font-semibold">
                    {track.playCount}
                  </td>
                  <td className="py-2.5 px-2 text-right tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {formatDuration(track.durationSec)}
                  </td>
                  <td className="py-2.5 pl-2 pr-4">
                    <div className="flex items-center justify-end gap-1 relative">
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(track.id)}
                        className="rounded-md p-1.5 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                        aria-label={`Favorite ${track.title}`}
                      >
                        <Heart
                          className="h-3.5 w-3.5"
                          style={{
                            color: track.favorite ? 'var(--nd-rose)' : 'var(--text-muted)',
                            fill: track.favorite ? 'var(--nd-rose)' : 'none',
                          }}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => onQueueTracks([track.id])}
                        className="rounded-md p-1.5 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                        aria-label={`Add ${track.title} to queue`}
                        title="Add to play queue"
                      >
                        <ListPlus className="h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
                      </button>
                      {customPlaylists.length > 0 && (
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() =>
                              setPlaylistMenuTrackId((prev) =>
                                prev === track.id ? null : track.id,
                              )
                            }
                            className="rounded-md p-1.5 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                            aria-label={`Add ${track.title} to playlist`}
                            title="Add to custom playlist"
                          >
                            <Plus className="h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
                          </button>
                          {playlistMenuTrackId === track.id && (
                            <div
                              className="absolute right-0 top-8 z-20 w-48 rounded-xl border p-1.5 shadow-lg space-y-0.5"
                              style={{
                                backgroundColor: 'var(--bg-card)',
                                borderColor: 'var(--border-card)',
                              }}
                            >
                              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                                Add to Playlist
                              </div>
                              {customPlaylists.map((pl) => (
                                <button
                                  key={pl.id}
                                  type="button"
                                  onClick={() => {
                                    onAddTrackToPlaylist(pl.id, track.id);
                                    setPlaylistMenuTrackId(null);
                                  }}
                                  className="w-full rounded-lg px-2 py-1.5 text-left text-xs font-medium hover:bg-black/5 dark:hover:bg-white/5 truncate cursor-pointer"
                                >
                                  {pl.name}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
