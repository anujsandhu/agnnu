# Agnnu V4 Design System

All JavaScript/Motion design tokens live in `src/config/designTokens.js` and align directly with CSS variables in `src/index.css`.

## Theme Palettes (`COLOR_TOKENS`)
- **Light (`light`)**: Canvas `#FAF6F2`, Surface `#FFFDFB`, Elevated `#FFFFFF`, Well `#F4ECE7`, Accent `#B85C6E`, Text `#231E20`.
- **Dark (`dark`)**: Canvas `#121113`, Surface `#1A181B`, Elevated `#221F24`, Well `#262228`, Accent `#D98A99`, Text `#F6F1EE`.
- **Romance (`romance`)**: Canvas `#140B0F`, Surface `#1E1016`, Elevated `#27151D`, Well `#2D1922`, Accent `#E0869B`, Text `#F9EFF2`.

## Spatial & Elevation Tokens
- **Spacing (`SPACING`)**: `xs: 4`, `sm: 8`, `md: 14`, `lg: 18`, `xl: 24`, `xxl: 32`.
- **Radii (`RADII`)**: `well: 14`, `input: 14`, `card: 20`, `cardStrong: 24`, `sheet: 28`, `pill: 9999`.
- **Z-Index Layers (`Z_INDEX`)**: `base: 10`, `header: 20`, `nav: 30`, `sheet: 40`, `modal: 50`, `dialog: 60`, `lock: 70`, `toast: 80` (with portaled `CameraCaptureModal` and `ConfirmDialog` at `z-[120]` on `document.body`).

## Editorial Card Surfaces (`UsCard`)
- Non-personal surface art from `public/us-cards/*.webp` renders behind an adaptive scrim veil inside `CoupleSpaceView.jsx` cards while keeping foreground typography crisp.
