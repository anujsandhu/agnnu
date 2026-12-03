# Android Native & Capacitor Optimization Audit

> **Snapshot:** `2026-12-03T130513Z` · **Revision:** `main@0c0d227` (`v2.6.4`, build `38`)  
> **Application ID:** `agunnu.vercel.app` · **Namespace:** `com.anvesha.iloveyou` · **Capacitor:** `9.0.0` · **SDKs:** `minSdk 26`, `targetSdk 36`, `compileSdk 37`.

---

## 1. Native Architecture Inventory (`android/app/src/main/java/`, `3,382 LOC`)

| File | LOC | Role & Verified Behavior | Weaknesses & Action Items |
| :--- | :---: | :--- | :--- |
| `MainActivity.java` | `189` | Registers `AppPermissionsPlugin` & `AgnnuSqlitePlugin`; calls `EdgeToEdge.enable(this)`, `FLAG_HARDWARE_ACCELERATED`, high-refresh-rate mode (`enableHighRefreshRate()`), `AgnnuSyncWorker.schedulePeriodicSync`, Play Core `AppUpdateManager`, and `OnBackPressedDispatcher -> window.__agnnuOnBack()` bridge | `AppUpdateManager` immediate flow may interrupt active unsaved chat/study state if triggered blindly without checking dirty queues; keep JS back hook reliable across modals. |
| `AppPermissionsPlugin.java` | `901` | Permissions (`Camera`, `Fine/Coarse Location`, `PostNotifications`, `ScheduleExactAlarm`), `BiometricPrompt` (Strong/Weak isolated from device PIN), `Fused/GPS/Network` last location, device battery/DND/ringer/network telemetry, widget quick-sync trigger | Large monolith plugin; foreground location/status queries execute well but share static/pref coupling with `PartnerSyncService`. |
| `PartnerSyncService.java` | `787` | Foreground Service (`location \| dataSync`) reading `agnnu_bg_sync_prefs`, posting ongoing notification (`ID 7001`), pushing GPS (>25m / 30s) & device status changes, and polling `appSettings/coupleSignals` for widget refresh + notifications (typing, photo, alarm, whisper, AI flirt push) | **Critical 1:** Polls REST every **`4s` interactive / `12s` background** -> high wake-lock/radio drain + ~`21.6k` daily reads. **Critical 2:** Sends only `X-Goog-Api-Key` (**no Firebase ID Bearer token** -> breaks under `firestore.rules`!). **Critical 3:** Android 14+ restricts FGS `location` launch from background without explicit runtime grants + `ForegroundServiceStartNotAllowedException` risk. |
| `AgnnuSqlitePlugin.java` | `257` | SQLite persistence (`agnnu_offline_v5.db` table `kv_records`) supporting `initDatabase`, `getRecord`, `putRecord`, `bulkPut`, `deleteRecord`, `queryRecords`, `clearTable` | Queries deserialize/filter JSON rows linearly in Java inside `queryRecords` on plugin call; should push JSON field filters/limits or run DB ops on single-thread `ExecutorService` off Capacitor handler threads. |
| `AgnnuSyncWorker.java` | `279` | WorkManager `15m` periodic & one-time `NetworkType.CONNECTED` worker checking Firestore `appSettings/appRelease` to post play update notification (`ID 7201`) | Does **not** flush queued JS/SQLite `syncQueue` operations in background (title says "deferred synchronization", actual `doWork()` mainly handles release check & widget). Missing Auth Bearer token on `checkAppReleaseAndNotify`. |
| `AgnnuCoupleWidgetProvider.java` & `AgnnuWidgetStore.java` | `889` | `4x3` Home Screen AppWidget showing couple avatar/album art thumbnail, partner mood, whisper preview, battery/distance, and 5 quick-action PendingIntents deep-linking into `MainActivity` | `AgnnuWidgetStore.refreshLatestAlbumFromFirestore` also uses unauthenticated `X-Goog-Api-Key` REST call; verify bitmap decode downsampling (`inSampleSize`) to avoid `RemoteViews` Binder transaction `1 MB` limit crashes on large Album photos. |
| `AgnnuSecurePrefs.java` | `80` | EncryptedSharedPreferences (`androidx.security:security-crypto:1.1.0-alpha06`) wrapper for `agnnu_bg_sync_prefs` & `agnnu_update_notify_prefs` | Good security baseline; `security-crypto:1.1.0-alpha06` is alpha and Keystore can fail on rare Android OEMs (fallback handling present in catch block). |

---

## 2. Manifest, R8 & Build Hardening (`AndroidManifest.xml`, `build.gradle`)

- **Verified Safe Flags:** `android:allowBackup="false"`, `android:usesCleartextTraffic="false"`, `android:enableOnBackInvokedCallback="true"`, `minifyEnabled true` + `shrinkResources true` (R8 release AAB = `4.1M`).
- **Missing Native FCM Pipeline:** `android/app/google-services.json` is **absent**, `com.google.gms.google-services` plugin skips cleanly at configure time (`build.gradle:71-78`), and `com.google.firebase:firebase-messaging` is **not** declared. Thus all background messaging relies on `PartnerSyncService` polling.
- **Broken Test Target (`ExampleInstrumentedTest.java`):** Line 24 still checks `com.getcapacitor.app` instead of `agunnu.vercel.app`.

---

## 3. WebView & Hardware Profiling Checklist (Required Before Phase B/E Sign-Off)

Because live hardware tracing has not yet run, Phase B requires profiling on real Android devices (Android 10+ mid-range & Android 14/15 high-refresh) for:
1. Cold start time (`reportFullyDrawn` -> JS `recordStartupReady` `bootMs`).
2. Scroll & gesture jank on `CoupleSpaceView` and `WhisperChatModal` (checking WebView raster/compositor frame spikes caused by `backdrop-blur-xl` in `App.jsx`).
3. Background battery / wakelock % attribution of `PartnerSyncService` over a 12-hour window (justifying FCM migration).
4. SQLite `queryRecords` latency under `1,000+` cached messages.
