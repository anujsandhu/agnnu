# Agnnu V4 Implementation Report

## Summary of Completed Changes
1. **Architecture & Dependencies**: Integrated `zustand@5.1.0`, `@tanstack/react-query@5.108.4`, `@capacitor/haptics@9.0.0`, `@capacitor/status-bar@9.0.2`, `@capacitor/keyboard@9.0.0`, `@sentry/react@11.22.0`, and `rollup-plugin-visualizer@7.3.0`.
2. **Design System, Gestures & Motion**: Created `src/config/designTokens.js`, `src/utils/androidMotion.js`, `src/utils/haptics.js`, and `src/components/gestures/` (`SwipeCardDeck`, `PullToRefresh`, `PinchZoomViewer`, `GesturePrimitives`).
3. **Cross-Version & Pairing Resilience**: Preserved identity across app upgrades (`src/utils/identityPersistence.js`, Firestore device binding `detectDeviceBindingFromState`) and bidirectional sync across legacy (`coupleLive`) and V4 (`coupleSignals`) clients via `mergeCoupleState`.
4. **Groq Personalization (`src/services/groq.js`, `api/groq.js`)**: Wired live fresh generation for romantic Hero love lines, randomized Daily Reflection questions (`saveDailyQuestionPrompt`), unique one-click Quick Notes, Greetings, Quick Alarms, Whisper inspiration, and Love Note inspiration.
5. **Us Space UI, Art & Song of the Day (`src/components/CoupleSpaceView.jsx`)**:
   - Removed the `"Synced"` badge from the top header bar.
   - Restored non-personal `/us-cards/*.webp` editorial card backgrounds with balanced scrims inside `UsCard`.
   - Added **Song of the Day** (`song` tile in `tileOrder.js` + `saveSongOfTheDay` in `src/services/firestore.js`) supporting YouTube URL sharing, thumbnail preview, in-app playable `youtube-nocookie.com` embed toggle, and partner attribution.
6. **Camera, Permissions, Shared Wallpaper & Bucket Delete Fixes**:
   - Portaled `CameraCaptureModal.jsx` and `ConfirmDialog` (`Dialog.jsx`) to `document.body` at `z-[120]`, hid `<nav>` when `portraitCamOpen` is active, and normalized camera viewfinder zoom (`1x`, `object-contain`, `1280x960`).
   - Added mandatory Android `SCHEDULE_EXACT_ALARM` + `USE_FULL_SCREEN_INTENT` manifest declarations, native `AppPermissionsPlugin.java` exact alarm check/request flow, and 4th permission gate item in `PermissionGateModal.jsx`.
   - Synced preset wallpaper selection live across both devices via `updateSharedWallpaper` in `App.jsx`.
   - Fixed permanent deletion of seeded/default Bucket List items (`b-1`, `b-2`, `b-3`) and Love Notes (`n-1`) using cross-device seed tombstones (`deletedSeedIds`) and safe `setDoc(..., { merge: true })`.
