import React from 'react';
import {
  Heart,
  ListMusic,
  Mic2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AlbumArtwork } from './AlbumArtwork';
import { SpectrumVisualizer } from './SpectrumVisualizer';
import type { NavidromeAudioEngine } from '@/music/audio-engine';
import { formatDuration } from '@/music/engine';
import type { Album, RepeatMode, Track } from '@/music/types';

interface PlayerBarProps {
  readonly engine: NavidromeAudioEngine;
  readonly activeTrack: Track | null;
  readonly activeAlbum: Album | undefined;
  readonly playing: boolean;
  readonly currentTimeSec: number;
  readonly durationSec: number;
  readonly volume: number;
  readonly shuffle: boolean;
  readonly repeat: RepeatMode;
  readonly sidePanelTab: 'queue' | 'lyrics' | 'history' | null;
  readonly onTogglePlay: () => void;
  readonly onPrevious: () => void;
  readonly onNext: () => void;
  readonly onSeek: (timeSec: number) => void;
  readonly onVolumeChange: (volume: number) => void;
  readonly onToggleFavorite: (trackId: string) => void;
  readonly onToggleShuffle: () => void;
  readonly onCycleRepeat: () => void;
  readonly onToggleSidePanel: (tab: 'queue' | 'lyrics') => void;
  readonly onOpenEqView: () => void;
}

export const PlayerBar: React.FC<PlayerBarProps> = ({
  engine,
  activeTrack,
  activeAlbum,
  playing,
  currentTimeSec,
  durationSec,
  volume,
  shuffle,
  repeat,
  sidePanelTab,
  onTogglePlay,
  onPrevious,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleFavorite,
  onToggleShuffle,
  onCycleRepeat,
  onToggleSidePanel,
  onOpenEqView,
}) => {
  const safeDuration = Math.max(1, durationSec || activeTrack?.durationSec || 1);

  return (
    <footer
      className="sticky bottom-0 z-30 border-t backdrop-blur-md px-4 py-2.5"
      style={{
        backgroundColor: 'var(--bg-player)',
        borderColor: 'var(--border-card)',
      }}
    >
      <div className="mx-auto max-w-[1440px] flex flex-col md:flex-row items-center gap-3 md:gap-4">
        {/* Left: Active track vinyl art + metadata */}
        <div className="flex items-center gap-3 min-w-0 w-full md:w-[300px] shrink-0">
          <AlbumArtwork album={activeAlbum} playing={playing} size="sm" className="shrink-0 shadow" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="truncate text-xs font-extrabold">
                {activeTrack?.title ?? 'No track loaded'}
              </span>
              {activeTrack && (
                <span
                  className="hidden sm:inline shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold"
                  style={{ backgroundColor: 'var(--nd-accent-soft)', color: 'var(--nd-accent)' }}
                >
                  {activeTrack.format}
                </span>
              )}
            </div>
            <div className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {activeTrack ? `${activeTrack.artist} · ${activeTrack.codecBadge}` : 'Select a track to play'}
            </div>
          </div>
          {activeTrack && (
            <button
              type="button"
              onClick={() => onToggleFavorite(activeTrack.id)}
              className="rounded-lg p-1.5 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer shrink-0"
              aria-label={`Favorite ${activeTrack.title}`}
            >
              <Heart
                className="h-4 w-4"
                style={{
                  color: activeTrack.favorite ? 'var(--nd-rose)' : 'var(--text-muted)',
                  fill: activeTrack.favorite ? 'var(--nd-rose)' : 'none',
                }}
              />
            </button>
          )}
        </div>

        {/* Center: Transport + Interactive Seek bar */}
        <div className="flex-1 w-full flex flex-col items-center gap-1.5 max-w-xl">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onToggleShuffle}
              className="rounded-lg p-1.5 transition-colors cursor-pointer"
              style={{ color: shuffle ? 'var(--nd-accent)' : 'var(--text-muted)' }}
              aria-label="Toggle shuffle"
              title="Shuffle"
            >
              <Shuffle className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={onPrevious}
              className="rounded-lg p-1.5 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
              style={{ color: 'var(--text-primary)' }}
              aria-label="Previous track"
            >
              <SkipBack className="h-4 w-4 fill-current" />
            </button>

            <button
              type="button"
              data-testid="navi-play-btn"
              onClick={onTogglePlay}
              disabled={!activeTrack}
              className="nd-btn-primary flex h-9 w-9 items-center justify-center rounded-full shadow cursor-pointer"
              aria-label={playing ? 'Pause playback' : 'Play track'}
            >
              {playing ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="h-4 w-4 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              className="rounded-lg p-1.5 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
              style={{ color: 'var(--text-primary)' }}
              aria-label="Next track"
            >
              <SkipForward className="h-4 w-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={onCycleRepeat}
              className="rounded-lg p-1.5 transition-colors cursor-pointer"
              style={{ color: repeat !== 'off' ? 'var(--nd-accent)' : 'var(--text-muted)' }}
              aria-label={`Repeat mode: ${repeat}`}
              title={`Repeat: ${repeat}`}
            >
              {repeat === 'one' ? (
                <Repeat1 className="h-3.5 w-3.5" />
              ) : (
                <Repeat className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          <div className="w-full flex items-center gap-2.5 text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            <span className="w-9 text-right">{formatDuration(currentTimeSec)}</span>
            <input
              type="range"
              min={0}
              max={safeDuration}
              step={0.5}
              value={Math.min(currentTimeSec, safeDuration)}
              onChange={(e) => onSeek(Number(e.target.value))}
              className="nd-range flex-1 h-1.5"
              aria-label="Seek track position"
            />
            <span className="w-9">{formatDuration(safeDuration)}</span>
          </div>
        </div>

        {/* Right: Mini live spectrum + Lyrics/Queue/EQ + Volume */}
        <div className="hidden lg:flex items-center justify-end gap-2.5 w-[310px] shrink-0">
          <button
            type="button"
            onClick={onOpenEqView}
            className="rounded-lg border px-1.5 py-1 cursor-pointer hover:border-sky-500 transition-colors"
            style={{ backgroundColor: '#090d14', borderColor: 'var(--border-card)' }}
            title="Open Studio EQ & Live Spectrum"
            aria-label="Open Studio EQ and Live Spectrum"
          >
            <SpectrumVisualizer engine={engine} playing={playing} compact className="w-[82px] h-[24px]" />
          </button>

          <button
            type="button"
            onClick={onOpenEqView}
            className="rounded-lg p-1.5 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
            title="5-Band Equalizer"
            aria-label="Open 5-Band Equalizer"
          >
            <Sliders className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => onToggleSidePanel('lyrics')}
            className="rounded-lg p-1.5 transition-colors cursor-pointer"
            style={{
              backgroundColor: sidePanelTab === 'lyrics' ? 'var(--nd-accent-soft)' : undefined,
              color: sidePanelTab === 'lyrics' ? 'var(--nd-accent)' : 'var(--text-muted)',
            }}
            title="Synchronized Lyrics (LRC)"
            aria-label="Toggle synchronized lyrics panel"
          >
            <Mic2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => onToggleSidePanel('queue')}
            className="rounded-lg p-1.5 transition-colors cursor-pointer"
            style={{
              backgroundColor: sidePanelTab === 'queue' ? 'var(--nd-accent-soft)' : undefined,
              color: sidePanelTab === 'queue' ? 'var(--nd-accent)' : 'var(--text-muted)',
            }}
            title="Play Queue"
            aria-label="Toggle play queue panel"
          >
            <ListMusic className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-1.5 w-24">
            <button
              type="button"
              onClick={() => onVolumeChange(volume > 0 ? 0 : 0.78)}
              className="p-1 cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
              aria-label={volume === 0 ? 'Unmute volume' : 'Mute volume'}
            >
              {volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              className="nd-range w-full h-1.5"
              aria-label="Master volume"
            />
          </div>
        </div>
      </div>
    </footer>
  );
};
