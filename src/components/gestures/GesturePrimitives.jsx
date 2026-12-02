import { useRef } from 'react';
import { motion } from 'framer-motion';
import { GESTURE_THRESHOLDS, SPRING_CONFIGS } from '../../config/designTokens.js';
import { hapticMedium } from '../../utils/haptics.js';

/**
 * Interactive button supporting both standard click/tap and long-press actions.
 */
export function LongPressButton({
  onPress,
  onLongPress,
  className = '',
  children,
  ...props
}) {
  const timerRef = useRef(null);
  const longFiredRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.96 }}
      transition={SPRING_CONFIGS.snappy}
      onPointerDown={() => {
        longFiredRef.current = false;
        if (!onLongPress) return;
        timerRef.current = setTimeout(() => {
          longFiredRef.current = true;
          hapticMedium();
          onLongPress();
        }, GESTURE_THRESHOLDS.longPressMs);
      }}
      onPointerUp={clearTimer}
      onPointerCancel={clearTimer}
      onPointerLeave={clearTimer}
      onClick={(e) => {
        if (longFiredRef.current) {
          longFiredRef.current = false;
          e.preventDefault();
          return;
        }
        onPress?.(e);
      }}
      className={className}
      {...props}
    >
      {children}
    </motion.button>
  );
}

export default LongPressButton;
