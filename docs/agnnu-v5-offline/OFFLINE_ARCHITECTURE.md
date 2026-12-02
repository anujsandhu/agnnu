# Agnnu V5 — Offline-First Architecture

> **Release:** `v2.4.0` (Android `versionCode 22`)
> **Scope:** Unified local-first data flow, real-time Firestore synchronization, offline media pipeline, Android WorkManager background sync, and security hardening.

---

## 1. Phase 1 Audit Summary (Pre-V5 Gaps Resolved)

Before V5, offline writes across Agnnu had several structural gaps:

1. **Blocked offline mutations:** Whispers, love notes, bucket items, moods, memories, and daily check-ins either blocked submission when offline or dropped unsynced mutations on reload.
2. **Competing local persistence:** Separate JSON arrays in `localStorage` (`anvesha_love_notes_v1`, `anvesha_bucket_list_v1`, `anvesha_daily_checkins_v1`, etc.) lacked relational indexing, transactional sync state, or deterministic conflict merging.
3. **Unreliable online detection:** UI checks trusted `navigator.onLine` directly without verifying reachability or draining a durable operation log on reconnect.
4. **In-memory/single-slot messaging:** Messages lacked immutable `messageId`s, per-message delivery/read receipts (`LOCAL_PENDING` → `SERVER_ACCEPTED` → `DELIVERED` → `READ`), edits, and tombstones.
5. **Audit security gaps:** Open `firestore.rules`, static `LOCK_SALT` + hardcoded fallback `DEFAULT_PIN`, unauthenticated unsigned Cloudinary uploads, unencrypted Android `SharedPreferences`, API keys in REST query strings, `DEVICE_CREDENTIAL` biometric fallback, and missing HSTS/CSP headers.

---

## 2. V5 Layered Architecture

```text
React Views (App.jsx, CoupleSpaceView, AlbumView, DailyCheckinView, SyncStatusPill)
        │
        ▼
Feature Repositories & Engines (MessagingEngine, LoveNotesRepo, BucketRepo, MoodsRepo, CheckinsRepo, MemoriesRepo)
        │                                 │
        ▼                                 ▼
  LocalDatabase Facade              AttachmentQueue (SHA-256 dedupe, thumbnails, upload state)
   ├── DexieAdapter (PWA/Web IDB)
   ├── SQLiteAdapter (Android SQLiteOpenHelper via AgnnuSqlitePlugin)
   └── MemoryDatabaseAdapter (Node/test runner)
        │
        ▼
  SyncEngine + SyncQueue + RetryManager + ConflictResolver + NetworkMonitor + SyncStatusManager
        │
        ├──▶ Foreground: Firebase Auth + Firestore transactions/onSnapshot + Signed Cloudinary (/api/media/sign, /api/media/destroy)
        └──▶ Android Background: AgnnuSyncWorker (WorkManager) + PartnerSyncService + AgnnuSecurePrefs (EncryptedSharedPreferences)
```

---

## 3. Offline-First Mutation Lifecycle (Phase 3)

Every supported write follows the `SyncEngine.executeLocalFirst(opSpec, applyLocal)` pipeline:

1. Validate input locally (`MessagingEngine`, `LoveNotesRepo`, `BucketRepo`, `validateMediaPayload`, etc.).
2. Generate unique entity IDs and operation IDs (`createEntityId`, `createOperationId` using `crypto.randomUUID()` / `crypto.getRandomValues()`).
3. Persist immediately via `applyLocal()` into `LocalDatabase` so React updates without waiting on network latency.
4. Persist a structured operation record into `syncQueue` (`status: 'LOCAL_PENDING'`) and update `SyncStatusManager` + Android native pending count hook.
5. Trigger `SyncEngine.drainQueue()` if `NetworkMonitor.getSnapshot().online` is true; otherwise retain safely across tabs (`BroadcastChannel('agnnu_v5_db_events')`) and process restarts.
6. Remove the operation from `syncQueue` only after explicit server acknowledgement (`SyncQueue.acknowledge(opId)`).

---

## 4. Module Inventory (`src/services/offline/`)

| File | Responsibility |
| :--- | :--- |
| `Schema.js` | V1 → V2 schema store definitions and primary keys for all 12 tables |
| `DatabaseAdapter.js` | Abstract `DatabaseAdapter` contract and `MemoryDatabaseAdapter` implementation |
| `DexieAdapter.js` | Dexie v4 IndexedDB adapter with versioned schema migrations for Web/PWA |
| `SQLiteAdapter.js` | Capacitor `AgnnuSqlite` bridge wrapping native Android `SQLiteOpenHelper` |
| `LocalDatabase.js` | Unified platform-agnostic repository facade, `BroadcastChannel` sync, and legacy `localStorage` migration |
| `OperationRegistry.js` | Supported `OPS` enum, `PRIORITY` / `OP_PRIORITY` scheduling, `COALESCIBLE_OPS`, ID generators |
| `SyncQueue.js` | Durable operation queue, coalescing, dependency checking, `IN_FLIGHT` crash recovery |
| `RetryManager.js` | Exponential backoff with decorrelated jitter (`calculateBackoffMs`) and permanent vs transient classification |
| `NetworkMonitor.js` | Connectivity verification (`verifyConnectivity`) via active probe, visibility events, and `ONLINE`/`OFFLINE`/`RECONNECTING` state machine |
| `ConflictResolver.js` | Feature-specific merge strategies, deletion tombstones, and bounded conflict audit log |
| `SyncStatusManager.js` | Aggregated UI telemetry (`ONLINE`, `OFFLINE`, `RECONNECTING`, `SYNCING`, `SYNC_ERROR`), queue counts, upload progress |
| `AttachmentQueue.js` | Offline image retention, thumbnails, SHA-256 deduplication, upload/metadata confirmation tracking |
| `SyncEngine.js` | Coalesced single-flight drain loop (`drainQueue`), Firestore execution, custom test executors, manual retry |
| `MessagingEngine.js` | WhatsApp-style messaging compose/edit/delete, paginated history, unread counts, delivery/read receipts |
| `OfflineRepositories.js` | `LoveNotesRepo`, `BucketRepo`, `MoodsRepo`, `CheckinsRepo`, `MemoriesRepo` |
| `index.js` | Public barrel export for V5 offline services |
