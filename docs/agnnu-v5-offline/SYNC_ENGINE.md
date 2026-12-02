# Agnnu V5 — Intelligent Synchronization Engine

---

## 1. Queue & Operation Model (`OperationRegistry.js` & `SyncQueue.js`)

Every queued mutation receives a unique `opId` (`op-<uuid>` or `op-<ts>-<randomHex>`) and is stored in `LocalDatabase.syncQueue` with lifecycle status (`QUEUE_STATUS`):

- `LOCAL_PENDING` — Saved locally, eligible for sync when online and `nextRetryAt <= now`.
- `IN_FLIGHT` — Currently executing against the cloud backend.
- `RETRY_WAIT` — Transient failure occurred; scheduled for `nextRetryAt` with exponential backoff + jitter.
- `FAILED` — Permanent rejection (e.g., `permission-denied`, `invalid-argument`, `failed-precondition`, `unauthenticated`, or `4xx` except `408`/`429`) or exhausted `MAX_ATTEMPTS = 8`.

### Priority Scheduling (`PRIORITY` / `OP_PRIORITY`)
- `CRITICAL (0)`: `MESSAGE_SEND`
- `HIGH (1)`: `MESSAGE_RECEIPT`, `MESSAGE_EDIT`, `MESSAGE_DELETE`, `ATTACHMENT_UPLOAD`, `CHECKIN_SUBMIT`, `MOOD_UPDATE`
- `NORMAL (2)`: `LOVE_NOTE_*`, `BUCKET_*`, `MEMORY_*`, `SPECIAL_DATE_*`
- `LOW (3)`: `ATTACHMENT_DELETE`, `LOCATION_UPDATE`

### Coalescing & Dependency Ordering
- `COALESCIBLE_OPS` (`MOOD_UPDATE`, `LOCATION_UPDATE`): Rapid offline edits for the same `entityId` update the existing non-`IN_FLIGHT` queued entry instead of spawning redundant writes.
- Dependent mutations (e.g., `MEMORY_CREATE` and `CHECKIN_SUBMIT` depending on `ATTACHMENT_UPLOAD` via `dependsOn`) remain blocked in `peekReadyBatch()` until their parent `opId` completes and is acknowledged.

---

## 2. Single-Flight Drain Loop & Crash Recovery (`SyncEngine.js`)

- `drainQueue({ forceVerify })` maintains a single active promise (`activeDrainPromise`) paired with a monotonic `drainEpoch` guard. Concurrent triggers coalesce via `drainAgain = true`, ensuring strictly ordered sequential/batched execution (`batchSize = 8`) without duplicate concurrent dispatches.
- An operation is deleted from `syncQueue` **only** inside `SyncQueue.acknowledge(opId)` after the Firestore/Cloudinary executor resolves.
- On startup (`SyncEngine.start()`), `SyncQueue.recoverInterrupted()` resets any `IN_FLIGHT` rows orphaned by an app crash, tab kill, or OS termination back to `LOCAL_PENDING`.

---

## 3. Retry Strategy & Connectivity Verification (`RetryManager.js`, `NetworkMonitor.js`)

- **Exponential Backoff with Decorrelated Jitter (`calculateBackoffMs`):**
  - `DEFAULT_BASE_MS = 1200`, `DEFAULT_MAX_MS = 120_000`, `MAX_ATTEMPTS = 8`.
  - Jitter factor spans `0.5x` to `1.0x` (`Math.round(exp * (0.5 + rng() * 0.5))`) to avoid retry storms upon simultaneous network recovery.
- **No Blind `navigator.onLine` Trust:**
  - `NetworkMonitor` transitions `OFFLINE` → `RECONNECTING` → `verifyConnectivity()`, probing live reachability (`probeInternetConnection`) before declaring `CONNECTION_STATE.ONLINE` and waking `SyncEngine.drainQueue()`.

---

## 4. Connection Status UI (`SyncStatusManager.js`, `SyncStatusPill.jsx`)

`SyncStatusManager` combines `NetworkMonitor`, `SyncQueue.getPendingSummary()`, and active `attachments` (`uploadStatus === 'UPLOADING'`) into `SYNC_UI_STATE`:

- `ONLINE`
- `OFFLINE`
- `RECONNECTING`
- `SYNCING`
- `SYNC_ERROR`

`SyncStatusPill` surfaces offline status, pending queued count, active upload percentage progress, failed operation alerts, last sync timestamp, and a manual retry action (`SyncEngine.manualRetry()`).
