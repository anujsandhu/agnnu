# Complete Feature Inventory (Live Snapshot)

> **Generated:** 2026-12-03T13:59:55.685Z | **Snapshot:** `2026-12-03T135955Z` | **Git:** `main@ed0610d`

## Status Distribution

- **Implemented:** 1
- **Partially implemented:** 10
- **Implemented but unverified:** 11
- **Deprecated:** 1

## Feature Matrix (23 Features)

| ID | Feature | Status | Tests | Delta | Key Paths |
| :--- | :--- | :--- | :--- | :--- | :--- |
| F-01 | Living ASCII / Emoji Portrait Engine | **Implemented** | partial | Modified | `src/components/PortraitCanvas.jsx`, `src/data/portraits.js` |
| F-02 | Shared Cloud Album & Lightbox | **Partially implemented** | partial | Modified | `src/components/AlbumView.jsx`, `src/App.jsx` |
| F-03 | Mandatory Daily Morning & Evening Photo Check-Ins | **Partially implemented** | partial | Modified | `src/components/DailyCheckinView.jsx`, `src/utils/istTime.js` |
| F-04 | Secret Sealed Whisper | **Implemented but unverified** | partial | Modified | `src/components/CoupleSpaceView.jsx`, `src/services/firestore.js` |
| F-05 | One-Click Couple Alarm / Buzzer | **Implemented but unverified** | partial | Modified | `src/components/CoupleSpaceView.jsx`, `src/components/QuickTraySheet.jsx` |
| F-06 | Moods & Live Touch Pings | **Implemented but unverified** | partial | Modified | `src/components/CoupleSpaceView.jsx`, `src/components/QuickTraySheet.jsx` |
| F-07 | Live Typing Indicator & Push Alerts | **Implemented but unverified** | partial | Modified | `src/utils/typingIndicator.js`, `src/App.jsx` |
| F-08 | Live GPS Distance & Maps Link | **Partially implemented** | partial | Modified | `src/App.jsx`, `src/components/CoupleSpaceView.jsx` |
| F-09 | Real-Time Online Presence & Activity Notifications | **Partially implemented** | partial | Modified | `src/App.jsx`, `src/utils/notifications.js` |
| F-10 | Customizable Drag-and-Drop Us Tiles | **Implemented but unverified** | partial | Modified | `src/components/CoupleSpaceView.jsx`, `src/utils/tileOrder.js` |
| F-11 | Quick Notes & Daily IST Prompt | **Partially implemented** | partial | Modified | `src/components/CoupleSpaceView.jsx`, `src/data/quickActions.js` |
| F-12 | Shared Bucket List & Love Notes | **Partially implemented** | partial | Modified | `src/components/CoupleSpaceView.jsx`, `src/services/firestore.js` |
| F-13 | Special Occasions & Milestone Celebrations | **Implemented but unverified** | partial | Modified | `src/components/CoupleSpaceView.jsx`, `src/utils/istTime.js` |
| F-14 | In-App Camera & Gallery Capture Modal | **Implemented but unverified** | partial | Modified | `src/components/CameraCaptureModal.jsx`, `src/utils/imageCache.js` |
| F-15 | One-Time Secret Code Device Pairing | **Partially implemented** | partial | Modified | `src/components/IdentityPickerModal.jsx`, `src/services/firestore.js` |
| F-16 | App Lock (PIN + Native BiometricPrompt / WebAuthn) | **Partially implemented** | partial | Modified | `src/components/AppLock.jsx`, `src/utils/appLock.js` |
| F-17 | Mandatory Permissions Gate | **Implemented but unverified** | partial | Modified | `src/components/PermissionGateModal.jsx`, `src/utils/notifications.js` |
| F-18 | Theme & Non-Personal App Wallpapers | **Implemented but unverified** | partial | Unchanged | `src/components/ProfileSettingsView.jsx`, `src/data/themesAndWallpapers.js` |
| F-19 | Offline Mode & IndexedDB Media Cache | **Partially implemented** | partial | Modified | `src/utils/imageCache.js`, `src/components/OfflineModal.jsx` |
| F-20 | Play Store Native Update Modal | **Partially implemented** | partial | Modified | `src/components/UpdateModal.jsx`, `src/utils/appUpdater.js` |
| F-21 | Floating Bottom Dock, Quick Tray & Android M3 Motion | **Implemented but unverified** | partial | Modified | `src/App.jsx`, `src/components/QuickTraySheet.jsx` |
| F-22 | GitHub Release APK Auto-Updater Helpers | **Deprecated** | partial | Unchanged | `src/utils/appUpdater.js` |
| F-23 | Android Instrumented App Context Test | **Implemented but unverified** | partial | Modified | `android/app/src/androidTest/java/com/getcapacitor/myapp/ExampleInstrumentedTest.java` |

---

## Verified Details

### F-01: Living ASCII / Emoji Portrait Engine
- **Status:** Implemented | **Verification:** Production build compiled cleanly + static inspection
- **Last Modified:** 2026-12-03T13:35:33.000Z | **Touched Since Prior Audit:** Yes
- **Frontend:** `src/components/PortraitCanvas.jsx`, `src/data/portraits.js`
- **Backend / Native:** None
- **Database Dependencies:** portraits (optional custom portraits)
- **Known Issues:** Continuous requestAnimationFrame loop in active living mode drains mobile battery if left open

### F-02: Shared Cloud Album & Lightbox
- **Status:** Partially implemented | **Verification:** Static code inspection + build compilation (build succeeded, runtime/E2E unexecuted)
- **Last Modified:** 2026-12-03T13:55:01.420Z | **Touched Since Prior Audit:** Yes
- **Frontend:** `src/components/AlbumView.jsx`, `src/App.jsx`
- **Backend / Native:** `src/services/cloudinary.js`, `src/services/firestore.js`
- **Database Dependencies:** portraits
- **Known Issues:** Deleting photo leaves Cloudinary image orphaned CDN-side; Offline wall hides already cached IndexedDB album photos

### F-03: Mandatory Daily Morning & Evening Photo Check-Ins
- **Status:** Partially implemented | **Verification:** Static code inspection + build verification (build succeeded, runtime/E2E unexecuted)
- **Last Modified:** 2026-12-03T13:51:19.282Z | **Touched Since Prior Audit:** Yes
- **Frontend:** `src/components/DailyCheckinView.jsx`, `src/utils/istTime.js`
- **Backend / Native:** `src/services/firestore.js`, `src/services/cloudinary.js`
- **Database Dependencies:** dailyCheckins, portraits
- **Known Issues:** Streak calculation capped at 30 days due to query limit(30); Client clock manipulation can shift IST slots

### F-04: Secret Sealed Whisper
- **Status:** Implemented but unverified | **Verification:** Static code inspection + build check (build succeeded, runtime/E2E unexecuted)
- **Last Modified:** 2026-12-03T13:51:31.050Z | **Touched Since Prior Audit:** Yes
- **Frontend:** `src/components/CoupleSpaceView.jsx`
- **Backend / Native:** `src/services/firestore.js`
- **Database Dependencies:** appSettings/coupleLive
- **Known Issues:** Stores plaintext whisper in unauthenticated world-readable Firestore document

### F-05: One-Click Couple Alarm / Buzzer
- **Status:** Implemented but unverified | **Verification:** Static code inspection + Android compilation (build succeeded, runtime/E2E unexecuted)
- **Last Modified:** 2026-12-03T13:51:31.050Z | **Touched Since Prior Audit:** Yes
- **Frontend:** `src/components/CoupleSpaceView.jsx`, `src/components/QuickTraySheet.jsx`, `src/components/AlarmOverlayModal.jsx`, `src/utils/alarmAudio.js`
- **Backend / Native:** `src/services/firestore.js`, `android/app/src/main/java/com/anvesha/iloveyou/PartnerSyncService.java`
- **Database Dependencies:** appSettings/coupleSignals, appSettings/coupleLive
- **Known Issues:** Autoplay blocks ringtone in fresh desktop browser tabs prior to user gesture

### F-06: Moods & Live Touch Pings
- **Status:** Implemented but unverified | **Verification:** Static code inspection + build check (build succeeded, runtime/E2E unexecuted)
- **Last Modified:** 2026-12-03T13:51:31.050Z | **Touched Since Prior Audit:** Yes
- **Frontend:** `src/components/CoupleSpaceView.jsx`, `src/components/QuickTraySheet.jsx`, `src/data/quickActions.js`
- **Backend / Native:** `src/services/firestore.js`
- **Database Dependencies:** appSettings/coupleSignals, appSettings/coupleLive
- **Known Issues:** No rate limiting or schema checks on Firestore writes

### F-07: Live Typing Indicator & Push Alerts
- **Status:** Implemented but unverified | **Verification:** Static code inspection (build succeeded, runtime/E2E unexecuted)
- **Last Modified:** 2026-12-03T13:55:01.420Z | **Touched Since Prior Audit:** Yes
- **Frontend:** `src/utils/typingIndicator.js`, `src/App.jsx`
- **Backend / Native:** `src/services/firestore.js`, `src/utils/notifications.js`
- **Database Dependencies:** appSettings/coupleSignals
- **Known Issues:** None recorded

### F-08: Live GPS Distance & Maps Link
- **Status:** Partially implemented | **Verification:** Static inspection + Android Gradle compilation (build succeeded, runtime/E2E unexecuted)
- **Last Modified:** 2026-12-03T13:55:01.420Z | **Touched Since Prior Audit:** Yes
- **Frontend:** `src/App.jsx`, `src/components/CoupleSpaceView.jsx`, `src/utils/istTime.js`
- **Backend / Native:** `android/app/src/main/java/com/anvesha/iloveyou/PartnerSyncService.java`, `src/services/firestore.js`
- **Database Dependencies:** appSettings/coupleSignals
- **Known Issues:** Closed PWA browsers receive no background GPS updates; Android manifest omits ACCESS_BACKGROUND_LOCATION

### F-09: Real-Time Online Presence & Activity Notifications
- **Status:** Partially implemented | **Verification:** Static inspection + Android Gradle compilation (build succeeded, runtime/E2E unexecuted)
- **Last Modified:** 2026-12-03T13:55:01.420Z | **Touched Since Prior Audit:** Yes
- **Frontend:** `src/App.jsx`, `src/utils/notifications.js`
- **Backend / Native:** `android/app/src/main/java/com/anvesha/iloveyou/PartnerSyncService.java`, `src/services/firestore.js`
- **Database Dependencies:** appSettings/coupleSignals
- **Known Issues:** 12s HTTP GET polling drains battery (~14.4k reads/day/couple) vs FCM push; Does not fire when web PWA tab is closed

### F-10: Customizable Drag-and-Drop Us Tiles
- **Status:** Implemented but unverified | **Verification:** Static inspection + production build (build succeeded, runtime/E2E unexecuted)
- **Last Modified:** 2026-12-03T13:51:31.050Z | **Touched Since Prior Audit:** Yes
- **Frontend:** `src/components/CoupleSpaceView.jsx`, `src/utils/tileOrder.js`, `src/components/ProfileSettingsView.jsx`
- **Backend / Native:** None
- **Database Dependencies:** localStorage (anvesha_us_tile_order_v1_*)
- **Known Issues:** Unused moveTileBy & swapTiles helpers remain in tileOrder.js

### F-11: Quick Notes & Daily IST Prompt
- **Status:** Partially implemented | **Verification:** Static inspection + production build (build succeeded, runtime/E2E unexecuted)
- **Last Modified:** 2026-12-03T13:51:31.050Z | **Touched Since Prior Audit:** Yes
- **Frontend:** `src/components/CoupleSpaceView.jsx`, `src/data/quickActions.js`, `src/utils/istTime.js`
- **Backend / Native:** `src/services/firestore.js`
- **Database Dependencies:** appSettings/coupleSignals, appSettings/coupleLive
- **Known Issues:** dailyAnswers map grows unbounded inside single coupleLive document

### F-12: Shared Bucket List & Love Notes
- **Status:** Partially implemented | **Verification:** Static inspection + production build (build succeeded, runtime/E2E unexecuted)
- **Last Modified:** 2026-12-03T13:51:31.050Z | **Touched Since Prior Audit:** Yes
- **Frontend:** `src/components/CoupleSpaceView.jsx`
- **Backend / Native:** `src/services/firestore.js`
- **Database Dependencies:** bucketList, loveNotes
- **Known Issues:** Deleting all items resets list back to sample defaults; No delete confirmation modal

### F-13: Special Occasions & Milestone Celebrations
- **Status:** Implemented but unverified | **Verification:** Static inspection + production build (build succeeded, runtime/E2E unexecuted)
- **Last Modified:** 2026-12-03T13:51:31.050Z | **Touched Since Prior Audit:** Yes
- **Frontend:** `src/components/CoupleSpaceView.jsx`, `src/utils/istTime.js`, `src/utils/confetti.js`
- **Backend / Native:** `src/services/firestore.js`
- **Database Dependencies:** specialDates
- **Known Issues:** Origin date 2026-11-18 IST is hardcoded

### F-14: In-App Camera & Gallery Capture Modal
- **Status:** Implemented but unverified | **Verification:** Static inspection + production build (build succeeded, runtime/E2E unexecuted)
- **Last Modified:** 2026-12-03T13:35:30.661Z | **Touched Since Prior Audit:** Yes
- **Frontend:** `src/components/CameraCaptureModal.jsx`, `src/utils/imageCache.js`
- **Backend / Native:** None
- **Database Dependencies:** None
- **Known Issues:** None recorded

### F-15: One-Time Secret Code Device Pairing
- **Status:** Partially implemented | **Verification:** Static inspection (build succeeded, runtime/E2E unexecuted)
- **Last Modified:** 2026-12-03T13:51:19.282Z | **Touched Since Prior Audit:** Yes
- **Frontend:** `src/components/IdentityPickerModal.jsx`
- **Backend / Native:** `src/services/firestore.js`
- **Database Dependencies:** appSettings/coupleSignals
- **Known Issues:** Uses Math.random() instead of Web Crypto; No expiration TTL or rate limit; Switch profile picker allows role switch without server auth

### F-16: App Lock (PIN + Native BiometricPrompt / WebAuthn)
- **Status:** Partially implemented | **Verification:** Static inspection + Android APK R8 bytecode verification (build succeeded, runtime/E2E unexecuted)
- **Last Modified:** 2026-12-03T13:51:19.282Z | **Touched Since Prior Audit:** Yes
- **Frontend:** `src/components/AppLock.jsx`, `src/utils/appLock.js`, `src/components/ProfileSettingsView.jsx`
- **Backend / Native:** `android/app/src/main/java/com/anvesha/iloveyou/AppPermissionsPlugin.java`, `src/services/firestore.js`
- **Database Dependencies:** appSettings/lock, localStorage, sessionStorage
- **Known Issues:** Static salt & hardcoded fallback PIN 1225; Cooldown modifiable via localStorage; Native BiometricPrompt untested on hardware here

### F-17: Mandatory Permissions Gate
- **Status:** Implemented but unverified | **Verification:** Static inspection + Android APK build (build succeeded, runtime/E2E unexecuted)
- **Last Modified:** 2026-12-03T13:48:49.638Z | **Touched Since Prior Audit:** Yes
- **Frontend:** `src/components/PermissionGateModal.jsx`, `src/utils/notifications.js`
- **Backend / Native:** `android/app/src/main/java/com/anvesha/iloveyou/AppPermissionsPlugin.java`
- **Database Dependencies:** SharedPreferences agnnu_perm_prefs
- **Known Issues:** None recorded

### F-18: Theme & Non-Personal App Wallpapers
- **Status:** Implemented but unverified | **Verification:** Static inspection + Vite build (build succeeded, runtime/E2E unexecuted)
- **Last Modified:** 2026-12-02T15:11:35.060Z | **Touched Since Prior Audit:** No
- **Frontend:** `src/components/ProfileSettingsView.jsx`, `src/data/themesAndWallpapers.js`, `src/index.css`
- **Backend / Native:** None
- **Database Dependencies:** localStorage
- **Known Issues:** Personal built-in portraits still reside under public/*.jpeg for Living Portrait tab

### F-19: Offline Mode & IndexedDB Media Cache
- **Status:** Partially implemented | **Verification:** Static inspection + production build (build succeeded, runtime/E2E unexecuted)
- **Last Modified:** 2026-12-03T13:35:30.661Z | **Touched Since Prior Audit:** Yes
- **Frontend:** `src/utils/imageCache.js`, `src/components/OfflineModal.jsx`, `src/utils/network.js`, `public/sw.js`
- **Backend / Native:** None
- **Database Dependencies:** IndexedDB living_portrait_cache_v1, CacheStorage iloveyou-app-v5
- **Known Issues:** blobUrlCache never revokes evicted ObjectURLs; Skeletons.jsx retains stale outer section padding

### F-20: Play Store Native Update Modal
- **Status:** Partially implemented | **Verification:** Static inspection + APK build (build succeeded, runtime/E2E unexecuted)
- **Last Modified:** 2026-12-03T13:55:01.420Z | **Touched Since Prior Audit:** Yes
- **Frontend:** `src/components/UpdateModal.jsx`, `src/utils/appUpdater.js`, `src/App.jsx`
- **Backend / Native:** `src/services/firestore.js`
- **Database Dependencies:** appSettings/appRelease
- **Known Issues:** No host validation on dynamic playUrl before window.open

### F-21: Floating Bottom Dock, Quick Tray & Android M3 Motion
- **Status:** Implemented but unverified | **Verification:** Static inspection + APK/Vite build (build succeeded, runtime/E2E unexecuted)
- **Last Modified:** 2026-12-03T13:55:01.420Z | **Touched Since Prior Audit:** Yes
- **Frontend:** `src/App.jsx`, `src/components/QuickTraySheet.jsx`, `src/components/Icons3D.jsx`, `src/utils/androidMotion.js`
- **Backend / Native:** `android/app/src/main/java/com/anvesha/iloveyou/MainActivity.java`
- **Database Dependencies:** None
- **Known Issues:** None recorded

### F-22: GitHub Release APK Auto-Updater Helpers
- **Status:** Deprecated | **Verification:** Static grep check (build succeeded, runtime/E2E unexecuted)
- **Last Modified:** 2026-12-03T07:02:23.577Z | **Touched Since Prior Audit:** No
- **Frontend:** `src/utils/appUpdater.js`
- **Backend / Native:** None
- **Database Dependencies:** None
- **Known Issues:** parseGitHubRelease and pickNewestCandidate are orphaned dead code

### F-23: Android Instrumented App Context Test
- **Status:** Implemented but unverified | **Verification:** Gradle applicationId cross-check
- **Last Modified:** n/a | **Touched Since Prior Audit:** Yes
- **Frontend:** None
- **Backend / Native:** `android/app/src/androidTest/java/com/getcapacitor/myapp/ExampleInstrumentedTest.java`
- **Database Dependencies:** None
- **Known Issues:** None recorded
