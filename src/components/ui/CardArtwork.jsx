import React from 'react';
import { sanitizeImageUrl } from '../../utils/sanitizeUrl.js';

/**
 * Renders subtle non-personal card background art (/us-cards/*.webp)
 * beneath an adaptive editorial scrim so foreground typography stays legible
 * across Light, Dark, and Romance themes.
 */
export function CardArtwork({ src, opacity = 0.22 }) {
  const safeSrc = sanitizeImageUrl(src);
  if (!safeSrc) return null;

  return (
    <>
      <img
        src={safeSrc}
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        className="pointer-events-none absolute inset-0 z-0 h-full w-full object-cover saturate-[1.06]"
        style={{ opacity }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[1]"
        style={{
          background:
            'linear-gradient(160deg, var(--surface-card-strong) 12%, transparent 62%, var(--surface-card) 100%)'
        }}
      />
    </>
  );
}

export default CardArtwork;
