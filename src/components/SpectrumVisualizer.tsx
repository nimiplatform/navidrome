import React, { useEffect, useRef } from 'react';
import type { NavidromeAudioEngine } from '@/music/audio-engine';

interface SpectrumVisualizerProps {
  readonly engine: NavidromeAudioEngine;
  readonly playing: boolean;
  readonly compact?: boolean;
  readonly className?: string;
}

export const SpectrumVisualizer: React.FC<SpectrumVisualizerProps> = ({
  engine,
  playing,
  compact = false,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const peaksRef = useRef<Float32Array>(new Float32Array(48));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) return;

    const barCount = compact ? 18 : 44;
    const freqBuffer = new Uint8Array(new ArrayBuffer(64));
    let rafId = 0;
    let mounted = true;

    const renderFrame = () => {
      if (!mounted || !ctx) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      engine.getFrequencyData(freqBuffer);

      const gap = compact ? 2 : 4;
      const barWidth = Math.max(2, (w - gap * (barCount - 1)) / barCount);

      if (!compact) {
        // Subtle horizontal studio dB grid lines
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
        ctx.lineWidth = 1;
        for (const frac of [0.25, 0.5, 0.75]) {
          const y = Math.round(h * frac) + 0.5;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }
      }

      const grad = ctx.createLinearGradient(0, h, 0, 0);
      grad.addColorStop(0, '#0085ff');
      grad.addColorStop(0.55, '#5f5fc4');
      grad.addColorStop(1, '#38bdf8');

      for (let i = 0; i < barCount; i += 1) {
        const binIndex = Math.min(
          freqBuffer.length - 1,
          Math.floor((i / barCount) * (freqBuffer.length * 0.85)),
        );
        const val = freqBuffer[binIndex] ?? 0;
        const norm = playing ? Math.max(0.06, val / 255) : 0.05;
        const barHeight = Math.max(compact ? 3 : 5, Math.round(norm * (h - (compact ? 2 : 12))));
        const x = i * (barWidth + gap);
        const y = h - barHeight;

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, compact ? 1.5 : 3);
        ctx.fill();

        if (!compact) {
          const prevPeak = peaksRef.current[i] ?? 0;
          const nextPeak = barHeight >= prevPeak ? barHeight : Math.max(0, prevPeak - 0.85);
          peaksRef.current[i] = nextPeak;
          const peakY = Math.max(2, h - nextPeak - 4);
          ctx.fillStyle = '#7dd3fc';
          ctx.fillRect(x, peakY, barWidth, 2.5);
        }
      }

      if (playing) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();

    return () => {
      mounted = false;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [engine, playing, compact]);

  return (
    <canvas
      ref={canvasRef}
      width={compact ? 112 : 680}
      height={compact ? 30 : 152}
      className={`block ${className}`}
      aria-label="Live audio frequency spectrum visualizer"
    />
  );
};
