import React from 'react';

/**
 * Isometric glowing 3D cube emblem + LogiTrack wordmark used in the
 * public landing navbar and footer.
 */
export default function LogiTrackLogo({ size = 'md', className = '' }) {
  const iconDim = size === 'lg' ? 'h-10 w-10' : 'h-9 w-9';
  const textSize = size === 'lg' ? 'text-2xl' : 'text-xl';

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <span
        className={`relative inline-flex ${iconDim} items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400/20 via-blue-600/25 to-slate-900 border border-cyan-400/40 shadow-[0_0_24px_rgba(56,189,248,0.35)]`}
      >
        <svg viewBox="0 0 36 36" className="h-6 w-6" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="ltCubeTop" x1="6" y1="6" x2="30" y2="18" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#67E8F9" />
              <stop offset="100%" stopColor="#3B82F6" />
            </linearGradient>
            <linearGradient id="ltCubeLeft" x1="6" y1="12" x2="18" y2="31" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#2563EB" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
            <linearGradient id="ltCubeRight" x1="18" y1="12" x2="30" y2="31" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#1D4ED8" />
            </linearGradient>
          </defs>
          {/* Isometric 3D Cargo Cube */}
          <path d="M18 4L30 11L18 18L6 11L18 4Z" fill="url(#ltCubeTop)" />
          <path d="M6 11L18 18V32L6 25V11Z" fill="url(#ltCubeLeft)" />
          <path d="M30 11L18 18V32L30 25V11Z" fill="url(#ltCubeRight)" fillOpacity="0.92" />
          {/* Glowing Route Node Lines */}
          <path
            d="M18 4V18M6 11L18 18L30 11"
            stroke="#BAE6FD"
            strokeWidth="1.35"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="18" cy="18" r="2.2" fill="#E0F2FE" />
        </svg>
      </span>

      <span className={`${textSize} font-extrabold tracking-tight text-white`}>
        Logi
        <span className="bg-gradient-to-r from-cyan-300 via-sky-400 to-blue-500 bg-clip-text text-transparent">
          Track
        </span>
      </span>
    </span>
  );
}
