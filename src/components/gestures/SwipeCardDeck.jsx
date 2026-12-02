import { useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useTransform
} from 'framer-motion';
import { ArrowCounterClockwise, CaretLeft, CaretRight, Heart, X } from '@phosphor-icons/react';
import { GESTURE_THRESHOLDS, SPRING_CONFIGS } from '../../config/designTokens.js';
import { hapticLight, hapticMedium, hapticSuccess } from '../../utils/haptics.js';
import { sanitizeImageUrl } from '../../utils/sanitizeUrl.js';

function DeckCard({
  item,
  stackOffset,
  isTop,
  onSwipeSave,
  onSwipeDismiss,
  onOpenDetail
}) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-220, 0, 220], [-14, 0, 14]);
  const saveOpacity = useTransform(x, [24, 110], [0, 1]);
  const skipOpacity = useTransform(x, [-110, -24], [1, 0]);
  const thresholdCrossedRef = useRef(false);

  const safeSrc = sanitizeImageUrl(item?.src);
  if (!safeSrc) return null;

  const yOffset = stackOffset * 8;
  const scale = 1 - stackOffset * 0.045;

  return (
    <motion.div
      style={{
        x: isTop ? x : 0,
        rotate: isTop ? rotate : stackOffset % 2 === 0 ? -1.5 * stackOffset : 1.5 * stackOffset,
        zIndex: 20 - stackOffset,
        touchAction: isTop ? 'none' : 'auto'
      }}
      initial={{ scale: scale * 0.94, y: yOffset + 12, opacity: 0 }}
      animate={{ scale, y: yOffset, opacity: 1 - stackOffset * 0.14 }}
      exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.18 } }}
      transition={SPRING_CONFIGS.cardDrag}
      drag={isTop ? 'x' : false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.82}
      onDragStart={() => {
        thresholdCrossedRef.current = false;
        hapticLight();
      }}
      onDrag={(_, info) => {
        const crossed = Math.abs(info.offset.x) >= GESTURE_THRESHOLDS.swipeDistance;
        if (crossed && !thresholdCrossedRef.current) {
          thresholdCrossedRef.current = true;
          hapticMedium();
        } else if (!crossed && thresholdCrossedRef.current) {
          thresholdCrossedRef.current = false;
        }
      }}
      onDragEnd={(_, info) => {
        if (
          info.offset.x > GESTURE_THRESHOLDS.swipeDistance ||
          info.velocity.x > GESTURE_THRESHOLDS.swipeVelocity
        ) {
          hapticSuccess();
          onSwipeSave?.(item);
        } else if (
          info.offset.x < -GESTURE_THRESHOLDS.swipeDistance ||
          info.velocity.x < -GESTURE_THRESHOLDS.swipeVelocity
        ) {
          hapticLight();
          onSwipeDismiss?.(item);
        }
      }}
      whileDrag={{ scale: 1.02, cursor: 'grabbing' }}
      onClick={() => {
        if (isTop && Math.abs(x.get()) < 8) {
          onOpenDetail?.(item);
        }
      }}
      data-no-tab-swipe
      className="absolute inset-0 overflow-hidden rounded-[26px] border border-[var(--border-strong)] bg-[var(--surface-card)] shadow-[var(--shadow-strong)] select-none cursor-grab"
    >
      <img
        src={safeSrc}
        alt={item.caption || item.label || 'Memory card'}
        draggable={false}
        className="h-full w-full object-cover pointer-events-none"
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-4 text-white">
        <p className="font-editorial m-0 truncate text-[17px] italic">
          {item.caption || item.label || 'Saved Memory'}
        </p>
        <p className="m-0 mt-0.5 text-[11px] text-white/75">
          {item.uploadedBy === 'anuj' ? 'Anuj' : item.uploadedBy === 'anvesha' ? 'Anvesha' : 'Curated'}
        </p>
      </div>

      {isTop && (
        <>
          <motion.span
            style={{ opacity: saveOpacity }}
            className="pointer-events-none absolute top-4 left-4 inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1 text-[11.5px] font-bold text-[var(--accent-ink)] shadow"
          >
            <Heart className="h-3.5 w-3.5" weight="fill" />
            <span>Favorite</span>
          </motion.span>
          <motion.span
            style={{ opacity: skipOpacity }}
            className="pointer-events-none absolute top-4 right-4 inline-flex items-center gap-1 rounded-full bg-black/75 px-3 py-1 text-[11.5px] font-semibold text-white shadow"
          >
            <X className="h-3.5 w-3.5" weight="bold" />
            <span>Next</span>
          </motion.span>
        </>
      )}
    </motion.div>
  );
}

/**
 * Interactive stacked memory card deck supporting drag, tilt, swipe-to-favorite,
 * swipe-to-dismiss, and accessible non-gesture button controls.
 */
export function SwipeCardDeck({ items = [], onFavorite, onOpenPhoto }) {
  const [cursor, setCursor] = useState(0);

  if (!items.length) return null;
  const visible = [];
  for (let i = 0; i < Math.min(3, items.length); i++) {
    visible.push({
      item: items[(cursor + i) % items.length],
      stackOffset: i
    });
  }

  const topItem = visible[0]?.item;
  const advance = () => setCursor((c) => (c + 1) % items.length);

  return (
    <div className="mx-auto w-full max-w-sm">
      <div className="relative aspect-[4/4.4] w-full">
        <AnimatePresence initial={false}>
          {visible
            .slice()
            .reverse()
            .map(({ item, stackOffset }) => (
              <DeckCard
                key={`${item.id}-${(cursor + stackOffset) % items.length}`}
                item={item}
                stackOffset={stackOffset}
                isTop={stackOffset === 0}
                onSwipeSave={(saved) => {
                  onFavorite?.(saved);
                  advance();
                }}
                onSwipeDismiss={advance}
                onOpenDetail={onOpenPhoto}
              />
            ))}
        </AnimatePresence>
      </div>

      {/* Accessible Non-Gesture Controls */}
      <div className="mt-4 flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => {
            hapticLight();
            setCursor((c) => (c - 1 + items.length) % items.length);
          }}
          aria-label="Previous memory card"
          className="app-well inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-primary)] cursor-pointer"
        >
          <CaretLeft className="h-4.5 w-4.5" weight="bold" />
        </button>

        <button
          type="button"
          onClick={() => {
            hapticSuccess();
            if (topItem) onFavorite?.(topItem);
            advance();
          }}
          aria-label="Favorite memory card"
          className="inline-flex h-11 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-[12px] font-semibold text-[var(--accent-ink)] shadow-sm cursor-pointer active:scale-95"
        >
          <Heart className="h-4 w-4" weight={topItem?.liked ? 'fill' : 'regular'} />
          <span>{topItem?.liked ? 'Favorited' : 'Save & Next'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            hapticLight();
            advance();
          }}
          aria-label="Next memory card"
          className="app-well inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-primary)] cursor-pointer"
        >
          <CaretRight className="h-4.5 w-4.5" weight="bold" />
        </button>

        {cursor > 0 && (
          <button
            type="button"
            onClick={() => {
              hapticLight();
              setCursor(0);
            }}
            aria-label="Reset deck to first memory"
            className="app-well inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-muted)] cursor-pointer"
          >
            <ArrowCounterClockwise className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}

export default SwipeCardDeck;
