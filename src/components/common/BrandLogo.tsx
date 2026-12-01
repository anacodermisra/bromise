import React from 'react';

interface BrandLogoProps {
  size?: number;
  className?: string;
}

/**
 * Geometric BROMISE monogram: architectural squircle framing a precision "B"
 * whose lower stroke resolves into an upward commitment check.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 36, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="BROMISE logo"
    >
      <defs>
        <linearGradient id="bromise-bg" x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#171b26" />
          <stop offset="100%" stopColor="#0b0d14" />
        </linearGradient>
      </defs>
      {/* Architectural squircle base */}
      <rect x="1.5" y="1.5" width="37" height="37" rx="10" fill="url(#bromise-bg)" />
      <rect
        x="1.5"
        y="1.5"
        width="37"
        height="37"
        rx="10"
        stroke="rgba(255,255,255,0.12)"
        strokeWidth="1.2"
      />
      {/* Top inner hairline highlight */}
      <path
        d="M11 2.2H29"
        stroke="rgba(255,255,255,0.16)"
        strokeWidth="1"
        strokeLinecap="round"
      />
      {/* Geometric B spine + upper execution loop */}
      <path
        d="M12.5 10.5V29.5M12.5 10.5H21.2C24.2 10.5 26.2 12.1 26.2 14.6C26.2 17.1 24.2 18.8 21.2 18.8H12.5"
        stroke="#F8FAFC"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Lower commitment check-stroke in theme accent */}
      <path
        d="M15.8 23.6L19.8 27.6L28.5 17.8"
        stroke="rgb(var(--accent-primary))"
        strokeWidth="2.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};
