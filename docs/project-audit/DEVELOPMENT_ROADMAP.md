# Dependency-Aware Engineering Development Roadmap

> **Snapshot:** `2026-12-03T130513Z` · **Revision:** `main@0c0d227` (`v2.6.4`, build `38`)  
> **Workflow Rule:** Establish baseline benchmarks and critical stability fixes first; do **not** refactor blindly without verification gates.

---

## PHASE A — Critical Stability, Auth & Data Integrity (Release Blockers)

### Task A1: Lock Down `coupleMembers` Registration & Deploy Verified Rules
- **Priority:** `P0` | **Complexity:** `High` | **Dependencies:** None
- **Affected Files:** `firestore.rules`, `src/services/auth.js`, `src/services/firestore.js`, `src/components/IdentityPickerModal.jsx`, `api/pair.js` *(new)*
- **Acceptance Criteria:** Remove client `allow create, update` on `/coupleMembers/{uid}`; move initial pairing/claim verification to a Firebase Auth + Admin SDK endpoint (`/api/pair`) enforcing single-use 15-min pairing code & strict `max 2` member slots, OR hardcode verified non-anonymous Firebase UID allowlist for private single-couple mode. Verify live Firestore Console deployment.
- **Verification Method:** Firebase Local Emulator rules unit test proving unauthorized anonymous UID receives `PERMISSION_DENIED` on `/coupleMembers`, `/conversations`, and `/appSettings`.

### Task A2: Fix Android Native Authentication & Signed Endpoints
- **Priority:** `P0` | **Complexity:** `High` | **Dependencies:** `A1`
- **Affected Files:** `android/app/src/main/java/com/anvesha/iloveyou/{AppPermissionsPlugin,PartnerSyncService,AgnnuSyncWorker,AgnnuWidgetStore}.java`, `api/groq.js`, `api/media/{sign,destroy}.js`, `src/services/cloudinary.js`
- **Acceptance Criteria:** Persist refreshable Firebase Auth ID/refresh token in `AgnnuSecurePrefs` and pass `Authorization: Bearer <idToken>` on Android REST calls; verify `/coupleMembers/{uid}` inside `/api/groq` and `/api/media/*`; remove `VITE_GROQ_API_KEY` from client APK bundle (`VITE_GROQ_PROXY_URL` HTTPS endpoint); configure absolute `VITE_MEDIA_SIGN_URL` for native signed Cloudinary uploads.
- **Verification Method:** Test `PartnerSyncService` & `AgnnuWidgetStore` against strict Emulator rules cleanly (`200 OK` authorized, `401/403` without token).

### Task A3: Repair Broken Android Tests & Intelligence `test-collector`
- **Priority:** `P1` | **Complexity:** `Low` | **Dependencies:** None
- **Affected Files:** `android/app/src/androidTest/java/com/getcapacitor/myapp/ExampleInstrumentedTest.java`, `project-intelligence/collectors/test-collector.mjs`, `package.json`
- **Acceptance Criteria:** Update `ExampleInstrumentedTest` expected package to `"agunnu.vercel.app"`; update `test-collector.mjs` to execute `npm test` (`35` tests across all suites) instead of ignoring `agnnu-v4/v5`; add real JUnit unit tests for `AgnnuSqlitePlugin` & `AgnnuWidgetStore` helpers; resolve `npm audit` `5` high CVEs cleanly (`firebase` / `@capacitor/cli` updates).
- **Verification Method:** `npm test`, `npm audit`, `./gradlew testDebugUnitTest`, and `npm run intelligence:all` show zero broken targets.

---

## PHASE B — Performance & React/Canvas Optimization (Measure First!)

### Task B1: Capture Physical Device Perfetto & WebView Baseline
- **Priority:** `P0` | **Complexity:** `Medium` | **Dependencies:** None
- **Affected Files:** `src/utils/monitoring.js`, `android/` profiling trace docs
- **Acceptance Criteria:** Capture cold startup `bootMs`, 95th percentile scroll frame timings (`Us`, `Album`, `Study`, `WhisperChat`), and 12h `PartnerSyncService` battery drain via Android Studio Profiler + Perfetto + Chrome DevTools before modifying UI trees.
- **Verification Method:** Recorded baseline numbers documented in `PERFORMANCE_REPORT.md`.

### Task B2: Decompose Monoliths & Isolate 1s/30s Re-Render Hotspots
- **Priority:** `P1` | **Complexity:** `High` | **Dependencies:** `B1`
- **Affected Files:** `src/App.jsx` (`3102` LOC), `src/components/CoupleSpaceView.jsx` (`3171` LOC), `src/components/StudyTabView.jsx` (`1585` LOC), `src/store/useAppStore.js`
- **Acceptance Criteria:** Extract `App.jsx` concerns into domain hooks (`useCoupleSync`, `usePresenceHeartbeat`, `useAppLockLifecycle`, `useUpdateChecker`); split `CoupleSpaceView` cards into `React.memo`-wrapped leaf cards subscribing selectively to Zustand/slice props; isolate `StudyTabView` 1-second timer tick inside a leaf `<FocusTimerCard />` so parent cards do zero work per tick.
- **Verification Method:** React DevTools Profiler commit count drops measurably on timer ticks & typing events (`60+ FPS` trace verified).

### Task B3: Eliminate Redundant Deps, Blur Stacks, Memory Leaks & Unbounded Queries
- **Priority:** `P1` | **Complexity:** `Medium` | **Dependencies:** `B1`
- **Affected Files:** `package.json`, `src/components/ui/Dialog.jsx`, `src/App.jsx`, `src/components/AlbumView.jsx`, `src/utils/imageCache.js`, `src/components/PortraitCanvas.jsx`, `src/services/firestore.js`
- **Acceptance Criteria:** Remove `lucide-react` (swap `AlertTriangle` in `Dialog.jsx` to Phosphor `Warning`) and `@tanstack/react-query` (`QueryClientProvider` for 1 query); strip stacked `backdrop-blur-xl` overlays on mobile WebView shells; revoke evicted `ObjectURL`s in `imageCache.js` (`URL.revokeObjectURL`); cap `PortraitCanvas` idle FPS cleanly & LRU-bound `tintedHeartSprites`; add `limit(100)` + pagination on `portraits`, `loveNotes`, `bucketList`, and move `dailyCheckins` streak summary so streaks >30 days work accurately; use Cloudinary thumbnail transforms (`w_400,c_fill,q_auto,f_auto`) in album grids.
- **Verification Method:** Bundle size delta (`vendor-icons` + `index` reduction), `npm test`, and Perfetto heap/frame comparison vs `B1`.

---

## PHASE C — Offline-First Consolidation & Real-Time FCM Push

### Task C1: Replace Android 4s/12s REST Polling with Event-Driven FCM Push
- **Priority:** `P0` | **Complexity:** `High` | **Dependencies:** `A1`, `A2`
- **Affected Files:** `android/app/google-services.json`, `android/app/build.gradle`, `android/app/src/main/java/.../AgnnuFirebaseMessagingService.java` *(new)*, `PartnerSyncService.java`, Cloud Function / serverless FCM dispatch
- **Acceptance Criteria:** Add `firebase-messaging` + `AgnnuFirebaseMessagingService`; dispatch targeted high-priority data FCM messages on new whispers, alarms, photos, pings, and study challenges; retire continuous 4s/12s background HTTP polling loop cleanly (keep foreground FGS strictly optional while location-sharing is actively enabled by user).
- **Verification Method:** Two-device kill-app delivery latency test (`< 3s` wake delivery) + 12h Android Battery Historian drain comparison.

### Task C2: Consolidate Study Tab & Legacy Dual-Writes onto V5 `LocalDatabase` + `SyncEngine`
- **Priority:** `P1` | **Complexity:** `Medium` | **Dependencies:** `A2`
- **Affected Files:** `src/utils/studyStorage.js`, `src/services/offline/Schema.js`, `src/services/offline/SyncEngine.js`, `src/services/firestore.js`, `android/app/.../AgnnuSyncWorker.java`
- **Acceptance Criteria:** Migrate Study tasks/reminders/logs into V5 `LocalDatabase` + `SyncEngine` outbox; retire `mirrorSignalToLegacy` dual writes once clients run >= `v2.7.0` (`dailyAnswers` moved out of `coupleLive` into `/dailyAnswers/{dateKey}`); move `AgnnuSqlitePlugin` `queryRecords`/`bulkPut` off Capacitor plugin handler thread onto `ExecutorService`; enable `AgnnuSyncWorker` to flush pending `syncQueue` items natively when offline changes occur right before process death.
- **Verification Method:** Offline compose -> kill app -> reboot device -> reconnect two-device sync proof.

---

## PHASE D — Premium Lovora-Inspired UI/UX Standardization

### Task D1: Portal Modal Standardization & Screen Polish
- **Priority:** `P2` | **Complexity:** `Medium` | **Dependencies:** `B2`
- **Affected Files:** `src/components/WhisperChatModal.jsx`, `src/components/CoupleSpaceView.jsx`, `src/components/DailyCheckinView.jsx`, `src/components/AlbumView.jsx`, `src/components/ProfileSettingsView.jsx`, `src/components/QuickTraySheet.jsx`
- **Acceptance Criteria:** Standardize every sheet/dialog on `createPortal(..., document.body)` + dim-only backdrops; virtualize long message lists in `WhisperChatModal` with clean single/double/blue delivery/read ticks; add offline browsable cached Album gallery from IndexedDB `mediaBlobs` without hidden offline walls; organize `ProfileSettingsView` into crisp editorial sections; group `CoupleSpaceView` density cleanly.
- **Verification Method:** Responsive audit on 360px/412px Android screens in light, dark, and romance themes.

---

## PHASE E — Advanced Gestures & Tactile Interactions

### Task E1: Shared-Element Transitions, Spring Gestures & Haptic Choreography
- **Priority:** `P2` | **Complexity:** `Medium` | **Dependencies:** `D1`
- **Affected Files:** `src/components/AlbumView.jsx`, `src/components/gestures/PinchZoomViewer.jsx`, `src/components/WhisperChatModal.jsx`, `src/components/DailyCheckinView.jsx`, `src/utils/haptics.js`
- **Acceptance Criteria:** Add shared-element photo expansion (`layoutId`) into `PinchZoomViewer`; swipe-right-to-reply spring snap + haptic detent in `WhisperChatModal`; interactive dual-card reveal flip when both partners complete daily check-in; verify all interactions respect `prefers-reduced-motion` and Android edge-to-edge swipe back.
- **Verification Method:** Touch gesture verification across Android WebView (`60+ FPS` trace with zero scroll-lock conflicts).

---

## PHASE F — Production Excellence, Telemetry & Play Store Release

### Task F1: CI Quality Gates, Live Crash Telemetry, E2E Suite & Play Store Readiness
- **Priority:** `P1` | **Complexity:** `Medium` | **Dependencies:** `A1`, `A2`, `A3`, `B3`, `C1`
- **Affected Files:** `.github/workflows/ci-release.yml`, `package.json`, `.env.example`, `src/utils/monitoring.js`, `firestore.rules`, `public/` media migration
- **Acceptance Criteria:** Add `eslint` + Vite + `npm test` + Android JUnit + Firebase Emulator rule tests to CI; configure `VITE_SENTRY_DSN` + Android Crashlytics; move `5` personal portraits out of `public/`; verify two-device E2E Playwright/Appium matrix (airplane mode, reconnect, concurrent love notes, failed media retry).
- **Verification Method:** Green CI pipeline, live Sentry test event received (scrubbed of PII), and verified Play Console internal/closed track checklist.

---

## Stage 9 — Ready-to-Use Execution Prompts per Phase

- **Prompt for Phase A (Critical Stability & Auth):**  
  *"Implement Phase A (`A1`, `A2`, `A3`) of `docs/project-audit/DEVELOPMENT_ROADMAP.md`: secure `firestore.rules` `/coupleMembers/{uid}` via server-verified pairing endpoint or allowlisted Auth UIDs, persist & refresh Firebase Auth ID tokens in `AgnnuSecurePrefs` for `PartnerSyncService`/`AgnnuSyncWorker`/`AgnnuWidgetStore`, move Groq calls behind authenticated `/api/groq`, verify `/coupleMembers/{uid}` in `/api/media/*`, fix `ExampleInstrumentedTest.java` (`agunnu.vercel.app`), update `test-collector.mjs` to execute all 35+ `npm test` assertions, and test against Firebase Emulator + Android unit tests."*
- **Prompt for Phase B (Performance Transformation):**  
  *"Execute Phase B (`B1`–`B3`): first record baseline startup/render metrics, then decompose `App.jsx` and `CoupleSpaceView.jsx` into memoized domain hooks/cards, isolate `StudyTabView`'s 1s timer tick into a leaf component, remove `lucide-react` & `@tanstack/react-query`, eliminate stacked WebView `backdrop-blur-xl` layers, fix `imageCache.js` `ObjectURL` leaks, bound Firestore listeners, add Cloudinary thumbnail sizing, and verify bundle + render gains with tests and metrics."*
- **Prompt for Phase C (FCM Push & V5 Consolidation):**  
  *"Execute Phase C (`C1`–`C2`): configure FCM (`google-services.json`, `firebase-messaging`, `AgnnuFirebaseMessagingService`) to retire 4s/12s REST polling in `PartnerSyncService`, move `StudyTabView` data onto V5 `LocalDatabase`/`SyncEngine`, push SQLite `AgnnuSqlitePlugin` operations onto an `ExecutorService`, and add headless offline flush in `AgnnuSyncWorker`."*
