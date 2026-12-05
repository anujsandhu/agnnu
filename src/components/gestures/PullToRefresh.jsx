import { useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowsClockwise } from '@phosphor-icons/react';
import { GESTURE_THRESHOLDS, SPRING_CONFIGS } from '../../config/designTokens.js';
import { getGestureAxis } from '../../utils/gestureDirection.js';
import { hapticLight, hapticMedium } from '../../utils/haptics.js';

/**
 * Scrollable container with native-feel pull-to-refresh at scrollTop === 0.
 * Never intercepts normal vertical scrolling or triggers continuous vibration.
 */
export function PullToRefresh({ onRefresh, className = '', style, children }) {
  const scrollRef = useRef(null);
  const touchOrigin = useRef(null);
  const armedRef = useRef(false);
  const [pullPx, setPullPx] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const reduceMotion = useReducedMotion();

  const cancelPull = () => {
    touchOrigin.current = null;
    armedRef.current = false;
    if (!refreshing) setPullPx(0);
  };

  const handleTouchStart = (e) => {
    if (refreshing) return;
    if (e.touches.length !== 1) {
      cancelPull();
      return;
    }
    const target = e.target;
    const nested = target?.closest?.('[data-nested-scroll], [data-no-pull-refresh]');
    if (nested && (nested.hasAttribute('data-no-pull-refresh') || nested.scrollHeight > nested.clientHeight + 2)) {
      touchOrigin.current = null;
      return;
    }
    const el = scrollRef.current;
    if (el && el.scrollTop <= 2) {
      const { clientX, clientY } = e.touches[0];
      touchOrigin.current = { x: clientX, y: clientY, axis: null };
      armedRef.current = false;
    } else {
      touchOrigin.current = null;
    }
  };

  const handleTouchMove = (e) => {
    if (touchOrigin.current === null || refreshing || e.touches.length !== 1) return;
    const el = scrollRef.current;
    if (el && el.scrollTop > 2) {
      touchOrigin.current = null;
      if (pullPx > 0) setPullPx(0);
      return;
    }
    const start = touchOrigin.current;
    const dx = e.touches[0].clientX - start.x;
    const dy = e.touches[0].clientY - start.y;
    start.axis ||= getGestureAxis(dx, dy);
    if (start.axis === 'x' || dy < -10) {
      cancelPull();
      return;
    }
    if (start.axis !== 'y') return;
    const damped = Math.max(0, Math.min(84, (dy - 6) * 0.48));
    setPullPx(damped);
    const armed = damped >= GESTURE_THRESHOLDS.pullRefreshDistance;
    if (armed && !armedRef.current) hapticMedium();
    armedRef.current = armed;
  };

  const handleTouchEnd = async () => {
    if (touchOrigin.current === null) return;
    touchOrigin.current = null;
    if (armedRef.current && onRefresh) {
      armedRef.current = false;
      setRefreshing(true);
      setPullPx(44);
      hapticLight();
      try {
        await onRefresh();
      } finally {
        setRefreshing(false);
        setPullPx(0);
      }
    } else {
      setPullPx(0);
    }
  };

  return (
    <div
      ref={scrollRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={cancelPull}
      className={className}
      style={style}
    >
      <AnimatePresence>
        {(pullPx > 8 || refreshing) && (
          <motion.div
            initial={{ height: reduceMotion ? 36 : 0, opacity: 0 }}
            animate={{ height: reduceMotion ? 36 : Math.max(36, pullPx), opacity: 1 }}
            exit={{ height: reduceMotion ? 36 : 0, opacity: 0 }}
            transition={SPRING_CONFIGS.snappy}
            className="flex items-center justify-center overflow-hidden pb-2"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-1 text-[11px] font-semibold text-[var(--accent)] shadow-sm">
              <ArrowsClockwise className={`h-3.5 w-3.5 ${refreshing && !reduceMotion ? 'animate-spin' : ''}`} weight="bold" />
              <span>{refreshing ? 'Refreshing…' : armedRef.current ? 'Release to sync' : 'Pull to sync'}</span>
            </span>
          </motion.div>
        )}
      </AnimatePresence>
      {children}
    </div>
  );
}

export default PullToRefresh;
