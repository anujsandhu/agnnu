# Agnnu V4 Android Optimization

## Native System Chrome & Keyboard (`src/utils/nativeChrome.js`)
- `useNativeChrome(resolvedTheme)` sets `@capacitor/status-bar` WebView overlay, light/dark status-bar icon style (`Style.Light` / `Style.Dark`), and canvas background colors matched to `COLOR_TOKENS`.
- `@capacitor/keyboard` (`keyboardWillShow` / `keyboardWillHide`) plus `window.visualViewport` fallback toggle `keyboardOpen` in `App.jsx` so the bottom navigation dock hides cleanly whenever typing.

## Mandatory Permissions & Alarms
- `android/app/src/main/AndroidManifest.xml` declares `CAMERA`, `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `POST_NOTIFICATIONS`, `SCHEDULE_EXACT_ALARM`, and `USE_FULL_SCREEN_INTENT` alongside foreground service & biometric permissions.
- `android/app/src/main/java/com/anvesha/iloveyou/AppPermissionsPlugin.java` adds `isAlarmGranted()` (`AlarmManager.canScheduleExactAlarms()` on Android 12+), exposes `alarms` status (`granted` / `prompt` / `denied`), and launches `Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM` when requested via `requestAll` or `requestOne`.
- `src/utils/notifications.js`, `src/components/PermissionGateModal.jsx`, and `src/App.jsx` treat `camera`, `location`, `notifications`, and (on native Android) `alarms` as mandatory before unlocking the workspace.

## Haptics (`src/utils/haptics.js`)
- `useHaptics()`, `hapticLight()`, `hapticMedium()`, `hapticHeavy()`, `hapticSuccess()`, `hapticWarning()`, and `triggerHaptic()` delegate to `@capacitor/haptics` on Android with Web Vibration fallback and respect the user toggle persisted under `agnnu_haptics_enabled_v1` in `ProfileSettingsView.jsx`.

## Camera Modal & Portaled Overlays
- `src/components/CameraCaptureModal.jsx` and `src/components/ui/Dialog.jsx` render via `createPortal(..., document.body)` at `z-[120]` so Framer Motion transform stacking contexts never trap modals behind the floating `<nav>` dock (`z-30`).
- `CameraCaptureModal.jsx` requests standard 4:3 sensor bounds (`1280x960`), resets hardware camera `zoom` constraints to `1` when supported, renders uncropped `object-contain` viewfinder video/preview, and keeps shutter controls clear of navigation bars (`App.jsx` also hides `<nav>` when `portraitCamOpen` is active).
