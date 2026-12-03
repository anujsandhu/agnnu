# Offline-First & Online Synchronization Architecture

> **Snapshot:** `2026-12-03T130513Z` · **Revision:** `main@0c0d227` (`v2.6.4`, build `38`)  
> **Overall Assessment:** **V5 Core Engine Implemented & Unit-Tested (`13/13` V5 scenarios pass)**, with **3 partial/legacy split-brain seams** remaining in Study Tab, Android `WorkManager`, and `mirrorSignalToLegacy`.

---

## 1. Storage & Adapter Abstraction (`src/services/offline/`)

Agnnu avoids relying solely on Firestore's built-in cache by implementing a dedicated local persistence and durable outbox layer (`14` modules, ~`2,900` LOC):

- **`LocalDatabase.js`:** Unified repository facade selecting:
  - **Android Native:** `SQLiteAdapter.js` -> `AgnnuSqlitePlugin.java` (`agnnu_offline_v5.db`, SQLite table `kv_records`, auto-fallback to `DexieAdapter` if bridge unavailable).
  - **Web / PWA:** `DexieAdapter.js` (Dexie `4.4.7`, IndexedDB `v2`, structured stores for `messages`, `attachments`, `syncQueue`, `checkins`, `bucketLists`, `loveNotes`, `specialDates`, `syncMetadata`, `localPreferences`).
  - **Node / Headless Tests:** `MemoryDatabaseAdapter.js`.
- **Idempotent Legacy Migration:** `LocalDatabase.migrateLegacyLocalStorage` imports pre-V5 `localStorage` snapshots once (`v5_legacy_migrated` guard).

---

## 2. Outbox, Retry, Dependency Graph & Conflict Policies

- **Outbox Persistence (`SyncQueue.js`):** Every mutation receives a unique `opId` (`OperationRegistry.js`) and moves through `LOCAL_PENDING -> IN_FLIGHT -> COMPLETED | FAILED`. On boot, `SyncQueue.recoverInterrupted()` resets any `IN_FLIGHT` records left by an app kill/crash cleanly back to `LOCAL_PENDING` (verified in Scenario `9 & 10`).
- **Backoff & Replay (`RetryManager.js`):** Exponential backoff + jitter handles transient offline errors cleanly, pausing queue drain when `NetworkMonitor.js` (`online` + Capacitor network transitions) reports offline.
- **Attachment Dependency DAG (`AttachmentQueue.js`):**
  1. Computes `SHA-256` hash to deduplicate identical photos locally & skip redundant uploads.
  2. Enqueues `MEDIA_UPLOAD` operation *before* `MESSAGE_SEND` or `CHECKIN_SUBMIT`; dependent operations stay blocked via `dependsOn` until Cloudinary returns `secureUrl` (verified in Scenario `7, 8 & 20`).

### Per-Domain Synchronization Policy Matrix

| Domain | Local Store | Cloud Target | Conflict & Deletion Strategy | Status |
| :--- | :--- | :--- | :--- | :---: |
| **Couple Messages (`main` / `whisper`)** | `LocalDatabase('messages')` + `MessagingEngine` | `conversations/{id}/messages/{msgId}` | Immutable `messageId` dedupe + `editedAt` LWW + `deletedAt` tombstone + per-message `reactions` + `DELIVERED`/`READ` receipts | **Verified (JS + Mocked Tests)** |
| **Photo Attachments** | `LocalDatabase('attachments')` + IDB blobs | Cloudinary + `/attachments/{id}` | SHA-256 hash dedupe + upload backoff + `dependsOn` chain | **Partial** *(Native uses unsigned preset without HTTPS `/api/media/sign`)* |
| **Love Notes** | `LocalDatabase('loveNotes')` | `loveNotes/{id}` | `ConflictResolver`: concurrent edits within short window preserve `conflictBranch` + audit metadata instead of silent overwrite | **Verified (Mocked Tests)** |
| **Bucket List** | `LocalDatabase('bucketLists')` | `bucketList/{id}` | Field-level merge + `deletedSeedIds` tombstones preventing default sample resurrection | **Verified (Mocked Tests)** |
| **Daily Check-Ins** | `LocalDatabase('checkins')` | `dailyCheckins/{YYYY-MM-DD}` | Slot (`morning`/`evening`) + partner (`anuj`/`anvesha`) merge; duplicate slot submission guarded offline | **Verified (Mocked Tests)** |
| **Moods / GPS / Pings / Alarms** | `SyncEngine` + `coupleSignals` | `appSettings/coupleSignals` (+ `coupleLive` mirror) | Newer timestamp wins (`updatedAt` / `at`); **legacy mirror doubles write cost** | **Implemented (Dual-Write Debt)** |
| **Special Dates** | `LocalDatabase('specialDates')` | `specialDates/{id}` | Idempotent `setDoc` + tombstone delete | **Implemented** |
| **Study Tab (Tasks, Reminders, Logs, Challenges)** | **`localStorage` (`agnnu_study_data_v1_*`)** | `coupleSignals.studyProgress` & `studyChallenges` | Summarized sync (`studyProgress` LWW) + `mergeStudyChallenges` by `id` + `attempts`; **tasks/reminders/logs are NOT queued in `SyncEngine`/`LocalDatabase`** | **Partial (Needs V5 Repo Migration)** |

---

## 3. Remaining Offline/Online Engineering Gaps

1. **Android `AgnnuSyncWorker.doWork()` Incomplete (`AgnnuSyncWorker.java`):** Periodic 15m WorkManager currently checks `appRelease` & refreshes widget state — it does **not** directly execute pending `syncQueue` items natively when the JS WebView is terminated (items wait until next WebView start + `recoverInterrupted()`, and native HTTP lacks Firebase ID Token).
2. **Study Tab Isolated in `localStorage`:** Tasks, reminders, and detailed learning logs live in `localStorage` rather than `LocalDatabase`, missing SQLite persistence safety across WebView storage pressure.
3. **Sync Status UX Visibility vs Reliability:** Per user preference, sync indicators are hidden from normal chrome (`App.jsx`), making silent `FAILED` attachment/sync states invisible if retries exhaust—need clean actionable retry inside Whisper/Album error states only when an operation permanently fails.
4. **No Live Multi-Device Offline Stress Proof:** All `13` offline scenarios pass via deterministic in-memory unit harnesses (`agnnu-v5.test.mjs`); live two-device airplane-mode & kill-mid-upload testing on real hardware remains unexecuted.
