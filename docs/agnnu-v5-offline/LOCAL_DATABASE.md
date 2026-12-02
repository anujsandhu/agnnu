# Agnnu V5 — Unified Local Database Architecture

> **Database Name:** `agnnu_v5_offline`  
> **Schema Version:** `2` (`OFFLINE_DB_VERSION = 2`)

---

## 1. Repository Abstraction (`LocalDatabase` + `DatabaseAdapter`)

UI components and domain repositories never interact directly with IndexedDB, Dexie, SQLite, or test memory stores. All reads and writes go through the `LocalDatabase` singleton (`src/services/offline/LocalDatabase.js`), which delegates to one of three adapters implementing `DatabaseAdapter`:

1. **Android (`SQLiteAdapter.js`):** Invokes the custom native Capacitor plugin `AgnnuSqlitePlugin` (`SQLiteOpenHelper`), persisting JSON payloads plus indexed metadata inside an Android SQLite database. Falls back gracefully if native bridge initialization is unavailable.
2. **PWA / Browser (`DexieAdapter.js`):** Uses `dexie@^4.4.7` over IndexedDB with explicit `version(1)` and `version(2)` schema definitions and compound indexes.
3. **Headless / Unit Tests (`MemoryDatabaseAdapter`):** In-memory `Map`-backed adapter supporting identical query filters, sorting, and bulk operations without DOM/IDB requirements.

Cross-tab reactivity on Web/PWA uses `BroadcastChannel('agnnu_v5_db_events')`, broadcasting `{ table }` notifications so sibling tabs refresh without polling.

---

## 2. Schema & Tables (`Schema.js`)

All 12 tables and their V2 index specifications:

| Table | Primary Key | V2 Indexed Columns |
| :--- | :--- | :--- |
| `messages` | `messageId` | `messageId, conversationId, [conversationId+clientCreatedAt], senderId, deliveryStatus, syncStatus, editedAt, deletedAt` |
| `conversations` | `conversationId` | `conversationId, updatedAt, lastMessageAt` |
| `memories` | `id` | `id, createdAt, uploadedBy, syncStatus, attachmentId, deletedAt` |
| `checkins` | `id` | `id, dateKey, [dateKey+slot], who, syncStatus` |
| `moods` | `partnerId` | `partnerId, updatedAt, syncStatus` |
| `bucketLists` | `id` | `id, done, category, createdAt, deletedAt, syncStatus` |
| `loveNotes` | `id` | `id, author, createdAt, version, deletedAt, syncStatus` |
| `attachments` | `attachmentId` | `attachmentId, messageId, entityType, entityId, uploadStatus, sha256, createdAt` |
| `syncQueue` | `opId` | `opId, status, priority, nextRetryAt, entityType, entityId, createdAt` |
| `syncMetadata` | `key` | `key, updatedAt` |
| `deliveryReceipts` | `receiptId` | `receiptId, messageId, conversationId, recipientId, status, updatedAt` |
| `localPreferences` | `key` | `key, updatedAt` |

---

## 3. Migrations & Legacy Import

- **Schema Version 1 → 2 (`MIGRATION_HISTORY`):**
  - `v1`: Initial 12-table offline-first schema.
  - `v2`: Added `deletedAt` tombstone indexes on `messages`, `memories`, `bucketLists`, `loveNotes`, plus `attachmentId`, `entityType`, `entityId`, and `updatedAt` indexes.
- **Pre-V5 `localStorage` Migration (`migrateLegacyLocalStorage`):**
  - Runs once per adapter (`syncMetadata` key `v5_legacy_migrated` with `{ version: 2 }`).
  - Imports existing `anvesha_love_notes_v1`, `anvesha_bucket_list_v1`, and `anvesha_daily_checkins_v1` snapshots idempotently using primary-key upserts (`bulkPut`), preventing duplicate copies and preserving existing user data cleanly.
