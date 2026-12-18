import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Disc3,
  Heart,
  ListPlus,
  Play,
  Sparkles,
  Upload,
} from 'lucide-react';
import { AlbumArtwork } from './AlbumArtwork';
import { formatDuration, formatTotalDuration } from '@/music/engine';
import type { Album, Track } from '@/music/types';

interface AlbumsViewProps {
  readonly albums: readonly Album[];
  readonly tracks: readonly Track[];
  readonly currentTrackId: string | null;
  readonly playing: boolean;
  readonly searchQuery: string;
  readonly onPlayTrack: (trackId: string, queueIds?: readonly string[]) => void;
  readonly onQueueTracks: (trackIds: readonly string[]) => void;
  readonly onToggleFavorite: (trackId: string) => void;
  readonly onOpenLinerNotes: (album: Album) => void;
  readonly onTriggerFileImport: () => void;
}

export const AlbumsView: React.FC<AlbumsViewProps> = ({
  albums,
  tracks,
  currentTrackId,
  playing,
  searchQuery,
  onPlayTrack,
  onQueueTracks,
  onToggleFavorite,
  onOpenLinerNotes,
  onTriggerFileImport,
}) => {
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);

  const filteredAlbums = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return albums;
    return albums.filter((album) => {
      const albumTracks = tracks.filter((t) => t.albumId === album.id);
      const hay = `${album.title} ${album.artist} ${album.genre} ${album.codecBadge} ${albumTracks.map((t) => t.title).join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [albums, tracks, searchQuery]);

  const selectedAlbum = selectedAlbumId
    ? albums.find((a) => a.id === selectedAlbumId) ?? null
    : null;

  if (selectedAlbum) {
    const albumTracks = tracks
      .filter((t) => t.albumId === selectedAlbum.id)
      .sort((a, b) => a.trackNumber - b.trackNumber);
    const totalDuration = albumTracks.reduce((sum, t) => sum + t.durationSec, 0);
    const albumPlaying = playing && albumTracks.some((t) => t.id === currentTrackId);

    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={() => setSelectedAlbumId(null)}
          className="nd-btn-secondary inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Albums
        </button>

        <div className="nd-card rounded-2xl p-6 flex flex-col sm:flex-row gap-6 items-start">
          <AlbumArtwork album={selectedAlbum} playing={albumPlaying} size="lg" className="shrink-0 shadow-lg" />
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="rounded-md px-2 py-0.5 text-[11px] font-bold tracking-wide"
                style={{ backgroundColor: 'var(--nd-accent-soft)', color: 'var(--nd-accent)' }}
              >
                {selectedAlbum.codecBadge}
              </span>
              <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                {selectedAlbum.genre} · {selectedAlbum.year} · {albumTracks.length} tracks ·{' '}
                {formatTotalDuration(totalDuration)}
              </span>
            </div>

            <div>
              <h2 className="text-2xl font-extrabold tracking-tight">{selectedAlbum.title}</h2>
              <p className="text-sm font-semibold mt-0.5" style={{ color: 'var(--nd-accent)' }}>
                {selectedAlbum.artist}
              </p>
            </div>

            <p className="text-xs leading-relaxed max-w-2xl" style={{ color: 'var(--text-secondary)' }}>
              {selectedAlbum.linerNotes}
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (albumTracks.length > 0) {
                    onPlayTrack(
                      albumTracks[0].id,
                      albumTracks.map((t) => t.id),
                    );
                  }
                }}
                className="nd-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Play Album
              </button>
              <button
                type="button"
                onClick={() => onQueueTracks(albumTracks.map((t) => t.id))}
                className="nd-btn-secondary inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
              >
                <ListPlus className="h-3.5 w-3.5" />
                Add to Queue
              </button>
              <button
                type="button"
                onClick={() => onOpenLinerNotes(selectedAlbum)}
                className="nd-btn-secondary inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--nd-accent)' }} />
                AI Liner Notes
              </button>
            </div>
          </div>
        </div>

        <div className="nd-card rounded-2xl overflow-hidden">
          <div className="divide-y" style={{ borderColor: 'var(--border-card)' }}>
            {albumTracks.map((track) => {
              const isCurrent = track.id === currentTrackId;
              return (
                <div
                  key={track.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-xs transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.03]"
                  style={{
                    borderColor: 'var(--border-card)',
                    backgroundColor: isCurrent ? 'var(--nd-accent-soft)' : undefined,
                  }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() =>
                        onPlayTrack(
                          track.id,
                          albumTracks.map((t) => t.id),
                        )
                      }
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-bold cursor-pointer"
                      style={{
                        backgroundColor: isCurrent ? 'var(--nd-accent)' : 'var(--bg-subtle)',
                        color: isCurrent ? '#ffffff' : 'var(--text-secondary)',
                      }}
                      aria-label={`Play ${track.title}`}
                    >
                      {isCurrent && playing ? (
                        <Disc3 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Play className="h-3.5 w-3.5 fill-current" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <div
                        className="font-bold truncate"
                        style={{ color: isCurrent ? 'var(--nd-accent)' : 'var(--text-primary)' }}
                      >
                        {track.trackNumber}. {track.title}
                      </div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                        {track.genre} · {track.bpm} BPM · {track.codecBadge}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(track.id)}
                      className="p-1.5 rounded-lg cursor-pointer"
                      aria-label={`Toggle favorite for ${track.title}`}
                    >
                      <Heart
                        className="h-4 w-4"
                        style={{
                          color: track.favorite ? 'var(--nd-rose)' : 'var(--text-muted)',
                          fill: track.favorite ? 'var(--nd-rose)' : 'none',
                        }}
                      />
                    </button>
                    <span className="tabular-nums font-medium" style={{ color: 'var(--text-muted)' }}>
                      {formatDuration(track.durationSec)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight">Studio Albums</h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {filteredAlbums.length} {filteredAlbums.length === 1 ? 'album' : 'albums'} ·{' '}
            {tracks.length} tracks · Drop local FLAC, MP3, WAV, OGG, or M4A files anywhere to play
          </p>
        </div>

        <button
          type="button"
          onClick={onTriggerFileImport}
          className="nd-btn-secondary inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
        >
          <Upload className="h-3.5 w-3.5" style={{ color: 'var(--nd-accent)' }} />
          Drop or Import Audio
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {filteredAlbums.map((album) => {
          const albumTracks = tracks
            .filter((t) => t.albumId === album.id)
            .sort((a, b) => a.trackNumber - b.trackNumber);
          const isAlbumPlaying = playing && albumTracks.some((t) => t.id === currentTrackId);
          const totalSec = albumTracks.reduce((sum, t) => sum + t.durationSec, 0);

          return (
            <div
              key={album.id}
              className="nd-card group rounded-2xl p-3.5 flex flex-col gap-3 transition-transform duration-150 hover:-translate-y-0.5"
            >
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setSelectedAlbumId(album.id)}
                  className="block w-full text-left cursor-pointer"
                  aria-label={`Open album ${album.title}`}
                >
                  <AlbumArtwork album={album} playing={isAlbumPlaying} />
                </button>

                <span
                  className="absolute top-2.5 left-2.5 rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wide backdrop-blur-md"
                  style={{
                    backgroundColor: 'rgba(8, 12, 20, 0.78)',
                    color: '#e2f1ff',
                    border: '1px solid rgba(255,255,255,0.16)',
                  }}
                >
                  {album.codecBadge}
                </span>

                <button
                  type="button"
                  onClick={() => {
                    if (albumTracks.length > 0) {
                      onPlayTrack(
                        albumTracks[0].id,
                        albumTracks.map((t) => t.id),
                      );
                    }
                  }}
                  className="nd-btn-primary absolute bottom-2.5 right-2.5 flex h-10 w-10 items-center justify-center rounded-full shadow-lg opacity-95 group-hover:scale-105 transition-transform cursor-pointer"
                  aria-label={`Play album ${album.title}`}
                >
                  <Play className="h-4.5 w-4.5 fill-current ml-0.5" />
                </button>
              </div>

              <div className="space-y-1 min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedAlbumId(album.id)}
                  className="block w-full text-left truncate text-sm font-extrabold hover:underline cursor-pointer"
                >
                  {album.title}
                </button>
                <div className="truncate text-xs font-semibold" style={{ color: 'var(--nd-accent)' }}>
                  {album.artist}
                </div>
                <div
                  className="flex items-center justify-between text-[11px] pt-0.5"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <span>
                    {album.year} · {album.genre}
                  </span>
                  <span className="tabular-nums">
                    {albumTracks.length}t · {formatTotalDuration(totalSec)}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
