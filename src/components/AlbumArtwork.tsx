import React from 'react';
import type { Album, AlbumCoverMotif } from '@/music/types';

export const NavidromeLogo: React.FC<{ readonly className?: string }> = ({
  className = 'h-8 w-8',
}) => (
  <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    <circle cx="32" cy="32" r="30" fill="#0085ff" />
    <circle cx="32" cy="32" r="24" stroke="#ffffff" strokeOpacity="0.32" strokeWidth="2" />
    <circle
      cx="32"
      cy="32"
      r="18"
      stroke="#ffffff"
      strokeOpacity="0.6"
      strokeWidth="2"
      strokeDasharray="28 10"
    />
    <circle cx="32" cy="32" r="12" fill="#0d1320" stroke="#ffffff" strokeWidth="2.2" />
    <circle cx="32" cy="32" r="4.5" fill="#0085ff" stroke="#ffffff" strokeWidth="2" />
    <circle cx="13" cy="32" r="2.2" fill="#ffffff" />
    <circle cx="51" cy="32" r="2.2" fill="#ffffff" />
  </svg>
);

interface AlbumArtworkProps {
  readonly album?: Album;
  readonly title?: string;
  readonly motif?: AlbumCoverMotif;
  readonly accentFrom?: string;
  readonly accentTo?: string;
  readonly accentRing?: string;
  readonly playing?: boolean;
  readonly size?: 'sm' | 'md' | 'lg';
  readonly className?: string;
}

export const AlbumArtwork: React.FC<AlbumArtworkProps> = ({
  album,
  title,
  motif = album?.coverMotif ?? 'vinyl-waves',
  accentFrom = album?.accentFrom ?? '#0c2340',
  accentTo = album?.accentTo ?? '#0085ff',
  accentRing = album?.accentRing ?? '#38bdf8',
  playing = false,
  size = 'md',
  className = '',
}) => {
  const uid = React.useId().replace(/:/g, '');
  const label = title ?? album?.title ?? 'Studio Album';

  const dimClass =
    size === 'sm' ? 'h-11 w-11 rounded-lg' : size === 'lg' ? 'h-44 w-44 rounded-2xl' : 'w-full aspect-square rounded-xl';

  return (
    <div
      className={`relative overflow-hidden select-none ${dimClass} ${className}`}
      style={{
        background: `linear-gradient(135deg, ${accentFrom} 0%, ${accentTo} 100%)`,
      }}
      aria-label={`${label} album cover`}
    >
      <svg
        viewBox="0 0 240 240"
        className="h-full w-full block"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={`bg-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={accentFrom} />
            <stop offset="100%" stopColor={accentTo} />
          </linearGradient>
          <radialGradient id={`glow-${uid}`} cx="72%" cy="24%" r="65%">
            <stop offset="0%" stopColor={accentRing} stopOpacity="0.45" />
            <stop offset="100%" stopColor={accentFrom} stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="240" height="240" fill={`url(#bg-${uid})`} />
        <rect width="240" height="240" fill={`url(#glow-${uid})`} />

        {/* Motif-specific visual texture */}
        {motif === 'neon-grid' && (
          <g stroke={accentRing} strokeOpacity="0.22" strokeWidth="1.2">
            {[30, 60, 90, 120, 150, 180, 210].map((v) => (
              <React.Fragment key={v}>
                <line x1={v} y1="0" x2={v} y2="240" />
                <line x1="0" y1={v} x2="240" y2={v} />
              </React.Fragment>
            ))}
          </g>
        )}

        {motif === 'nordic-mist' && (
          <g fill="none" stroke={accentRing} strokeOpacity="0.28" strokeWidth="2">
            <path d="M-10 175 Q 60 140 120 165 T 250 155" />
            <path d="M-10 198 Q 70 165 135 190 T 250 182" />
            <path d="M-10 220 Q 80 192 145 215 T 250 208" />
          </g>
        )}

        {motif === 'amber-tape' && (
          <g fill="none" stroke={accentRing} strokeOpacity="0.25" strokeWidth="2.5">
            <rect x="26" y="26" width="188" height="188" rx="18" />
            <line x1="26" y1="184" x2="214" y2="184" />
            <circle cx="72" cy="200" r="5" fill={accentRing} fillOpacity="0.5" />
            <circle cx="168" cy="200" r="5" fill={accentRing} fillOpacity="0.5" />
          </g>
        )}

        {motif === 'vinyl-waves' && (
          <g fill="none" stroke={accentRing} strokeOpacity="0.24" strokeWidth="1.8">
            <path d="M0 190 C 50 150, 110 220, 165 170 S 220 140, 240 165" />
            <path d="M0 212 C 65 175, 115 235, 180 192 S 220 172, 240 195" />
          </g>
        )}

        {/* Central hi-fi vinyl disc */}
        <g
          className={playing ? 'nd-vinyl-spin' : ''}
          style={{ transformOrigin: '120px 120px' }}
        >
          <circle cx="120" cy="120" r="76" fill="#0a0e17" fillOpacity="0.88" />
          <circle cx="120" cy="120" r="68" fill="none" stroke="#ffffff" strokeOpacity="0.12" strokeWidth="1.5" />
          <circle cx="120" cy="120" r="58" fill="none" stroke="#ffffff" strokeOpacity="0.1" strokeWidth="1.2" />
          <circle cx="120" cy="120" r="48" fill="none" stroke="#ffffff" strokeOpacity="0.13" strokeWidth="1.5" strokeDasharray="36 16" />
          <circle cx="120" cy="120" r="38" fill="none" stroke={accentRing} strokeOpacity="0.35" strokeWidth="1.4" />
          {/* Vinyl specular highlight */}
          <path
            d="M 76 62 A 72 72 0 0 1 178 76 L 146 102 A 30 30 0 0 0 104 96 Z"
            fill="#ffffff"
            fillOpacity="0.08"
          />
          {/* Center record label */}
          <circle cx="120" cy="120" r="28" fill={accentTo} stroke={accentRing} strokeWidth="2.4" />
          <circle cx="120" cy="120" r="19" fill={accentFrom} fillOpacity="0.65" />
          <circle cx="120" cy="120" r="7" fill="#0b0f17" stroke="#ffffff" strokeOpacity="0.8" strokeWidth="2" />
          {/* Position marker dot so spin is visually crisp */}
          <circle cx="120" cy="100" r="2.4" fill="#ffffff" fillOpacity="0.85" />
        </g>
      </svg>
    </div>
  );
};
