# Technical Debt Register

> **Snapshot:** `2026-12-03T130513Z` · **Revision:** `main@0c0d227` (`v2.6.4`, build `38`)  
> **Tracked Verified Debt Items:** `16` (`SEC`, `ARCH`, `PERF`, `OFFLINE`, `ANDROID`, `QA`).

| ID | Severity | Area | Summary & Exact Location | Impact |
| :--- | :---: | :--- | :--- | :--- |
| `DEBT-01` | **CRITICAL** | Security / Auth | `firestore.rules:23-31` allows any anonymous Firebase UID to create a `/coupleMembers/{uid}` record with `'anuj'`/`'anvesha'` role. | Bypasses entire `isCoupleMember()` rule protection. |
| `DEBT-02` | **HIGH** | Android / Auth | `PartnerSyncService.java`, `AgnnuSyncWorker.java`, `AgnnuWidgetStore.java` call Firestore REST with only `X-Goog-Api-Key` (no Firebase Bearer ID Token). | Native background sync, widget & release checks break (`403`) under strict rules. |
| `DEBT-03` | **HIGH** | Android / Perf | `PartnerSyncService.java:122` polls REST every `4s` interactive / `12s` background instead of FCM push (`google-services.json` absent). | High battery drain + ~`7.2k–21.6k` Firestore reads/day. |
| `DEBT-04` | **HIGH** | Security / API | `.env` sets `VITE_GROQ_API_KEY` client-side (embedded in JS bundle); `api/groq.js` has no auth check; native Cloudinary falls back to unsigned `UPLOAD_PRESET`. | API key extraction from APK + unverified uploads/AI calls. |
| `DEBT-05` | **HIGH** | Architecture | `App.jsx` (`3,102 LOC`), `CoupleSpaceView.jsx` (`3,171 LOC`), `firestore.js` (`1,813 LOC`), `StudyTabView.jsx` (`1,585 LOC`). | Cascading re-renders (e.g., 1s timer ticks), high cognitive complexity, merge conflicts. |
| `DEBT-06` | **HIGH** | Security / Deps | `npm audit --json` reports `5` high CVEs (`@firebase/firestore`, `@firebase/firestore-compat`, `@grpc/grpc-js`, `firebase`, `tar`). | Supply-chain & transport CVE exposure. |
| `DEBT-07` | **MEDIUM** | Bundle / Deps | `lucide-react` (`Dialog.jsx:4` single icon) + `@tanstack/react-query` (`App.jsx:1324` single query) add bloat alongside Phosphor + Zustand + Firestore SDK. | Inflates `vendor-icons` (`212K`) & main JS parse cost. |
| `DEBT-08` | **MEDIUM** | Perf / GPU | `App.jsx:2439–2999` (`10` `backdrop-blur-*` nodes) + `AlbumView.jsx` (`3` blurred chips) stack compositing passes on Android WebView. | Frame drops scrolling glass overlays on mid-tier Android GPUs. |
| `DEBT-09` | **MEDIUM** | Perf / DB | Unbounded Firestore queries in `firestore.js:240,1386,1513,1598`; `dailyCheckins` streak hard-capped at `limit(30)`; `coupleLive.dailyAnswers` grows unbounded toward `1 MiB`. | Slow cold reads + broken >30d streak + future doc size cap. |
| `DEBT-10` | **MEDIUM** | Sync / Architecture | `mirrorSignalToLegacy` writes twice to `coupleSignals` + `coupleLive`; `StudyTabView` stores tasks/reminders/logs in `localStorage` rather than `LocalDatabase`/`SyncEngine`. | Double Firestore writes + fragmented offline persistence. |
| `DEBT-11` | **MEDIUM** | Security / Assets | `5` personal portrait JPEGs (`~568 KB`) bundled under `public/` reachable without authentication; `/api/media/*` checks UID only, not couple membership. | Static personal media exposed publicly on deploy/extract. |
| `DEBT-12` | **MEDIUM** | Observability | `@sentry/react` configured in `monitoring.js` cleanly, **but** `VITE_SENTRY_DSN` is unset (`no-op`), and zero native Crashlytics SDK exists. | Zero remote crash visibility in web or Java crashes. |
| `DEBT-13` | **LOW** | Perf / Memory | `blobUrlCache` in `imageCache.js` never calls `URL.revokeObjectURL()` on evicted blobs; `PortraitCanvas` `tintedHeartSprites` Map unbounded. | Long-session memory growth on mobile WebView. |
| `DEBT-14` | **MEDIUM** | Testing / Android | `ExampleInstrumentedTest.java:24` fails (`com.getcapacitor.app` vs `agunnu.vercel.app`); `ExampleUnitTest` is trivial `2+2`; `test-collector.mjs` ignores `agnnu-v4/v5` (`30` tests). | Broken Android test target + inaccurate intelligence report numbers. |
| `DEBT-15` | **MEDIUM** | Offline Native | `AgnnuSyncWorker.doWork()` only checks `appRelease`/widget and does not drain SQLite `syncQueue` when JS WebView is killed; `AgnnuSqlitePlugin` filters rows linearly in Java. | Killed-app outbox waits for next UI launch to drain. |
| `DEBT-16` | **LOW** | UX / Hygiene | Unused `moveTileBy` / `swapTiles` in `tileOrder.js`; Whisper list renders all retained items without virtualization. | Dead utility code + jank when chat history grows. |
