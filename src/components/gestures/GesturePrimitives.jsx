import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { GESTURE_THRESHOLDS, SPRING_CONFIGS } from '../../config/designTokens.js';
import { getGestureAxis } from '../../utils/gestureDirection.js';
import { hapticMedium } from '../../utils/haptics.js';

export function useSectionSwipe(onSwipe) {
  const start = useRef(null);
  const lastSwipe = useRef(-Infinity);

  return {
    onTouchStart(event) {
      const touch = event.touches[0];
      start.current = event.touches.length === 1 &&
        !event.target.closest('input, textarea, select, .overflow-x-auto, [data-no-section-swipe]')
        ? { x: touch.clientX, y: touch.clientY }
        : null;
    },
    onTouchMove(event) {
      if (!start.current) return;
      const touch = event.touches[0];
      if (event.touches.length !== 1 || getGestureAxis(touch.clientX - start.current.x, touch.clientY - start.current.y) === 'y') {
        start.current = null;
      }
    },
    onTouchEnd(event) {
      const point = start.current;
      start.current = null;
      if (!point || event.changedTouches.length !== 1) return;
      const dx = event.changedTouches[0].clientX - point.x;
      const dy = event.changedTouches[0].clientY - point.y;
      if (getGestureAxis(dx, dy, 56) === 'x') {
        lastSwipe.current = performance.now();
        onSwipe(dx < 0 ? 1 : -1);
      }
    },
    onTouchCancel() {
      start.current = null;
    },
    onClickCapture(event) {
      if (event.nativeEvent.pointerType === 'touch' && performance.now() - lastSwipe.current < 350) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
  };
}

export function LongPressButton({ onPress, onLongPress, children, ...props }) {
  const timer = useRef(null);
  const origin = useRef(null);
  const held = useRef(false);

  const cancel = () => {
    clearTimeout(timer.current);
    origin.current = null;
  };

  useEffect(() => cancel, []);

  const triggerLongPress = (target) => {
    if (held.current) return;
    held.current = true;
    cancel();
    hapticMedium();
    onLongPress?.(target);
  };

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.985 }}
      transition={SPRING_CONFIGS.snappy}
      onPointerDown={(event) => {
        cancel();
        held.current = false;
        if (!event.isPrimary || event.button !== 0 || !onLongPress) return;
        const { clientX, clientY, currentTarget } = event;
        origin.current = { x: clientX, y: clientY };
        timer.current = setTimeout(() => triggerLongPress(currentTarget), GESTURE_THRESHOLDS.longPressMs);
      }}
      onPointerMove={(event) => {
        if (origin.current && Math.hypot(event.clientX - origin.current.x, event.clientY - origin.current.y) > 9) cancel();
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onPointerLeave={cancel}
      onContextMenu={(event) => {
        if (event.pointerType === 'touch' && onLongPress) event.preventDefault();
      }}
      onClick={(event) => {
        if (held.current && event.detail !== 0) {
          held.current = false;
          event.preventDefault();
          return;
        }
        onPress?.(event);
      }}
      {...props}
    >
      {children}
    </motion.button>
  );
}

export default LongPressButton;
