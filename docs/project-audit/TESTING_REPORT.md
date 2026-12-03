# Testing, Build & Verification Report

> **Snapshot:** `2026-12-03T130513Z` · **Revision:** `main@0c0d227` (`v2.6.4`, build `38`)  
> **Critical Correction:** Prior automated reports (`project-intelligence`) stated *"0 JS app tests"* due to a bug in `project-intelligence/collectors/test-collector.mjs` (which only ran `project-intelligence.test.mjs`). Direct execution of `npm test` confirms **`35` real automated JS tests** passing cleanly.

---

## 1. Executed Test & Build Ledger (Verified at `main@0c0d227`)

| Check / Command | Status | Scope & Observed Counts | Duration | Real Coverage Assessment |
| :--- | :---: | :--- | :---: | :--- |
| **`npm test`** (`node --test ...`) | **PASS** | **`35` passed, `0` failed, `0` skipped** | `815ms` | Covers: `project-intelligence` (`5`), V4 UI/store/sync/Study (`17`), V5 offline engine/SQLite/conflicts (`13`) |
| **`npm run build`** (`vite build`) | **PASS** | `29` bundled assets (`1,994.95 kB` total) | `57.1s` | Zero warnings/errors; generated `dist/` & `public/version.json` |
| **Android `bundleRelease` (`v2.6.4`, build `38`)** | **PASS** | Signed `release/agnnu-v2.6.4-play.aab` (`4.1M`) | `90s` | Compiles Java native plugins + R8 shrinking cleanly |
| **Android `testDebugUnitTest`** | **STUB ONLY** | `1` trivial `2 + 2 == 4` (`ExampleUnitTest.java`) | `~7s` | Zero real unit coverage of `PartnerSyncService`, `AgnnuSqlitePlugin`, `AgnnuWidgetStore`, `AgnnuSyncWorker` |
| **Android `ExampleInstrumentedTest.java`** | **BROKEN** | Line 24: `assertEquals("com.getcapacitor.app", ...)` | — | Fails against real `applicationId "agunnu.vercel.app"` |
| **Automated `test-collector.mjs`** | **BUGGY** | Reports `0 app JS tests` (`6/6 pass, 1 fail`) | — | Hardcoded to run only `project-intelligence.test.mjs`; skips `agnnu-v4.test.mjs` & `agnnu-v5.test.mjs` |
| **ESLint / Typecheck** | **MISSING** | Scripts absent from `package.json` | — | No static type checking or lint gate in CI |
| **Browser/Device E2E (Playwright / Two-Device Hardware)** | **NOT RUN (`UNKNOWN`)** | Zero automated E2E or two-device network-flap tests | — | All runtime DOM/gesture/WebView/two-phone claims remain unverified automatically |

---

## 2. Actual Suite Inventory (`35` Passing Node Tests)

1. **`project-intelligence/scripts/project-intelligence.test.mjs` (`5` tests):** Redaction, security status transitions (`OPEN -> FIXED -> REOPENED`), readiness `UNKNOWN != PASS`, snapshot delta comparison, schema validator.
2. **`scripts/agnnu-v4.test.mjs` (`17` tests):** Design tokens, `mergeCoupleState`, cookie+localStorage identity persistence, `tileOrder`, Zustand store telemetry, `deleteBucketItem` seed tombstones, `songOfTheDay`, cached Groq hero lines, `deviceStatus` merge, custom moods/notes, 24h `whisperHistory` merge, dual-author `loveNotes`, chat retention/reactions, Hinglish/English flirt notification triggers, Google/ICS calendar integration, Study stats/YouTube parsing/offline quiz/heatmap/`B.Tech` vs `Commerce` recommendations/shared challenges/per-user starter isolation & walkthrough persistence.
3. **`scripts/agnnu-v5.test.mjs` (`13` tests):** Online/offline message send queues, restart recovery, immutable ID deduplication, `LoveNotes` conflict branch preservation, offline photo attachment upload + retry backoff + SHA-256 dedupe, `IN_FLIGHT` crash reboot recovery, `DELIVERED`/`READ` receipts + edit + tombstone delete, offline bucket merge + tombstones, IST daily check-in duplicate guard, pre-V5 migration idempotency, PBKDF2 `AppLock` + `firestore.rules` auth check, WorkManager/SQLite/EncryptedPrefs checks, offline reactions/reply/retention sync ops.

---

## 3. Quality Gaps & Testing Blind Spots

- **Mocked JS Environment in `agnnu-v4/v5` Tests:** Offline V5 scenarios validate JS state machine logic cleanly using mock storage/executors, **not** live Firebase Firestore emulator, live Android `AgnnuSqlitePlugin`, or real Chrome/Android WebView DOM events.
- **Zero Component UI Rendering Tests:** `React Testing Library` / `Playwright` are absent — regressions like the `DownloadSimple` missing import crash in `v2.4.4` or bottom-nav covering `StudyWalkthroughModal` in `v2.6.3` are caught manually on device rather than in CI.
- **Two-Device Conflict & Offline Stress Suite Missing:** Airplane-mode -> process-kill -> device-reboot -> reconnect race testing must be formalized with Firebase Local Emulator + Android `adb` instrumentation.
