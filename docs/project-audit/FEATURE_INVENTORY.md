# Complete Feature Inventory

> **Snapshot:** `2026-12-03T130513Z` · **Revision:** `main@0c0d227` (`v2.6.4`, build `38`)  
> **Audited Features:** `32` features (`F-01`..`F-32`) — inspected across actual React, V5 offline, Firestore, and Android Java sources. Do **not** conflate UI presence with verified multi-device production readiness.

## Status Distribution

- **Implemented & Unit-Tested:** `9`
- **Implemented (Unverified Runtime / Hardware):** `8`
- **Partially Implemented (Architectural / Env Gaps):** `12`
- **Broken:** `2`
- **Deprecated:** `1`

## Master Feature Registry

| ID | Feature | UI | Backend / Storage | Native Android | Offline | Tests | Status |
| :--- | :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| F-01 | Living ASCII / Emoji Portrait Canvas | `PortraitCanvas.jsx` | `portraits.js` + Worker | WebView GPU | Yes | Partial (Worker) | **Implemented** |
| F-02 | Shared Cloud Album & Pinch-Zoom Lightbox | `AlbumView.jsx`, `PinchZoomViewer.jsx` | `portraits` + Cloudinary + `imageCache` | File/Gallery | Cached IDB / Sync queued | None | **Partially Implemented** |
| F-03 | Daily Morning/Evening Photo Check-Ins | `DailyCheckinView.jsx`, `istTime.js` | `dailyCheckins` + `CheckinsRepo` + `SyncEngine` | Camera + Notifications | Full outbox | `agnnu-v5` (Scen. 15) | **Implemented & Unit-Tested** |
| F-04 | Secret Sealed Whisper (Mini Card) | `CoupleSpaceView.jsx` | `coupleSignals` + legacy mirror | `PartnerSyncService` | Dual-path queued | `agnnu-v4` | **Implemented (Dual-Path Debt)** |
| F-05 | Couple Alarm / Buzzer | `CoupleSpaceView.jsx`, `AlarmOverlayModal.jsx`, `alarmAudio.js` | `coupleSignals.activeAlarm` | High-priority notif channel | Online required | None | **Implemented (Unverified Hardware)** |
| F-06 | Moods & Live Touch Pings | `CoupleSpaceView.jsx`, `QuickTraySheet.jsx` | `coupleSignals` + `SyncEngine` (`MOOD_UPDATE`) | Haptics + Vibration | Queued | None | **Implemented (Unverified Runtime)** |
| F-07 | Live Typing Indicator | `typingIndicator.js`, `WhisperChatModal.jsx` | `coupleSignals.typing` | Silent live notification | N/A | None | **Implemented (Unverified Hardware)** |
| F-08 | Live GPS Distance & Maps Deep Link | `App.jsx`, `CoupleSpaceView.jsx` | `coupleSignals.locations` + `SyncEngine` | `LocationManager` FGS | Last cached | None | **Partially Implemented** *(Web closed no BG GPS; Android REST auth gap)* |
| F-09 | Presence & Activity Notifications | `App.jsx`, `notifications.js` | `coupleSignals.presence` | `PartnerSyncService` (4s/12s poll) | Cached last-seen | None | **Partially Implemented** *(Polling instead of FCM; REST no Bearer token)* |
| F-10 | Draggable Dashboard Us Tiles | `CoupleSpaceView.jsx`, `tileOrder.js` | `localStorage` | Touch drag (`Reorder.Group`) | Full | `agnnu-v4` | **Implemented & Unit-Tested** |
| F-11 | Daily IST Prompt & Custom Questions | `CoupleSpaceView.jsx`, `groq.js`, `istTime.js` | `coupleLive.dailyAnswers` (1 MiB growth risk) | Notification triggers | Cached daily line | `agnnu-v4` | **Partially Implemented** |
| F-12 | Shared Bucket List & Love Notes | `CoupleSpaceView.jsx`, `OfflineRepositories.js` | `bucketList`, `loveNotes` + `SyncEngine` | Native SQLite | Tombstones + Conflicts | `agnnu-v4`, `agnnu-v5` | **Implemented & Unit-Tested** |
| F-13 | Special Occasions & Milestone Celebrations | `CoupleSpaceView.jsx`, `istTime.js` | `specialDates` + `SyncEngine` | Local reminder notifications | Outbox | None | **Implemented (Unverified Runtime)** |
| F-14 | Camera & Gallery Capture Modal | `CameraCaptureModal.jsx` | `imageCache.compressImageForCache` | Android Camera perm | Local preview | None | **Implemented (Unverified Hardware)** |
| F-15 | One-Time Secret Code Device Pairing | `IdentityPickerModal.jsx` | `coupleMembers` + `coupleSignals.pairing` | `AgnnuSecurePrefs` | Cached identity (`identityPersistence.js`) | `agnnu-v4` | **Broken Security Scope** *(Anonymous UID self-registration bypasses couple isolation)* |
| F-16 | App Lock (PIN + Biometric/WebAuthn) | `AppLock.jsx`, `appLock.js` | PBKDF2 100k rounds + `appSettings/lock` | `BiometricPrompt` (Strong/Weak) | Full offline | `agnnu-v5` (Scen. 17) | **Implemented & Unit-Tested** |
| F-17 | Mandatory Permissions Gate | `PermissionGateModal.jsx` | `AppPermissionsPlugin.java` (`901 LOC`) | Location / Camera / Notif / Exact Alarm | Offline | None | **Implemented (Unverified Hardware)** |
| F-18 | Theme Tokens & Custom Wallpapers | `ProfileSettingsView.jsx`, `designTokens.js` | `coupleSignals.wallpaper` + `localStorage` | `StatusBar` edge styling | Full | `agnnu-v4` | **Implemented & Unit-Tested** |
| F-19 | Offline Wall & Media Blob Cache | `OfflineModal.jsx`, `imageCache.js` | IndexedDB `living_portrait_cache_v1` | WebView IDB | Offline fallback | None | **Partially Implemented** *(Blob URLs leaked on eviction; modal hides cached album in some paths)* |
| F-20 | Play Store Native Update Modal | `UpdateModal.jsx`, `appUpdater.js` | Play Core `AppUpdateManager` + `appSettings/appRelease` | Immediate/Flexible flow + Worker alerts | Version cached | None | **Partially Implemented** *(Worker REST lacks Bearer token under strict rules)* |
| F-21 | Floating 4-Tab Nav Dock & Quick Tray | `App.jsx`, `QuickTraySheet.jsx` | Local state + `QuickActions` | Capacitor Haptics + Back bridge | Full | None | **Implemented (Unverified Hardware)** |
| F-22 | Legacy GitHub APK Updater Helpers | `appUpdater.js` | GitHub raw/releases JSON | Deprecated by AAB Play path | Offline safe | None | **Deprecated** |
| F-23 | Android Instrumented AppContext Test | `ExampleInstrumentedTest.java` | N/A | Espresso/AndroidJUnit4 | N/A | **Fails** | **Broken** *(Asserts `com.getcapacitor.app` vs `agunnu.vercel.app`)* |
| F-24 | **NEW:** Full Whisper Chat (Retention, Reactions, Replies) | `WhisperChatModal.jsx`, `WhisperProfileSheet.jsx`, `chatPreferences.js` | `conversations/main/messages` + `MessagingEngine` + `AttachmentQueue` | Image upload queue + Haptics + Swipe-to-reply | Full outbox & tombstones | `agnnu-v4`, `agnnu-v5` | **Implemented & Unit-Tested** |
| F-25 | **NEW:** Device-Aware AI Hinglish/English Pushes | `groq.js`, `firestore.js` | `coupleSignals.lastAiPush` & `deviceStatus` | Battery/DND/Network status push | Fallback templates | `agnnu-v4` | **Partially Implemented** *(Groq key compiled client-side unless `/api/groq` configured)* |
| F-26 | **NEW:** Android Home Screen Widget (`4x3`) | Deep links (`MainActivity.java`) | `AgnnuWidgetStore` + `coupleSignals` REST | `AgnnuCoupleWidgetProvider` + Bitmaps | Cached widget prefs | None | **Partially Implemented** *(REST fetch lacks Bearer token under strict rules)* |
| F-27 | **NEW:** In-App Date Picker & Google/ICS Calendar Export | `InAppDatePicker.jsx`, `calendarIntegration.js` | `.ics` generator + Google Calendar URL | Capacitor browser / Calendar intent | Full | `agnnu-v4` | **Implemented & Unit-Tested** |
| F-28 | **NEW:** Study Tab (Subjects, Timer, YouTube Audio, AI Quiz, Streak, Partner Tests) | `StudyTabView.jsx`, `StudyMusicPlayer.jsx`, `StudyHeatmap.jsx`, `PartnerQuizHub.jsx`, `StudyWalkthroughModal.jsx` | `studyStorage.js` + `groq.js` + `studyProgress`/`studyChallenges` | Local study notifications (`5100..5149`) | Local + offline quiz bank | `agnnu-v4` | **Partially Implemented** *(Tasks/logs use raw `localStorage` instead of `LocalDatabase`/`SyncEngine`)* |
| F-29 | **NEW:** V5 LocalDatabase & Persistent SyncEngine | `SyncStatusPill.jsx` (hidden in UI per preference) | `LocalDatabase`, `DexieAdapter`, `SQLiteAdapter`, `SyncEngine`, `SyncQueue`, `AgnnuSyncWorker` | SQLite `kv_records` + WorkManager 15m | Full ACID-like outbox | `agnnu-v5` (13 scenarios) | **Implemented & Unit-Tested** *(Native WorkManager REST sync stubbed/limited)* |
| F-30 | **NEW:** Signed Serverless API Proxy Layer | `cloudinary.js`, `groq.js` | `api/media/sign.js`, `api/media/destroy.js`, `api/groq.js` | Android uses unsigned fallback when no origin configured | Fallback only | None | **Partially Implemented** *(Missing `isCoupleMember` verification in `/api/media/*`)* |
| F-31 | **NEW:** Pre-V5 Data Migration & Seed Tombstones | Transparent boot hook | `LocalDatabase.migrateLegacyLocalStorage`, `deletedSeeds` | One-time native/IDB check | Full | `agnnu-v4`, `agnnu-v5` | **Implemented & Unit-Tested** |
| F-32 | **NEW:** Telemetry & Privacy-Scrubbed Sentry | `monitoring.js`, `useAppStore.js` | `@sentry/react` (`scrubSensitiveEvent`) | None (no native Crashlytics) | Local store only | `agnnu-v4` | **Partially Implemented** *(`VITE_SENTRY_DSN` unset in `.env` & CI)* |
