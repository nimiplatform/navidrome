import React, { useMemo } from 'react';
import { Activity, Clock, Disc3, Music2, Play, RotateCcw } from 'lucide-react';
import { SpectrumVisualizer } from './SpectrumVisualizer';
import type { NavidromeAudioEngine } from '@/music/audio-engine';
import {
  EQ_BAND_LABELS,
  EQ_BAND_ROLES,
  EQ_PRESETS,
  formatDuration,
  getActiveLyricIndex,
  parseLrc,
} from '@/music/engine';
import type { EqGains, EqPresetId, ScrobbleEntry, Track } from '@/music/types';

interface StudioEqViewProps {
  readonly engine: NavidromeAudioEngine;
  readonly activeTrack: Track | null;
  readonly playing: boolean;
  readonly currentTimeSec: number;
  readonly eqPreset: EqPresetId;
  readonly eqGains: EqGains;
  readonly scrobbles: readonly ScrobbleEntry[];
  readonly onSelectPreset: (preset: Exclude<EqPresetId, 'custom'>) => void;
  readonly onChangeBandGain: (bandIndex: number, gainDb: number) => void;
  readonly onSeek: (timeSec: number) => void;
  readonly onPlayTrack: (trackId: string) => void;
}

export const StudioEqView: React.FC<StudioEqViewProps> = ({
  engine,
  activeTrack,
  playing,
  currentTimeSec,
  eqPreset,
  eqGains,
  scrobbles,
  onSelectPreset,
  onChangeBandGain,
  onSeek,
  onPlayTrack,
}) => {
  const parsedLrc = useMemo(
    () => parseLrc(activeTrack?.lrcLyrics ?? ''),
    [activeTrack?.lrcLyrics],
  );
  const activeLyricIdx = getActiveLyricIndex(parsedLrc.lines, currentTimeSec);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight">
            Studio Equalizer &amp; Acoustic Console
          </h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Real Web Audio 5-Band Parametric BiquadFilter EQ + Live FFT Frequency Spectrum + Synced LRC Lyrics
          </p>
        </div>

        <button
          type="button"
          onClick={() => onSelectPreset('flat')}
          className="nd-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Flat (0 dB)
        </button>
      </div>

      {/* Live Spectrum Visualizer Card */}
      <div className="nd-card rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4" style={{ color: 'var(--nd-accent)' }} />
            <span className="text-xs font-extrabold uppercase tracking-wide">
              Live Frequency Spectrum Analyzer
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-semibold">
            {activeTrack && (
              <>
                <span style={{ color: 'var(--text-secondary)' }}>
                  {activeTrack.title} — {activeTrack.artist}
                </span>
                <span
                  className="rounded px-2 py-0.5 font-bold"
                  style={{ backgroundColor: 'var(--nd-accent-soft)', color: 'var(--nd-accent)' }}
                >
                  {activeTrack.codecBadge}
                </span>
              </>
            )}
          </div>
        </div>

        <div
          className="rounded-xl p-3 border overflow-hidden"
          style={{
            backgroundColor: '#090d14',
            borderColor: 'var(--border-card)',
          }}
        >
          <SpectrumVisualizer engine={engine} playing={playing} className="w-full h-[152px]" />
        </div>
      </div>

      {/* 5-Band Parametric Equalizer */}
      <div className="nd-card rounded-2xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold">5-Band Parametric Equalizer</h2>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Active contour:{' '}
              <span className="font-bold capitalize" style={{ color: 'var(--nd-accent)' }}>
                {eqPreset.replace('-', ' ')}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {EQ_PRESETS.map((preset) => {
              const active = eqPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectPreset(preset.id)}
                  className="rounded-lg px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer"
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--nd-accent)',
                          borderColor: 'var(--nd-accent)',
                          color: '#ffffff',
                        }
                      : {
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-card)',
                          color: 'var(--text-secondary)',
                        }
                  }
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-5 gap-3 sm:gap-5 pt-2">
          {EQ_BAND_LABELS.map((label, idx) => {
            const gain = eqGains[idx] ?? 0;
            const formattedGain = `${gain > 0 ? '+' : ''}${gain.toFixed(1)} dB`;
            return (
              <div
                key={label}
                className="flex flex-col items-center gap-2.5 rounded-xl border p-3"
                style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-card)' }}
              >
                <span
                  className="rounded px-2 py-0.5 text-[11px] font-bold tabular-nums"
                  style={{
                    backgroundColor:
                      Math.abs(gain) > 0.1 ? 'var(--nd-accent-soft)' : 'var(--bg-card)',
                    color: Math.abs(gain) > 0.1 ? 'var(--nd-accent)' : 'var(--text-muted)',
                  }}
                >
                  {formattedGain}
                </span>

                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={0.5}
                  value={gain}
                  onChange={(e) => onChangeBandGain(idx, Number(e.target.value))}
                  className="nd-eq-slider"
                  aria-label={`${label} equalizer gain`}
                />

                <div className="text-center">
                  <div className="text-xs font-extrabold tabular-nums">{label}</div>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {EQ_BAND_ROLES[idx]}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Synced LRC Lyrics + Scrobble Play History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="nd-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Music2 className="h-4 w-4" style={{ color: 'var(--nd-accent)' }} />
              <h2 className="text-sm font-extrabold">Synchronized Lyrics (LRC)</h2>
            </div>
            {activeTrack && (
              <span className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                {activeTrack.title}
              </span>
            )}
          </div>

          <div
            className="max-h-72 overflow-y-auto rounded-xl border p-3 space-y-1.5"
            style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-card)' }}
          >
            {parsedLrc.lines.length === 0 ? (
              <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                No timestamped LRC lyrics available for this track.
              </p>
            ) : (
              parsedLrc.lines.map((line, i) => {
                const isActive = i === activeLyricIdx;
                return (
                  <button
                    key={`${line.timeSec}-${i}`}
                    type="button"
                    onClick={() => onSeek(line.timeSec)}
                    className="w-full flex items-baseline gap-3 rounded-lg px-2.5 py-1.5 text-left transition-colors cursor-pointer"
                    style={
                      isActive
                        ? {
                            backgroundColor: 'var(--nd-accent-soft)',
                            color: 'var(--nd-accent)',
                            fontWeight: 700,
                          }
                        : { color: 'var(--text-secondary)' }
                    }
                  >
                    <span className="text-[10px] font-mono tabular-nums shrink-0 opacity-75">
                      {formatDuration(line.timeSec)}
                    </span>
                    <span className="text-xs leading-relaxed">{line.text}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="nd-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4" style={{ color: 'var(--nd-indigo)' }} />
              <h2 className="text-sm font-extrabold">Play History (Scrobbles)</h2>
            </div>
            <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {scrobbles.length} logged plays
            </span>
          </div>

          <div
            className="max-h-72 overflow-y-auto divide-y rounded-xl border"
            style={{ borderColor: 'var(--border-card)' }}
          >
            {scrobbles.length === 0 ? (
              <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                Press Play on any track to record local scrobble history.
              </p>
            ) : (
              scrobbles.slice(0, 20).map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                  style={{ borderColor: 'var(--border-card)' }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Disc3 className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--nd-accent)' }} />
                    <div className="min-w-0">
                      <div className="font-bold truncate">{entry.title}</div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                        {entry.artist} · {entry.album}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      {new Date(entry.playedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <button
                      type="button"
                      onClick={() => onPlayTrack(entry.trackId)}
                      className="rounded-md p-1 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                      aria-label={`Replay ${entry.title}`}
                    >
                      <Play className="h-3.5 w-3.5 fill-current" style={{ color: 'var(--nd-accent)' }} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
