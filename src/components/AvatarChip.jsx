import { useEffect, useState } from 'react';
import { cacheRemoteMedia, acquireCachedMediaUrl } from '../utils/imageCache.js';
import { sanitizeImageUrl } from '../utils/sanitizeUrl.js';

export default function AvatarChip({ src, name = 'A', size = 'h-7 w-7', textSize = 'text-[11px]', isPartner = false }) {
  const safeSrc = sanitizeImageUrl(src);
  const [resolvedSrc, setResolvedSrc] = useState(safeSrc);
  const [failedSources, setFailedSources] = useState([]);
  const initial = Array.from((name || 'A').trim().split(/\s+/), (word) => Array.from(word)[0] || '')
    .slice(0, 2).join('').toUpperCase() || 'A';
  const imageSrc = [resolvedSrc, safeSrc].find((url) => url && !failedSources.includes(url));

  useEffect(() => {
    let alive = true;
    let lease;
    setFailedSources([]);
    if (!safeSrc) {
      setResolvedSrc(null);
      return undefined;
    }
    setResolvedSrc(safeSrc);
    acquireCachedMediaUrl(safeSrc).then((cached) => {
      if (!alive) {
        cached?.release();
        return;
      }
      lease = cached;
      if (cached) {
        setResolvedSrc(cached.url);
      } else if (/^https?:\/\//i.test(safeSrc)) {
        cacheRemoteMedia(safeSrc).catch(() => {});
      }
    });
    return () => {
      alive = false;
      lease?.release();
    };
  }, [safeSrc]);

  if (imageSrc) {
    return (
      <img
        src={imageSrc}
        onError={() => setFailedSources((previous) => [...previous, imageSrc])}
        alt={name}
        className={`${size} shrink-0 rounded-full object-cover border border-[var(--border-subtle)]`}
      />
    );
  }

  return (
    <span
      role="img"
      aria-label={name}
      className={`${size} ${textSize} avatar-chip-fallback inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white shadow-sm`}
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
