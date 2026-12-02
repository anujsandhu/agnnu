# Agnnu V5 — Verification & Testing Report

---

## 1. Automated Unit & Integration Suite (`npm test`)

Command executed:

```bash
node --test project-intelligence/scripts/project-intelligence.test.mjs scripts/agnnu-v4.test.mjs scripts/agnnu-v5.test.mjs
```

### Coverage Breakdown (30 Tests Total)
- **Project Intelligence Suite (`project-intelligence.test.mjs` — 5 tests):** Redaction, security status transitions (`OPEN -> FIXED -> REOPENED`), readiness evaluation, snapshot comparison deltas, snapshot schema validation.
- **Agnnu V4 Core Suite (`agnnu-v4.test.mjs` — 13 tests):** Design tokens, `mergeCoupleState`, identity persistence & device binding, tile normalization, Zustand telemetry, bucket tombstone deletion, song of the day, daily hero line caching, partner deviceStatus, custom moods/quick notes, whisper history merging, 24h whisper persistence, simultaneous dual love notes.
- **Agnnu V5 Offline & Security Suite (`agnnu-v5.test.mjs` — 12 test blocks covering Scenarios 1–20):**
  - Scenario 1: Online message send persists locally, syncs via `SyncEngine`, clears queue.
  - Scenarios 2–4: Offline message creation survives restart (`MemoryDatabaseAdapter`) and auto-delivers on reconnect.
  - Scenario 5: Duplicate operation prevention keeps single immutable message.
  - Scenario 6: Simultaneous offline Love Note editing detects conflict, preserves `conflictBranch`, writes conflict audit entry.
  - Scenarios 7, 8, 20: Offline photo upload, transient 503 failure with `RETRY_WAIT` backoff (`calculateBackoffMs`), dependency-ordered `MEMORY_CREATE` retry without duplicate Cloudinary re-upload.
  - Scenarios 9–10: `IN_FLIGHT` crash recovery (`SyncQueue.recoverInterrupted()`) across simulated reboot.
  - Scenarios 12–13: Incoming partner messages, separate `DELIVERED`/`READ` receipts, message edit & soft-delete tombstones.
  - Scenario 14: Offline Bucket List field-level merge (`title`/`done`/`category`) and tombstone resurrection guard.
  - Scenario 15: Daily check-in IST composite identity and duplicate submission guard offline.
  - Scenario 16: One-time idempotent migration from legacy `localStorage` snapshots.
  - Scenarios 17–18: WebCrypto `PBKDF2` `AppLock` PIN rejection/verification and `firestore.rules` unauthenticated write blocking.
  - Scenarios 11, 19: Android WorkManager/SQLite/EncryptedPrefs wiring and `SyncStatusManager` telemetry transitions.

---

## 2. Security & Project Intelligence Audit (`npm run intelligence:audit`)

Observed run (`Snapshot 2026-12-02T161004Z`):
- **Readiness:** `50.5%` (`90%` verified) — Conditional Beta (`+24%` score improvement over prior baseline).
- **Codebase:** `87` modules, `24,923` LOC.
- **Web Build:** `success` (`1765 kB`, `27` assets).
- **Security Summary:** `Critical 0 | High 1 | Medium 1 | npm High 5`.
- **Android Unit Test (`./gradlew testDebugUnitTest`):** Passed (stub template test; Capacitor template `ExampleInstrumentedTest` still references `com.getcapacitor.myapp` vs `agunnu.vercel.app`, counted as 1 template mismatch failure in the intelligence collector).

---

## 3. End-to-End Android & Release Build (`npm run release:all`)

Executed `npm run release:all` (`v2.4.0`, Android `versionCode 22`) after configuring `proguard-rules.pro` (`-dontwarn` for Google Tink annotations bundled in `security-crypto:1.1.0-alpha06` + `-keep` for Agnnu plugins/worker):
- `npm run build` (`vite build`) → `✓ built in 19.19s` (`✓ 7616 modules transformed`).
- `npx cap sync android` → synced cleanly.
- `./gradlew assembleDebug` → succeeded.
- `./gradlew assembleRelease` (with R8 minification & signing) → succeeded.
- `./gradlew bundleRelease` (with R8 minification & signing) → succeeded.
- `node scripts/pack-release.mjs` → packaged:
  - `release/agnnu-v2.4.0-release.apk`
  - `release/agnnu-v2.4.0-play.aab`
  - `release/agnnu-v2.4.0-debug.apk`
  - `release/version.json`
