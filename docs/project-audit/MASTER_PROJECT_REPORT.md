# MASTER PROJECT ENGINEERING & TECHNICAL AUDIT REPORT

> **Audit Snapshot:** `2026-12-03T130513Z` · **Revision:** `main@0c0d227` · **Version:** `v2.6.4` (Android `agunnu.vercel.app`, build `38`)  
> **Prior Baseline Compared Against:** `2026-12-02T161004Z` (`main@5588eea`, `v2.4.0` build `22`)  
> **Scope:** Independent source verification across React/Vite frontend, V5 Offline Sync Engine, Cloud Firestore rules/queries, Vercel serverless `/api`, and Capacitor 9 Android Java plugins.

---

## 1. Executive Summary & Classification Ledger

Agnnu has undergone **18 major feature and architecture commits** since the previous `5588eea` audit (+9,779 LOC net in scanner metrics; actual inspected `src/` = 29,859 LOC across 87 modules + `android/app/src/main/java` = 3,382 LOC across 8 Java classes + 5 Vite/release/test scripts). While offline-first messaging (`LocalDatabase`, `SyncEngine`, `AgnnuSqlitePlugin`, `WorkManager`), Play Store in-app updates, home-screen widgets, and the Study tab (`v2.6.0–v2.6.4`) were added, direct code inspection refutes several overly optimistic automated claims in earlier `project-intelligence` snapshots.

### Verification Status Taxonomy

1. **Verified Current Implementation:**
   - **Frontend (`src/`):** React `19.3.1`, Vite `8.0.3`, Tailwind CSS `4.2.2`, Framer Motion `12.38.0`, Zustand `5.1.0`, Dexie `4.4.7`, Capacitor `9.0.0`, Sentry `@sentry/react` `11.22.0`, dedicated Web Worker `portraitWorker.js`.
   - **V5 Offline-First Core (`src/services/offline/`):** SQLite on Android (`AgnnuSqlitePlugin.java`) + IndexedDB on Web (`DexieAdapter.js`) unified behind `LocalDatabase`, `SyncQueue`, `RetryManager`, `SyncEngine`, `ConflictResolver`, `AttachmentQueue`, and `MessagingEngine`.
   - **Automated App Tests (`npm test`):** **`35` passed, `0` failed, `0` skipped** (`project-intelligence.test.mjs`: 5, `agnnu-v4.test.mjs`: 17, `agnnu-v5.test.mjs`: 13).
   - **Production Build & Android Package:** `npm run build` compiled `29` assets (`1,994.95 kB` raw dist assets); Android signed `release/agnnu-v2.6.4-play.aab` (`4.1M`, build `38`, R8 minification + resource shrinking enabled).
   - **Android Native Features:** `AgnnuCoupleWidgetProvider`, `AgnnuSecurePrefs` (`EncryptedSharedPreferences`), `AgnnuSqlitePlugin`, `AgnnuSyncWorker` (WorkManager 15m periodic + release update check), `MainActivity` (Edge-to-Edge, Play `AppUpdateManager`, high refresh rate).

2. **Previously Documented Claims Refuted / Corrected:**
   - **Automated `RM-D1` (FCM Push) Marked `COMPLETED` — FALSE:** `android/app/google-services.json` does **not** exist, `firebase-messaging` is **not** in `android/app/build.gradle`, and `PartnerSyncService.java` still executes REST `GET` polling (`4s` interactive / `12s` background).
   - **Automated `test-collector.mjs` Claimed `"0 JS app tests"` — FALSE:** Only scanned `project-intelligence.test.mjs`, ignoring `scripts/agnnu-v4.test.mjs` and `scripts/agnnu-v5.test.mjs` (`30` app tests).
   - **Automated `readiness-engine` Claimed `"Zero crash reporting"` & `"11 open allow read, write: if true blocks"` — STALE:** `@sentry/react` is integrated (`src/utils/monitoring.js`), and `firestore.rules` was updated to require `isCoupleMember()`. However, deep manual review uncovered critical gaps in both (details below).

3. **Newly Implemented Since `5588eea`:**
   - V5 SQLite/Dexie offline engine + `SyncEngine` + `MessagingEngine` (`conversations/{id}/messages`, `deliveryReceipts`, `attachments`).
   - Vercel signed media endpoints (`api/media/sign.js`, `api/media/destroy.js`) & `api/groq.js` proxy.
   - Android `4x3` Home Widget (`AgnnuCoupleWidgetProvider` + `AgnnuWidgetStore`) displaying album thumbnail, whispers, status, and deep-linked quick actions.
   - Full Whisper Chat (`WhisperChatModal`), retention settings (`WhisperProfileSheet`), reactions, replies, AI Hinglish/English device-aware push notifications (`groq.js`), In-App Date Picker + Google/ICS Calendar export.
   - Entire **Study Tab (`v2.6.0–v2.6.4`)**: Personal `B.Tech` (`Anuj`) / `Commerce` (`Anvesha`) subjects, Focus Timer, audio-only YouTube player, Groq difficulty-calibrated MCQs, LeetCode-style green streak heatmap (`StudyHeatmap`), shared partner tests & scoreboards (`PartnerQuizHub`), and portal-layered one-time `StudyWalkthroughModal`.

4. **Partially Implemented Functionality:**
   - **Sentry Crash Telemetry:** Client code exists in `src/utils/monitoring.js`, but `VITE_SENTRY_DSN` is **not** configured in `.env` or `.github/workflows/ci-release.yml` (runtime no-op), and no native Android Crashlytics exists.
   - **Cloudinary Signed Uploads:** `api/media/sign.js` works only with an HTTPS API origin and fails to verify `isCoupleMember()`; native Android falls back to unsigned `VITE_CLOUDINARY_UPLOAD_PRESET`.
   - **Study Tab Offline Sync:** Uses per-user `localStorage` (`agnnu_study_data_v1_*`) + direct Firestore `studyProgress`/`studyChallenges` writes rather than `LocalDatabase`/`SyncEngine` outbox.
   - **Partner Notifications & Sync:** Uses 4s/12s foreground polling instead of FCM; Web PWA gets no background updates when closed.

5. **Broken Functionality:**
   - **Firestore Couple Isolation Bypass (`firestore.rules:23-31`):** Any anonymous Firebase user can self-register into `/coupleMembers/{uid}` and pass `isCoupleMember()`.
   - **Android REST Authentication Mismatch (`PartnerSyncService.java`, `AgnnuSyncWorker.java`):** REST calls send only `X-Goog-Api-Key` with zero `Authorization: Bearer <idToken>`, which fails (`403`) whenever strict `firestore.rules` are enforced in production.
   - **Android Instrumented Test (`ExampleInstrumentedTest.java:24`):** Asserts `com.getcapacitor.app` instead of `agunnu.vercel.app`.

6. **Unverified (`UNKNOWN`):**
   - Live Cloud Firestore Console rules deployment & GCP backup schedule.
   - Actual Android hardware Perfetto / 60+ FPS measurements and battery drain telemetry.
   - Multi-device concurrent E2E test execution on physical Android devices across airplane mode/reboot.

---

## 2. Historical Delta (`2026-12-02T161004Z` → `2026-12-03T130513Z`)

| Dimension | Previous Snapshot (`5588eea`) | Current Verified State (`0c0d227`) | Delta |
| :--- | :--- | :--- | :--- |
| App Version / Build | `v2.4.0` / `22` *(audit predated v5 commit)* | `v2.6.4` / `38` | `+14` builds, `18` commits |
| Source Footprint (`src/`) | ~21k LOC (`74` JS/JSX) | `29,859` LOC (`87` files in `src/`) | `+35` files added |
| Android Java Classes | `3` classes (`AppPermissions`, `MainActivity`, `PartnerSyncService`) | `8` classes (`3,382` LOC) | `+5` native classes |
| JS Automated Tests | `0` app tests (`5` intelligence self-tests) | **`35` passing tests** (`5` + `17` + `13`) | `+30` app & sync tests |
| Vite Production Output | `27` assets (`1,765 kB`) | `29` assets (`1,994.95 kB`) | `+230 kB` |
| Monolithic Files >1.5k LOC | `App.jsx`, `CoupleSpaceView.jsx` | `CoupleSpaceView` (`3171`), `App` (`3102`), `firestore` (`1813`), `StudyTabView` (`1585`) | Grown cleanly in Study, monoliths still unsplit |
| True Production Verdict | Conditional Beta (`50.5%` heuristic) | **Conditional Internal Testing / Blocked Public Release** | Security & native polling blockers remain |

---

## 3. Top Engineering Findings (Prioritized)

| Severity | Finding | Evidence | Impact |
| :---: | :--- | :--- | :--- |
| **CRITICAL** | Anonymous self-registration bypasses `firestore.rules` | `firestore.rules:23-31`, `src/services/auth.js:119` | Anyone with Firebase API key can claim couple role and read/write private couple data |
| **HIGH** | Android Java background REST sends no Firebase ID Token | `PartnerSyncService.java:552`, `AgnnuSyncWorker.java:116` | Fails silently (`403`) once deployed `firestore.rules` require auth |
| **HIGH** | Polling every 4s/12s instead of FCM Push (`google-services.json` absent) | `PartnerSyncService.java:122`, `android/app/build.gradle:72` | High battery drain + up to `21.6k` unnecessary Firestore reads/day |
| **HIGH** | Client-side `VITE_GROQ_API_KEY` + unsigned Cloudinary fallback on Android | `.env`, `src/services/cloudinary.js:51`, `api/media/sign.js` | Exposed API quota in APK; unsigned uploads bypass token verification |
| **HIGH** | Monolithic root & screen components trigger broad React re-renders | `src/App.jsx` (`3102` LOC), `src/components/CoupleSpaceView.jsx` (`3171` LOC) | Lag/jank on Android WebView mid-tier devices |
| **MEDIUM** | Duplicate icon bundles (`lucide-react` 1 import + Phosphor) & `npm audit` `5` high CVEs | `Dialog.jsx:4`, `dist/assets/vendor-icons` (`212K`) | Unnecessary bundle bloat + vulnerable `tar` / `@grpc/grpc-js` trees |
| **MEDIUM** | Unbounded collection listeners & Blob URL leaks | `firestore.js:240,1386,1513`, `imageCache.js:49` | Memory growth over multi-month use |

---

## 4. Complete Drill-Down Report Suite (17 Verified Documents)

- **Core Engineering:** [ARCHITECTURE.md](./ARCHITECTURE.md) · [TECHNOLOGY_STACK.md](./TECHNOLOGY_STACK.md) · [FEATURE_INVENTORY.md](./FEATURE_INVENTORY.md) · [TECHNICAL_DEBT.md](./TECHNICAL_DEBT.md)
- **Data, APIs & Offline:** [DATABASE_DOCUMENTATION.md](./DATABASE_DOCUMENTATION.md) · [API_DOCUMENTATION.md](./API_DOCUMENTATION.md) · [OFFLINE_ONLINE_ARCHITECTURE.md](./OFFLINE_ONLINE_ARCHITECTURE.md)
- **Performance, Mobile & Design:** [PERFORMANCE_REPORT.md](./PERFORMANCE_REPORT.md) · [ANDROID_OPTIMIZATION.md](./ANDROID_OPTIMIZATION.md) · [UI_UX_AUDIT.md](./UI_UX_AUDIT.md)
- **Security, Quality & Release:** [SECURITY_AUDIT.md](./SECURITY_AUDIT.md) · [TESTING_REPORT.md](./TESTING_REPORT.md) · [DEPLOYMENT_DOCUMENTATION.md](./DEPLOYMENT_DOCUMENTATION.md) · [PRODUCTION_READINESS.md](./PRODUCTION_READINESS.md)
- **Planning & History:** [DEVELOPMENT_ROADMAP.md](./DEVELOPMENT_ROADMAP.md) · [CHANGELOG.md](./CHANGELOG.md)
