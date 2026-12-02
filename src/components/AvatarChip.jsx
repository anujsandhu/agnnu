import { useEffect, useState } from 'react';
import { cacheRemoteMedia, getCachedMediaUrl } from '../utils/imageCache.js';
import { sanitizeImageUrl } from '../utils/sanitizeUrl.js';

export default function AvatarChip({ src, name = 'A', size = 'h-7 w-7', textSize = 'text-[11px]', isPartner = false }) {
  const safeSrc = sanitizeImageUrl(src);
  const [resolvedSrc, setResolvedSrc] = useState(safeSrc);
  const initial = (name || 'A').trim()[0]?.toUpperCase() || 'A';

  useEffect(() => {
    let alive = true;
    if (!safeSrc) {
      setResolvedSrc(null);
      return undefined;
    }
    setResolvedSrc(safeSrc);
    getCachedMediaUrl(safeSrc).then((cached) => {
      if (!alive) return;
      if (cached) {
        setResolvedSrc(cached);
      } else if (/^https?:\/\//i.test(safeSrc)) {
        cacheRemoteMedia(safeSrc).catch(() => {});
      }
    });
    return () => {
      alive = false;
    };
  }, [safeSrc]);

  if (resolvedSrc) {
    return (
      <img
        src={resolvedSrc}
        alt={name}
        className={`${size} shrink-0 rounded-full object-cover border border-[var(--border-subtle)]`}
      />
    );
  }

  return (
    <span
      className={`${size} ${textSize} inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white shadow-sm`}
      style={{
        background: isPartner
          ? 'linear-gradient(135deg, #9d2749, #3b0b1b)'
          : 'linear-gradient(135deg, #2d3247, #161822)'
      }}
    >
      {initial}
    </span>
  );
}
