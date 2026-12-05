import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Heart, MagnifyingGlassMinus, MagnifyingGlassPlus } from '@phosphor-icons/react';
import { GESTURE_THRESHOLDS, SPRING_CONFIGS } from '../../config/designTokens.js';
import { getGestureAxis } from '../../utils/gestureDirection.js';
import { M3_LIGHTBOX_MOTION } from '../../utils/androidMotion.js';
import { hapticLight, hapticMedium, hapticSuccess } from '../../utils/haptics.js';

function getPinchDistance(touches) {
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.hypot(dx, dy);
}

/**
 * Full-screen gesture-enabled image canvas supporting:
 * - Multi-touch pinch-to-zoom & pan when zoomed
 * - Double-tap zoom + optional heart callback
 * - Long-press inspection callback
 * - Horizontal swipe (Prev / Next) & vertical swipe-to-dismiss at scale 1
 */
export function PinchZoomViewer({
  src,
  alt,
  itemKey,
  rotationDeg = 0,
  flipH = false,
  cssFilter = 'none',
  compact = false,
  onNext,
  onPrev,
  onDismiss,
  onDoubleTapAction,
  onLongPressAction
}) {
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [heartFlash, setHeartFlash] = useState(false);

  const pinchStartRef = useRef({ dist: 0, scale: 1 });
  const panStartRef = useRef({ x: 0, y: 0, originX: 0, originY: 0, dragging: false });
  const lastTapRef = useRef(0);
  const longPressTimerRef = useRef(null);
  const consumedPress = useRef(false);

  useEffect(() => {
    setScale(1);
    setPan({ x: 0, y: 0 });
    lastTapRef.current = 0;
    return () => clearTimeout(longPressTimerRef.current);
  }, [itemKey]);

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const resetZoom = () => {
    setScale(1);
    setPan({ x: 0, y: 0 });
  };

  const handleTouchStart = (e) => {
    clearLongPress();
    consumedPress.current = e.touches.length > 1;
    if (e.touches.length === 2) {
      pinchStartRef.current = {
        dist: getPinchDistance(e.touches),
        scale
      };
      return;
    }
    if (e.touches.length === 1) {
      const t = e.touches[0];
      panStartRef.current = {
        x: t.clientX,
        y: t.clientY,
        originX: pan.x,
        originY: pan.y,
        dragging: scale > 1
      };
      if (onLongPressAction) {
        longPressTimerRef.current = setTimeout(() => {
          consumedPress.current = true;
          hapticMedium();
          onLongPressAction();
        }, GESTURE_THRESHOLDS.longPressMs);
      }
    }
  };

  const handleTouchMove = (e) => {
    clearLongPress();
    if (e.touches.length === 2 && pinchStartRef.current.dist > 0) {
      const dist = getPinchDistance(e.touches);
      const next = Math.min(
        GESTURE_THRESHOLDS.pinchMaxScale,
        Math.max(GESTURE_THRESHOLDS.pinchMinScale, pinchStartRef.current.scale * (dist / pinchStartRef.current.dist))
      );
      setScale(next);
      if (next <= 1.02) setPan({ x: 0, y: 0 });
      return;
    }
    if (e.touches.length === 1 && scale > 1.02) {
      const t = e.touches[0];
      const dx = t.clientX - panStartRef.current.x;
      const dy = t.clientY - panStartRef.current.y;
      setPan({
        x: Math.max(-180, Math.min(180, panStartRef.current.originX + dx)),
        y: Math.max(-220, Math.min(220, panStartRef.current.originY + dy))
      });
    }
  };

  const handleTouchEnd = () => {
    clearLongPress();
    if (scale <= 1.05) {
      resetZoom();
    }
  };

  const handleDoubleTapCheck = () => {
    if (consumedPress.current) {
      consumedPress.current = false;
      lastTapRef.current = 0;
      return;
    }
    const now = Date.now();
    if (now - lastTapRef.current < GESTURE_THRESHOLDS.doubleTapMs) {
      lastTapRef.current = 0;
      if (scale > 1.1) {
        hapticLight();
        resetZoom();
      } else {
        hapticSuccess();
        setScale(2.1);
        setHeartFlash(true);
        setTimeout(() => setHeartFlash(false), 650);
        onDoubleTapAction?.();
      }
      return;
    }
    lastTapRef.current = now;
  };

  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-hidden touch-none"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={clearLongPress}
      onClick={handleDoubleTapCheck}
    >
      <motion.div
        drag={scale <= 1.02}
        dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
        dragElastic={0.6}
        onDragEnd={(_, info) => {
          if (scale > 1.02) return;
          const { offset, velocity } = info;
          const axis = getGestureAxis(offset.x, offset.y, 16);
          if (axis === 'y' && offset.y > 0 && (offset.y > 110 || velocity.y > 480)) {
            hapticLight();
            onDismiss?.();
          } else if (axis === 'x' && (Math.abs(offset.x) > 75 || Math.abs(velocity.x) > 420)) {
            hapticLight();
            if (offset.x < 0) onNext?.();
            else onPrev?.();
          }
        }}
        animate={{ scale, x: pan.x, y: pan.y }}
        transition={SPRING_CONFIGS.snappy}
        className="relative flex max-h-full max-w-full items-center justify-center"
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={itemKey}
            {...M3_LIGHTBOX_MOTION}
            className="flex items-center justify-center"
          >
            <div
              style={{
                transform: rotationDeg || flipH ? `rotate(${rotationDeg}deg) scaleX(${flipH ? -1 : 1})` : undefined
              }}
              className="flex items-center justify-center transition-transform duration-200"
            >
              <img
                src={src}
                alt={alt}
                draggable={false}
                style={{
                  filter: cssFilter && cssFilter !== 'none' ? cssFilter : undefined
                }}
                className={`${
                  compact
                    ? 'max-h-[42dvh] max-w-[74vw]'
                    : Math.abs(rotationDeg) % 180 === 90
                      ? 'max-h-[54dvh] max-w-[66vw]'
                      : 'max-h-[62dvh] sm:max-h-[72dvh] max-w-full'
                } rounded-2xl object-contain shadow-2xl select-none transition-[filter] duration-200`}
              />
            </div>
          </motion.div>
        </AnimatePresence>
      </motion.div>

      <AnimatePresence>
        {heartFlash && (
          <motion.div
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1.25, opacity: 1 }}
            exit={{ scale: 1.5, opacity: 0 }}
            transition={{ duration: 0.35 }}
            className="pointer-events-none absolute inset-0 flex items-center justify-center text-[var(--accent)]"
          >
            <Heart className="h-16 w-16 drop-shadow-xl" weight="fill" />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Accessible Zoom Controls */}
      <div className="absolute right-3 bottom-3 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={() => {
            hapticLight();
            if (scale > 1.1) resetZoom();
            else setScale(2.1);
          }}
          aria-label={scale > 1.1 ? 'Zoom out image' : 'Zoom in image'}
          className="inline-flex h-9 items-center gap-1 rounded-full bg-black/65 px-3 text-[11px] font-semibold text-white backdrop-blur-md cursor-pointer"
        >
          {scale > 1.1 ? (
            <>
              <MagnifyingGlassMinus className="h-3.5 w-3.5" />
              <span>1x</span>
            </>
          ) : (
            <>
              <MagnifyingGlassPlus className="h-3.5 w-3.5" />
              <span>Zoom</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}

export default PinchZoomViewer;
