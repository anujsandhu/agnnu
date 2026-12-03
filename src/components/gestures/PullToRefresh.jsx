import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowsClockwise } from '@phosphor-icons/react';
import { GESTURE_THRESHOLDS, SPRING_CONFIGS } from '../../config/designTokens.js';
import { hapticLight, hapticMedium } from '../../utils/haptics.js';

/**
 * Scrollable container with native-feel pull-to-refresh at scrollTop === 0.
 * Never intercepts normal vertical scrolling or triggers continuous vibration.
 */
export function PullToRefresh({ onRefresh, className = '', style, children }) {
  const scrollRef = useRef(null);
  const startYRef = useRef(null);
  const armedRef = useRef(false);
  const [pullPx, setPullPx] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const handleTouchStart = (e) => {
    if (refreshing || e.touches.length !== 1) return;
    const target = e.target;
    const nested = target?.closest?.('[data-nested-scroll], [data-no-pull-refresh]');
    if (nested && (nested.hasAttribute('data-no-pull-refresh') || nested.scrollHeight > nested.clientHeight + 2)) {
      startYRef.current = null;
      return;
    }
    const el = scrollRef.current;
    if (el && el.scrollTop <= 2) {
      startYRef.current = e.touches[0].clientY;
      armedRef.current = false;
    } else {
      startYRef.current = null;
    }
  };

  const handleTouchMove = (e) => {
    if (startYRef.current === null || refreshing || e.touches.length !== 1) return;
    const el = scrollRef.current;
    if (el && el.scrollTop > 2) {
      startYRef.current = null;
      if (pullPx > 0) setPullPx(0);
      return;
    }
    const dy = e.touches[0].clientY - startYRef.current;
    if (dy > 6) {
      const damped = Math.min(84, dy * 0.45);
      setPullPx(damped);
      if (damped >= GESTURE_THRESHOLDS.pullRefreshDistance && !armedRef.current) {
        armedRef.current = true;
        hapticMedium();
      } else if (damped < GESTURE_THRESHOLDS.pullRefreshDistance) {
        armedRef.current = false;
      }
    }
  };

  const handleTouchEnd = async () => {
    if (startYRef.current === null) return;
    startYRef.current = null;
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
      className={className}
      style={style}
    >
      {(pullPx > 8 || refreshing) && (
        <motion.div
          animate={{ height: Math.max(36, pullPx), opacity: 1 }}
          transition={SPRING_CONFIGS.snappy}
          className="flex items-center justify-center overflow-hidden pb-2"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-1 text-[11px] font-semibold text-[var(--accent)] shadow-sm">
            <ArrowsClockwise className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} weight="bold" />
            <span>{refreshing ? 'Refreshing…' : armedRef.current ? 'Release to sync' : 'Pull to sync'}</span>
          </span>
        </motion.div>
      )}
      {children}
    </div>
  );
}

export default PullToRefresh;
