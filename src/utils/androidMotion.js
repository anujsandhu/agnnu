import { MOTION_DURATIONS, SPRING_CONFIGS } from '../config/designTokens.js';

export const M3_EMPHASIZED_EASE = [0.2, 0, 0, 1];

export const M3_SPRING = SPRING_CONFIGS.snappy;
export const M3_SHEET_SPRING = SPRING_CONFIGS.sheet;
export const M3_DRAG_SPRING = SPRING_CONFIGS.cardDrag;

export const M3_SHARED_AXIS_X = {
  enter: (dir) => ({
    x: dir >= 0 ? 24 : -24,
    scale: 0.99,
    opacity: 0
  }),
  center: {
    x: 0,
    scale: 1,
    opacity: 1,
    transition: { duration: MOTION_DURATIONS.fast, ease: M3_EMPHASIZED_EASE }
  },
  exit: (dir) => ({
    x: dir >= 0 ? -18 : 18,
    scale: 0.99,
    opacity: 0,
    transition: { duration: MOTION_DURATIONS.instant, ease: M3_EMPHASIZED_EASE }
  })
};

export const M3_TOAST_MOTION = {
  initial: { opacity: 0, y: -14, scale: 0.94 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -12, scale: 0.95 },
  transition: M3_SPRING
};

export const M3_MODAL_MOTION = {
  initial: { opacity: 0, y: 14, scale: 0.96 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: 10, scale: 0.97 },
  transition: M3_SPRING
};

export const M3_CARD_EXPAND = {
  initial: { opacity: 0, scale: 0.95 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.96 },
  transition: { duration: MOTION_DURATIONS.normal, ease: M3_EMPHASIZED_EASE }
};

export const M3_LIGHTBOX_MOTION = {
  initial: { opacity: 0, scale: 0.94 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.95 },
  transition: { duration: 0.16, ease: M3_EMPHASIZED_EASE }
};

export const M3_ITEM_MOTION = {
  initial: { opacity: 0, y: 6, scale: 0.985 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, scale: 0.96 },
  transition: { duration: 0.16, ease: M3_EMPHASIZED_EASE }
};

export const TAP_FEEDBACK = {
  whileTap: { scale: 0.97 },
  transition: SPRING_CONFIGS.snappy
};

export const HEARTBEAT_PULSE = {
  animate: { scale: [1, 1.07, 1, 1.04, 1] },
  transition: { duration: 1.8, repeat: Infinity, repeatDelay: 2.2, ease: 'easeInOut' }
};

export const FLOAT_GENTLE = {
  animate: { y: [0, -4, 0] },
  transition: { duration: 3.4, repeat: Infinity, ease: 'easeInOut' }
};

export function m3CardProps(index = 0) {
  return {
    initial: { opacity: 0, y: 10, scale: 0.99 },
    animate: { opacity: 1, y: 0, scale: 1 },
    transition: {
      duration: 0.19,
      delay: Math.min(index, 4) * 0.018,
      ease: M3_EMPHASIZED_EASE
    }
  };
}
