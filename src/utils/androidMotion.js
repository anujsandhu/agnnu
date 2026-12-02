export const M3_EMPHASIZED_EASE = [0.2, 0, 0, 1];

export const M3_SPRING = {
  type: 'spring',
  stiffness: 460,
  damping: 34,
  mass: 0.78
};

export const M3_SHEET_SPRING = {
  type: 'spring',
  stiffness: 430,
  damping: 36,
  mass: 0.85
};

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
    transition: { duration: 0.18, ease: M3_EMPHASIZED_EASE }
  },
  exit: (dir) => ({
    x: dir >= 0 ? -18 : 18,
    scale: 0.99,
    opacity: 0,
    transition: { duration: 0.13, ease: M3_EMPHASIZED_EASE }
  })
};

export const M3_TOAST_MOTION = {
  initial: { opacity: 0, y: -14, scale: 0.94 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -12, scale: 0.95 },
  transition: M3_SPRING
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
