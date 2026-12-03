# Database & Local Persistence Documentation

> **Snapshot:** `2026-12-03T130513Z` · **Revision:** `main@0c0d227` (`v2.6.4`, build `38`)

Agnnu uses a **3-tier storage topology**:
1. **Cloud Firestore (Remote BaaS)** with `persistentLocalCache({ tabManager: persistentMultipleTabManager() })` (`src/services/firestore.js:79`).
2. **V5 Structured LocalDatabase** (`AgnnuSqlitePlugin` SQLite on Android -> `DexieAdapter` IndexedDB on Web).
3. **Domain Caches & `localStorage`** (`living_portrait_cache_v1` IndexedDB for blobs, `agnnu_study_data_v1_*` for Study Tab, identity/theme/lock keys).

---

## 1. Cloud Firestore Collections & Singleton Documents

| Path | Kind | Order / Bounds in `firestore.js` | Offline V5 Mirror? | Scaling & Query Risks |
| :--- | :--- | :--- | :---: | :--- |
| `coupleMembers/{uid}` | Collection | Direct doc lookup/write | Yes | **Rule flaw:** Any signed-in anonymous UID can claim `'anuj'`/`'anvesha'` |
| `conversations/{id}/messages/{msgId}` | Subcollection | `MessagingEngine` query (`limit`) | Yes (`messages`) | Requires authenticated `senderUid == request.auth.uid` |
| `deliveryReceipts/{receiptId}` | Collection | Direct write/sync | Indirect via `messages` | Bounded per message/recipient |
| `attachments/{attachmentId}` | Collection | Direct metadata doc (`<= 12 MiB` checked) | Yes (`attachments`) | Stores Cloudinary URL + SHA-256 hash |
| `portraits/{docId}` | Collection | `orderBy('createdAt', 'asc')` **Unbounded** | Cached IDB blobs | Downloads full collection metadata on every boot |
| `dailyCheckins/{YYYY-MM-DD}` | Collection | `orderBy('dateKey', 'desc'), limit(30)` | Yes (`checkins`) | **Bug:** Streaks > 30 days truncate cleanly at 30 unless paginated/pre-aggregated |
| `bucketList/{docId}` | Collection | `orderBy('createdAt', 'asc')` **Unbounded** | Yes (`bucketLists`) | Seed tombstone resurrection fixed (`deleteBucketItem`) |
| `loveNotes/{docId}` | Collection | `orderBy('createdAt', 'desc')` **Unbounded** | Yes (`loveNotes`) | Unbounded read over years |
| `specialDates/{docId}` | Collection | `orderBy('createdAt', 'asc')` **Unbounded** | Yes (`specialDates`) | Small typically, still unbounded |
| `appSettings/coupleSignals` | Singleton Doc | Direct `onSnapshot` (~1–8 KB hot state) | Cached in `localStorage` | Multiplexes moods, typing, alarms, GPS, presence, `lastAiPush`, `whisperHistory`, `studyProgress`, `studyChallenges` |
| `appSettings/coupleLive` | Singleton Doc | Direct `onSnapshot` (**Unbounded growth**) | Mirrored by `mirrorSignalToLegacy` | `dailyAnswers`, `whisperHistory`, `deletedSeedIds` grow toward `1 MiB` document limit; dual-write doubles billable ops |
| `appSettings/lock` | Singleton Doc | Single `getDoc`/`setDoc` | Synced to `AppLock` | Stores PBKDF2 `pbkdf2_v1$100000$...` hash |
| `appSettings/appRelease` | Singleton Doc | `AgnnuSyncWorker` + Updater fetch | `localStorage` | Holds latest `version`, `build`, `notes` |

---

## 2. Firestore Rules (`firestore.rules`) Verification

All `11` match blocks (`coupleMembers`, `conversations`, `conversations/messages`, `deliveryReceipts`, `attachments`, `portraits`, `dailyCheckins`, `bucketList`, `loveNotes`, `specialDates`, `appSettings`) check `isSignedIn()` + `isCoupleMember()`.

**Verified Rule Flaw (`firestore.rules:23-31`):**
- `coupleMembers/{uid}` allows `allow create, update: if isSignedIn() && request.auth.uid == uid && request.resource.data.role in ['anuj', 'anvesha'] ...`.
- Because `src/services/auth.js:119` signs in via **`signInAnonymously(auth)`**, **any** uninvited third party calling `signInAnonymously()` can write their own UID into `/coupleMembers/{theirUid}` and immediately gain `isCoupleMember()` read/write access to all private collections!
- Also, live Cloud Firestore Console rules deployment cannot be verified offline (`UNKNOWN`).

---

## 3. Native Android SQLite & Web Dexie Schema (V5)

Backed by `AgnnuSqlitePlugin.java` (`agnnu_offline_v5.db`, table `kv_records(table_name, record_key, payload_json, updated_at)`) and `DexieAdapter.js` (`Schema.js` v2):

- **Tables:** `messages`, `attachments`, `syncQueue`, `checkins`, `bucketLists`, `loveNotes`, `specialDates`, `syncMetadata`, `localPreferences`.
- **Android Index:** `CREATE INDEX IF NOT EXISTS idx_kv_table_updated ON kv_records (table_name, updated_at DESC)`.
- **Weakness:** `SQLiteAdapter` (`SQLiteAdapter.js`) runs synchronous `SQLiteOpenHelper` JSON serialization on Capacitor's plugin bridge, and `AgnnuWidgetStore` / `AgnnuSyncWorker` do not share a typed SQL migration layer with JS `Schema.js`.

---

## 4. `localStorage` & Secondary IndexedDB Stores

- **`living_portrait_cache_v1` (IndexedDB `v2`, `src/utils/imageCache.js`):** Stores custom portraits (`portraits` store) and up to `60` CORS image blobs (`mediaBlobs` store). Memory `blobUrlCache` creates `URL.createObjectURL(blob)` entries without revoking them when evicted.
- **Study Tab (`agnnu_study_data_v1_anuj` / `agnnu_study_data_v1_anvesha`, `agnnu_study_timer_v1`, `agnnu_study_tour_seen_v1_*`):** Persisted in `localStorage` instead of `LocalDatabase`; tasks, reminders, and detailed logs do not pass through `SyncEngine` outbox (only summarized `studyProgress` + `studyChallenges` hit `coupleSignals`).
- **Identity & Recovery Vault:** `localStorage`, `document.cookie`, and Android `AgnnuSecurePrefs` (`EncryptedSharedPreferences`) keep identity paired across WebView data clears (`identityPersistence.js`).
