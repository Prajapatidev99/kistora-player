import React from 'react';

interface KistoraLogoProps {
  size?: number;
  className?: string;
}

/**
 * Kistora custom geometric prism-K logo mark.
 * Pure obsidian squircle + crisp aperture blade + folded luminous prism facets.
 */
export const KistoraLogo: React.FC<KistoraLogoProps> = ({ size = 34, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-label="Kistora Logo"
  >
    <defs>
      <linearGradient id="kis_bg2" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#181b22" />
        <stop offset="50%" stopColor="#08090c" />
        <stop offset="100%" stopColor="#000000" />
      </linearGradient>
      <linearGradient id="kis_stem2" x1="16" y1="12" x2="25" y2="52" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="100%" stopColor="#d4d8e0" />
      </linearGradient>
      <linearGradient id="kis_top2" x1="27" y1="32" x2="48" y2="12" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#bae6fd" />
        <stop offset="55%" stopColor="#ffffff" />
        <stop offset="100%" stopColor="#e0f2fe" />
      </linearGradient>
      <linearGradient id="kis_bot2" x1="27" y1="32" x2="48" y2="52" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#38bdf8" />
        <stop offset="55%" stopColor="#6366f1" />
        <stop offset="100%" stopColor="#a78bfa" />
      </linearGradient>
    </defs>
    {/* Solid pure-black obsidian squircle with clean hairline rim */}
    <rect x="2" y="2" width="60" height="60" rx="15" fill="url(#kis_bg2)" />
    <rect x="2.75" y="2.75" width="58.5" height="58.5" rx="14.25" stroke="#ffffff" strokeOpacity="0.14" strokeWidth="1.5" />
    {/* Vertical aperture blade */}
    <rect x="16.5" y="13.5" width="8.5" height="37" rx="3.2" fill="url(#kis_stem2)" />
    {/* Upper geometric wing */}
    <path d="M27.8 30.8L41.8 14.9C42.5 14.0 43.6 13.5 44.7 13.5H46.5C47.7 13.5 48.3 14.9 47.5 15.8L34.3 31.2L27.8 30.8Z" fill="url(#kis_top2)" />
    {/* Lower folded prism wing */}
    <path d="M27.8 32.1L34.3 31.2L47.5 48.2C48.3 49.2 47.6 50.5 46.4 50.5H44.3C43.2 50.5 42.1 50.0 41.5 49.1L27.8 32.1Z" fill="url(#kis_bot2)" />
  </svg>
);
