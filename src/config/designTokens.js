/**
 * Centralized Agnnu V4 design tokens across JS components, gestures, and motion.
 * Colors match CSS custom properties defined in src/index.css.
 */
export const COLOR_TOKENS = {
  light: {
    canvas: '#FAF6F2',
    surface: '#FFFDFB',
    surfaceElevated: '#FFFFFF',
    well: '#F4ECE7',
    accent: '#B85C6E',
    accentSoft: '#D9A1AA',
    textPrimary: '#231E20',
    textMuted: '#6F6568',
    borderSubtle: 'rgba(92, 68, 76, 0.11)'
  },
  dark: {
    canvas: '#121113',
    surface: '#1A181B',
    surfaceElevated: '#221F24',
    well: '#262228',
    accent: '#D98A99',
    accentSoft: '#B46B7A',
    textPrimary: '#F6F1EE',
    textMuted: '#A69CA0',
    borderSubtle: 'rgba(246, 241, 238, 0.085)'
  },
  romance: {
    canvas: '#140B0F',
    surface: '#1E1016',
    surfaceElevated: '#27151D',
    well: '#2D1922',
    accent: '#E0869B',
    accentSoft: '#B9647A',
    textPrimary: '#F9EFF2',
    textMuted: '#BBA4AC',
    borderSubtle: 'rgba(242, 186, 200, 0.13)'
  }
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 14,
  lg: 18,
  xl: 24,
  xxl: 32
};

export const RADII = {
  well: 14,
  input: 14,
  card: 20,
  cardStrong: 24,
  sheet: 28,
  pill: 9999
};

export const Z_INDEX = {
  base: 10,
  header: 20,
  nav: 30,
  sheet: 40,
  modal: 50,
  dialog: 60,
  lock: 70,
  toast: 80
};

export const MOTION_DURATIONS = {
  instant: 0.12,
  fast: 0.18,
  normal: 0.26,
  slow: 0.42
};

export const SPRING_CONFIGS = {
  snappy: { type: 'spring', stiffness: 480, damping: 34, mass: 0.72 },
  gentle: { type: 'spring', stiffness: 320, damping: 28, mass: 0.9 },
  sheet: { type: 'spring', stiffness: 430, damping: 36, mass: 0.85 },
  cardDrag: { type: 'spring', stiffness: 390, damping: 30, mass: 0.8 },
  bounce: { type: 'spring', stiffness: 520, damping: 22, mass: 0.65 }
};

export const GESTURE_THRESHOLDS = {
  swipeDistance: 88,
  swipeVelocity: 460,
  sheetDismissOffset: 85,
  sheetDismissVelocity: 380,
  pullRefreshDistance: 68,
  longPressMs: 420,
  doubleTapMs: 280,
  pinchMinScale: 1,
  pinchMaxScale: 3.2
};
