# Agnnu V4 Motion Architecture

## Central Presets (`src/utils/androidMotion.js` & `src/config/designTokens.js`)
- **Durations (`MOTION_DURATIONS`)**: `instant: 0.12s`, `fast: 0.18s`, `normal: 0.26s`, `slow: 0.42s`.
- **Springs (`SPRING_CONFIGS`)**:
  - `snappy`: `{ type: 'spring', stiffness: 480, damping: 34, mass: 0.72 }`
  - `gentle`: `{ type: 'spring', stiffness: 320, damping: 28, mass: 0.9 }`
  - `sheet`: `{ type: 'spring', stiffness: 430, damping: 36, mass: 0.85 }`
  - `cardDrag`: `{ type: 'spring', stiffness: 390, damping: 30, mass: 0.8 }`
  - `bounce`: `{ type: 'spring', stiffness: 520, damping: 22, mass: 0.65 }`
- **Easing**: `M3_EMPHASIZED_EASE = [0.2, 0, 0, 1]`.

## Standard Animation Exports
- `M3_SHARED_AXIS_X`: Tab directional slide + opacity transition.
- `M3_TOAST_MOTION`, `M3_MODAL_MOTION`, `M3_CARD_EXPAND`, `M3_LIGHTBOX_MOTION`, `M3_ITEM_MOTION`.
- `TAP_FEEDBACK`, `HEARTBEAT_PULSE`, `FLOAT_GENTLE`, and `m3CardProps(index)`.

## Accessibility & Compositing
- Wrapped root `App` inside `<MotionConfig reducedMotion="user">`.
- Animations operate strictly on compositor-friendly `transform` (`x`, `y`, `scale`) and `opacity`.
