# Agnnu Performance Report (Phase P3 & P3.1 Closure)

**Version:** `v2.6.5` (Android `versionCode 39`, `minSdkVersion 26`, `targetSdkVersion 36`, `compileSdkVersion 37`)  
**Baseline Revision:** `main@cc815f3`  
**Verification Reports:** [p3-baseline-snapshot.json](file:///Users/anujsandhu/Projects/anvesha/project-intelligence/reports/p3-baseline-snapshot.json), [p3-benchmark-results.json](file:///Users/anujsandhu/Projects/anvesha/project-intelligence/reports/p3-benchmark-results.json), [p3-1-diagnostics.json](file:///Users/anujsandhu/Projects/anvesha/project-intelligence/reports/p3-1-diagnostics.json), [p3-1-verification.json](file:///Users/anujsandhu/Projects/anvesha/project-intelligence/reports/p3-1-verification.json)  
**Physical Android Hardware Trace:** `UNKNOWN` (`adb not found` in environment; no USB/wireless device attached).

---

## 1. End-to-End Summary (Baseline `cc815f3` → Post-P3.1)

| Metric | Baseline (`cc815f3`) | Post-P3 | Post-P3.1 | Total Delta | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Entry `index-*.js` (Raw / Gzip) | `432.62 KB` / `125.84 KB` | `343.20 KB` / `103.90 KB` | `343.53 KB` / `103.98 KB` | `-20.6%` raw / `-17.4%` gz | `PASS` |
| Cold Start Wall P50 / P95 (`412x915`) | `93.98 ms` / `343.29 ms` | `81.76 ms` / `254.98 ms` | `72.08 ms` / `260.70 ms` | `-23.3%` P50 / `-24.1%` P95 | `PASS` |
| Cold Start FCP P50 / Avg | `72.00 ms` / `133.92 ms` | `48.00 ms` / `85.98 ms` | `48.00 ms` / `73.20 ms` | `-33.3%` P50 / `-45.3%` avg | `PASS` |
| Warm Start Wall Time | `340.13 ms` | `68.09 ms` | `63.64 ms` | `-81.3%` | `PASS` |
| Warm Tab Nav FPS (10-Round CDP) | `21.9 FPS` | `54.7 FPS` | `60.0 FPS` (`0 / 740` drops) | `+174.0%` | `PASS` |
| Warm Tab Nav Max / P95 Frame Time | `216.6 ms` P95 | `16.8 ms` P95 | `16.8 ms` max / `16.75 ms` avg P95 | `-92.2%` | `PASS` |
| Long Tasks & CLS (10 Nav Rounds) | `17` dropped | `1 / 114` dropped | `0` long tasks, `0` CLS | Clean | `PASS` |
| Cold Start Post-GC Heap (20 Runs) | — | — | `9.74 MB` P50 / `11.10 MB` P95 | Bounded | `PASS` |
| Sentry Requests (No DSN Configured) | Eager inline | `0` | `0` (cold & post-unlock) | `-100%` | `PASS` |
| `1,000`-Msg Merge + Windowing (V8) | `4.52 ms` | `1.42 ms` | `1.29 ms` | `-71.5%` | `PASS` |
| `1,000`-Session Study Stats (V8) | `0.92 ms` | `0.91 ms` | `0.89 ms` | `-3.3%` | `PASS` |
| Physical Android Perfetto / `gfxinfo` | — | — | `UNKNOWN` (`adb not found`) | N/A | `UNKNOWN` |

---

## 2. Phase P3 & P3.1 Technical Improvements

- **Navigation & Rendering (`App.jsx`, `CoupleSpaceView.jsx`, `DailyCheckinView.jsx`, `AlbumView.jsx`, `StudyTabView.jsx`):**
  - Replaced `AnimatePresence mode="popLayout"` with compositor-only `<motion.div>` slides.
  - Wrapped all 4 main tab views (`CoupleSpaceView`, `DailyCheckinView`, `AlbumView`, `StudyTabView`) and `AlbumPhotoTile` in `React.memo`.
  - Added `StudyTabView` to the idle chunk preloader (`scheduleIdle`) and made `CameraCaptureModal` lazy inside `ProfileSettingsView.jsx`, closing the first-visit lazy-fetch stall (`60.0 FPS`, `0 / 740` dropped frames across 10 repeatable rounds).
- **Memory & Lifecycle Stability (`WhisperChatModal.jsx`, `PortraitCanvas.jsx`, `imageCache.js`):**
  - Added `SwipeableBubble` timer cleanup (`tapTimerRef`, `burstTimerRef`) on unmount.
  - Shared single `cachedDbPromise` IndexedDB handle in `imageCache.js` with `MAX_MEMORY_BLOB_URLS = 48` + `URL.revokeObjectURL` LRU eviction.
  - Verified full modal unmount symmetry (`WhisperChatModal` open `1472` live nodes / `751` listeners → closed `926` live nodes / `575` listeners, `0` open dialogs).
- **Sentry Lazy Loading & PII Scrubbing (`src/utils/monitoring.js`):**
  - Verified `0` Sentry network requests when `VITE_SENTRY_DSN` is absent and single deferred fetch (`+453 ms` idle) when configured; made `setMonitoringEnabled` toggle bidirectional and added extra PII field scrubbing (`email`, `phone`, `token`, `idToken`, `pairingCode`).
- **Firestore & Android Native (`src/services/firestore.js`, `MainActivity.java`, `AgnnuWidgetStore.java`):**
  - Removed redundant `mirrorSignalToLegacy` dual-writes from high-frequency real-time signals while proving `coupleSignals` compatibility across web and all Android Java consumers.
  - Guarded `MainActivity.onResume` (`if (!PartnerSyncService.isRunning())`) and added `raw.recycle()` in `AgnnuWidgetStore.readAlbumBitmap`.

---

## 3. Phase P3.1 Closure Reports

- [P3_1_MEMORY_INVESTIGATION.md](file:///Users/anujsandhu/Projects/anvesha/docs/project-audit/P3_1_MEMORY_INVESTIGATION.md)
- [P3_1_SENTRY_LAZY_LOADING.md](file:///Users/anujsandhu/Projects/anvesha/docs/project-audit/P3_1_SENTRY_LAZY_LOADING.md)
- [P3_1_FIRESTORE_MIGRATION_COMPATIBILITY.md](file:///Users/anujsandhu/Projects/anvesha/docs/project-audit/P3_1_FIRESTORE_MIGRATION_COMPATIBILITY.md)
- [P3_1_ANDROID_DEVICE_BENCHMARK.md](file:///Users/anujsandhu/Projects/anvesha/docs/project-audit/P3_1_ANDROID_DEVICE_BENCHMARK.md)
- [P3_1_MEMORY_SOAK_RESULTS.md](file:///Users/anujsandhu/Projects/anvesha/docs/project-audit/P3_1_MEMORY_SOAK_RESULTS.md)
- [P3_1_FINAL_ACCEPTANCE.md](file:///Users/anujsandhu/Projects/anvesha/docs/project-audit/P3_1_FINAL_ACCEPTANCE.md)
