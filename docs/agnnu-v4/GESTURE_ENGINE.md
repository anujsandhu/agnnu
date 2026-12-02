# Agnnu V4 Gesture Engine

## Gesture Thresholds (`GESTURE_THRESHOLDS` in `src/config/designTokens.js`)
- `swipeDistance: 88`, `swipeVelocity: 460`
- `sheetDismissOffset: 85`, `sheetDismissVelocity: 380`
- `pullRefreshDistance: 68`
- `longPressMs: 420`, `doubleTapMs: 280`
- `pinchMinScale: 1`, `pinchMaxScale: 3.2`

## Reusable Gesture Components (`src/components/gestures/`)
1. `SwipeCardDeck.jsx`: Draggable stacked cards with rotation mapped to horizontal drag offset, swipe-left/right dismiss & save callbacks, spring-back snap, and accessible tap buttons.
2. `PullToRefresh.jsx`: Vertical scroll-top-gated pull-to-refresh container with `touchAction: 'pan-y'` so normal scrolling is uninterrupted.
3. `PinchZoomViewer.jsx`: Fullscreen lightbox with two-finger pinch zoom (`1x`–`3.2x`), double-tap zoom toggle, drag panning, and horizontal slide navigation.
4. `GesturePrimitives.jsx`: Reusable `SwipeToDismiss` and `LongPressSurface` primitives.

## Layout & Reorderable Persistence (`src/utils/tileOrder.js`)
- `CoupleSpaceView.jsx` uses Framer `Reorder.Group` + `Reorder.Item` with `useDragControls()` (`data-no-tab-swipe`, `touchAction: 'none'` strictly on drag handles) for both Us dashboard tiles (`hero`, `song`, `whisper`, `alarm`, `mood`, `question`, `quickNotes`, `specialDays`, `bucket`, `loveNotes`) and bucket list reordering persisted per user via `saveTileOrder` / `saveBucketOrder`.
