# Agnnu V5 — Android Native Persistence & Background Synchronization

> **Target SDK / Dependencies:** Capacitor 9 + `androidx.work:work-runtime:2.10.0` + `androidx.security:security-crypto:1.1.0-alpha06`

---

## 1. Native Android SQLite Plugin (`AgnnuSqlitePlugin.java`)

- Registered in `MainActivity.java` and bridged cleanly to JavaScript via `SQLiteAdapter.js` (`registerPlugin('AgnnuSqlite')`).
- Backed by Android `SQLiteOpenHelper`, storing structured table rows compatible with the 12 `Schema.js` tables so offline queues, whispers, memories, check-ins, notes, and receipts persist natively outside ephemeral WebView caches.
- Falls back gracefully if native plugin initialization is unavailable in browser environments.

---

## 2. Constraint-Based Background Sync (`AgnnuSyncWorker.java`)

Agnnu V5 pairs immediate foreground `SyncEngine` draining with **Android WorkManager** (`androidx.work:work-runtime:2.10.0`) rather than relying solely on long-lived foreground polling:

1. **Foreground active state:** When the Capacitor WebView is active, `SyncEngine`, `NetworkMonitor`, and Firestore `onSnapshot` handle real-time delivery, typing/presence updates, and immediate queue draining.
2. **Deferred WorkManager scheduling:** `MainActivity.java` schedules `AgnnuSyncWorker.schedulePeriodicSync`, executing under system-managed constraints (`NetworkType.CONNECTED`, battery/Doze-compliant scheduling) so queued state syncs when Android permits background execution.
3. **Resilient recovery:** Any operations left `LOCAL_PENDING` or `IN_FLIGHT` when Android kills the process are recovered automatically by `SyncQueue.recoverInterrupted()` upon next WebView launch.
4. **Honest availability guarantees:** The app never promises instantaneous sync while suspended by OS Doze / OEM battery savers; instead, local actions stay safely queued until WorkManager constraints or foreground resume trigger draining.

---

## 3. Android Security Hardening

- **Encrypted Storage (`AgnnuSecurePrefs.java`):** Migrated `AppPermissionsPlugin.java` and `PartnerSyncService.java` from plaintext `SharedPreferences` to AndroidX `EncryptedSharedPreferences` (`security-crypto:1.1.0-alpha06`) backed by Android Keystore.
- **Header-Based API Keys (`PartnerSyncService.java`):** Removed Firebase REST API keys from URL query strings (`?key=...`) and moved them into the `X-Goog-Api-Key` HTTP header.
- **Strict App PIN Isolation (`AppPermissionsPlugin.java`):** Removed `DEVICE_CREDENTIAL` fallback from `BiometricPrompt`, keeping app lock PIN isolated from OS device lock credentials (`SEC-MED-01`).
- **R8 / ProGuard (`android/app/proguard-rules.pro`):** Added explicit `-dontwarn` rules for Tink compile-only annotations and `-keep` rules for `AgnnuSqlitePlugin`, `AppPermissionsPlugin`, and `AgnnuSyncWorker` so minified release APK and Play `.aab` bundles build cleanly.
