# Cloud sync architecture · Android build 62

The original brief calls this work Build 58. The implementation starts from the local Build 61 working tree on main, based on Git commit 85acaca. Version code 62 preserves the upgrade path.

A chat send previously wrote the message, conversation preview and pending operation in three independent steps. Closing the app between steps could leave a visible message without a queued send. These three records now commit together through Dexie on the web and a single SQLite transaction on Android. Local subscribers are notified after commit. The Android bridge schedules work after the batch commits. An open SQLite store reports write failures to the caller. Changing stores on a transient error previously risked hiding pending operations.

Quick notes now save a local preview and queue entry together. The cloud transaction compares the original timestamp and ID to suppress stale replays, updates the sender’s slot, and maintains the legacy document for older clients. Special-date creation preserves its original ID on retry. Uploading bytes and acknowledging attachment metadata are separate stages. Firestore must accept the metadata before the queue can release dependents. A metadata retry can reuse a completed upload.

The queue retains failed user content after role changes. Automatic cleanup applies to incompatible receipt and location operations. Browser contexts supporting Web Locks serialize drains and startup recovery. Retry timing uses persisted deadlines. Device settings expose the most recent operation type, queue age, processing time and outcome.

| Technology | Decision |
|---|---|
| Firestore listeners and cache | Retained for cloud subscriptions, membership and server acknowledgement. Feature-level listener recovery from Build 57 continues. |
| SQLite and Dexie | Retained as the local write path. No schema migration required for the atomic batch. |
| WorkManager and service worker | Retained. Scheduling native work and draining JavaScript while the app is closed are distinct capabilities. |
| Cloudinary | Retained. Metadata retries now reuse an existing upload. |
| Cloud Functions, Cloud Tasks | Deferred. The tested failures occurred at local persistence and acknowledgement boundaries. |
| Redis, WebSockets, TanStack Query, Cloudflare | Deferred. Benchmark results give no demonstrated need for another data store, transport, server-state cache or delivery network. |

Implementation spans src/services/offline/{DatabaseAdapter,LocalDatabase,SQLiteAdapter,SyncQueue,SyncEngine,SyncStatusManager,MessagingEngine,AttachmentQueue,OperationRegistry}.js, src/services/firestore.js, src/utils/monitoring.js, src/App.jsx, CoupleSpaceView.jsx, ProfileSettingsView.jsx and the native AgnnuSqlitePlugin.java. Fixtures are in scripts/agnnu-cloud-emulator.mjs, scripts/agnnu-sync-roundtrip.mjs, scripts/agnnu-indexeddb-restart.mjs and scripts/agnnu-p3-perf.test.mjs.
