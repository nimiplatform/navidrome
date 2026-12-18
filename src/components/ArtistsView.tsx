import React, { useMemo } from 'react';
import { Disc3, Heart, ListPlus, Mic2, Play } from 'lucide-react';
import { buildArtistSummaries } from '@/music/engine';
import type { Album, Track } from '@/music/types';

interface ArtistsViewProps {
  readonly tracks: readonly Track[];
  readonly albums: readonly Album[];
  readonly searchQuery: string;
  readonly onPlayTrack: (trackId: string, queueIds?: readonly string[]) => void;
  readonly onQueueTracks: (trackIds: readonly string[]) => void;
}

export const ArtistsView: React.FC<ArtistsViewProps> = ({
  tracks,
  albums,
  searchQuery,
  onPlayTrack,
  onQueueTracks,
}) => {
  const artists = useMemo(() => {
    const all = buildArtistSummaries(tracks, albums);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return all;
    return all.filter((artist) =>
      `${artist.name} ${artist.primaryGenre} ${artist.topCodecBadge}`.toLowerCase().includes(q),
    );
  }, [tracks, albums, searchQuery]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-extrabold tracking-tight">Artists</h1>
        <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
          {artists.length} studio artists ranked by local play count
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {artists.map((artist) => {
          const artistTracks = tracks.filter((t) => t.artist === artist.name);
          return (
            <div key={artist.name} className="nd-card rounded-2xl p-4 space-y-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white font-extrabold text-sm shadow-md"
                    style={{
                      background: `linear-gradient(135deg, ${artist.accentFrom} 0%, ${artist.accentTo} 100%)`,
                    }}
                  >
                    <Mic2 className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-extrabold">{artist.name}</h2>
                    <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                      {artist.primaryGenre} · {artist.albumCount}{' '}
                      {artist.albumCount === 1 ? 'album' : 'albums'} · {artist.trackCount} tracks
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (artist.trackIds.length > 0) {
                        onPlayTrack(artist.trackIds[0], artist.trackIds);
                      }
                    }}
                    className="nd-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Play
                  </button>
                  <button
                    type="button"
                    onClick={() => onQueueTracks(artist.trackIds)}
                    className="nd-btn-secondary rounded-lg p-1.5 cursor-pointer"
                    aria-label={`Queue all tracks by ${artist.name}`}
                  >
                    <ListPlus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span
                  className="rounded-md px-2 py-0.5 font-bold"
                  style={{ backgroundColor: 'var(--nd-accent-soft)', color: 'var(--nd-accent)' }}
                >
                  {artist.topCodecBadge}
                </span>
                <span
                  className="rounded-md px-2 py-0.5 font-semibold tabular-nums"
                  style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                >
                  <Disc3 className="inline h-3 w-3 mr-1" />
                  {artist.totalPlays} plays
                </span>
                {artist.favoriteCount > 0 && (
                  <span
                    className="rounded-md px-2 py-0.5 font-semibold tabular-nums"
                    style={{ backgroundColor: 'var(--nd-rose-soft)', color: 'var(--nd-rose)' }}
                  >
                    <Heart className="inline h-3 w-3 mr-1 fill-current" />
                    {artist.favoriteCount} favorites
                  </span>
                )}
              </div>

              <div className="space-y-1">
                {artistTracks.slice(0, 3).map((track) => (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => onPlayTrack(track.id, artist.trackIds)}
                    className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                  >
                    <span className="truncate font-medium">{track.title}</span>
                    <span className="text-[11px] tabular-nums shrink-0" style={{ color: 'var(--text-muted)' }}>
                      {track.bpm} BPM · {track.playCount} plays
                    </span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
