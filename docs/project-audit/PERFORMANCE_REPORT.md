# Agnnu Performance Report (Phase P3)

**Version:** `v2.6.5` (Android `versionCode 39`, `minSdkVersion 26`, `targetSdkVersion 36`, `compileSdkVersion 37`)  
**Baseline Revision:** `main@cc815f3`  
**Audit Scope:** Reproducible headless Chromium CDP (`412x915` mobile viewport, Brave `158.1.100.59` on `macOS 27.2.1`), Vite production bundle analysis, Node `v25.8.1` V8 micro-benchmarks, V5 offline stress tests, and Android Gradle compilation/unit-test verification.  
**Hardware Device Trace Status:** `UNKNOWN` (`adb not found` in environment; no physical Android device or Perfetto trace attached).

---

## 1. Executive Summary

Phase P3 eliminated the primary main-thread and layout bottlenecks observed on the `v2.6.5` (`cc815f3`) baseline:

| Metric | Baseline (`cc815f3`) | Post-P3 | Delta | Status |
| :--- | :--- | :--- | :--- | :--- |
| Entry Chunk `index-*.js` (Raw / Gzip) | `432.62 KB` / `125.84 KB` | `343.20 KB` / `103.90 KB` | `-20.7%` / `-17.4%` | `PASS` |
| Cold Start Wall P50 / P95 (`412x915`) | `93.98 ms` / `343.29 ms` | `81.76 ms` / `254.98 ms` | `-13.0%` / `-25.7%` | `PASS` |
| Cold Start FCP P50 / Avg | `72.00 ms` / `133.92 ms` | `48.00 ms` / `85.98 ms` | `-33.3%` / `-35.8%` | `PASS` |
| Warm Start Wall Time | `340.13 ms` | `68.09 ms` | `-80.0%` | `PASS` |
| Tab Navigation Average FPS | `21.9 FPS` | `54.7 FPS` | `+149.8%` | `PASS` |
| Tab Navigation P95 Frame Duration | `216.6 ms` | `16.8 ms` | `-92.2%` | `PASS` |
| Tab Navigation Dropped Frames | `17 / 114` (`14.9%`) | `1 / 114` (`0.88%`) | `-94.1%` | `PASS` |
| 1,000-Msg Merge + Windowing (V8) | `4.52 ms` | `1.42 ms` | `-68.6%` | `PASS` |
| 1,000-Session Study Stats (V8) | `0.92 ms` | `0.91 ms` | `-1.1%` | `PASS` |
| 100 Offline Msg Enqueue (V8) | `3.70 ms` | `3.67 ms` | `-0.8%` | `PASS` |
| Console Errors (Headless Navigation) | `0` | `0` | `0` | `PASS` |
| Physical Android Perfetto / GPU Trace | N/A | N/A | N/A | `UNKNOWN` |

---

## 2. Root-Cause Diagnosis of Baseline Bottlenecks

1. **Tab-Switch Main-Thread Stall (`216.6 ms` P95 frame):**
   - `src/App.jsx` wrapped tab transitions in Framer Motion `AnimatePresence mode="popLayout"`, forcing synchronous DOM measurement (`getBoundingClientRect`) and simultaneous dual-subtree layout calculation across active and exiting tabs.
   - `CoupleSpaceView` was eagerly bundled into the entry chunk (`index-*.js`), keeping initial parse/compile larger than necessary.
   - `<nav>` used `backdrop-blur-sm` alongside `transition-all` layers over ambient visuals, expanding composited blur/paint regions on every animation tick.
2. **Eager Sentry Parse Overhead:**
   - `src/utils/monitoring.js` imported `@sentry/react` statically at startup, forcing immediate bundle inclusion even when `VITE_SENTRY_DSN` was unset.
3. **Unnecessary Firestore Dual-Writes:**
   - High-frequency real-time emitters in `src/services/firestore.js` (`updatePartnerLocation`, `updatePartnerPresence`, `updatePartnerDeviceStatus`, `updatePartnerTyping`) invoked `mirrorSignalToLegacy`, doubling Firestore write traffic under active typing/presence bursts.
4. **Media & Native Lifecycle Polish Gaps:**
   - `AlbumPhotoTile` lacked responsive Cloudinary `srcSet`/`sizes` selection, async image decoding hints (`decoding="async"`), `content-visibility: auto` offscreen skipping (`offscreen-card`), and `AbortController` cleanup during prefetch.
   - `src/App.jsx`'s `loadedImgsRef` decoded image tracking had no LRU bound (`cacheDecodedImage`).
   - `MainActivity.java` restarted `PartnerSyncService` inside `onResume` without checking `PartnerSyncService.isRunning()`.
   - `AgnnuWidgetStore.java` retained intermediate `raw` widget bitmaps when `rounded != raw`.

---

## 3. Implemented Optimizations & Telemetry Architecture

- **React & Navigation (`src/App.jsx`, `src/components/CoupleSpaceView.jsx`, `src/components/DailyCheckinView.jsx`, `src/components/AlbumView.jsx`):**
  - Replaced `AnimatePresence mode="popLayout"` with a lightweight compositor-only `<motion.div>` transition.
  - Code-split `CoupleSpaceView` via `lazy()` (`71.82 KB` raw / `18.26 KB` gzip chunk).
  - Memoized `CoupleSpaceView`, `DailyCheckinView`, `AlbumView`, and `AlbumPhotoTile` with `React.memo`.
  - Replaced `transition-all` with `transition-opacity` / `transition-transform transition-opacity` and removed `backdrop-blur-sm` from the bottom `<nav>`.
- **Bundle & Observability (`src/utils/monitoring.js`, `src/store/useAppStore.js`):**
  - Dynamically deferred `import('@sentry/react')` (`453.83 KB` raw chunk only downloaded if `VITE_SENTRY_DSN` is configured; `0 KB` fetched otherwise).
  - Added privacy-safe, toggleable (`setMonitoringEnabled` / `isMonitoringEnabled`) performance telemetry in `useAppStore.js` (`perfTelemetry`) capturing `longtask` counts/max duration, screen transition timings (`recordScreenTransition`), image cache hits/misses (`recordImageCacheEvent`), and offline sync durations/failures (`recordSyncTelemetry`). No message bodies, emails, coordinates, or tokens are logged.
- **Images & Caching (`src/services/cloudinary.js`, `src/utils/imageCache.js`, `src/App.jsx`):**
  - Added `getCloudinarySrcSet(url)` (`360w`, `560w`, `840w`, `f_auto,q_auto`) and applied `srcSet`/`sizes`, `decoding="async"`, `offscreen-card` (`content-visibility: auto`), and `AbortController` cleanup in `AlbumPhotoTile`.
  - Added LRU promotion and `AbortSignal` support in `src/utils/imageCache.js` (`cacheRemoteMedia`) plus LRU bound (`20` entries via `cacheDecodedImage`) in `src/App.jsx`.
- **Network & Sync (`src/services/firestore.js`, `src/services/offline/SyncEngine.js`):**
  - Removed `mirrorSignalToLegacy` calls from `updatePartnerLocation`, `updatePartnerPresence`, `updatePartnerDeviceStatus`, and `updatePartnerTyping`.
  - Timed local-first/cloud sync execution via `recordSyncTelemetry` in `SyncEngine.js`.
- **Android Native (`android/app/src/main/java/com/anvesha/iloveyou/`):**
  - Guarded `MainActivity.onResume` with `if (!PartnerSyncService.isRunning())`.
  - Added `raw.recycle()` in `AgnnuWidgetStore.readAlbumBitmap` when `rounded != raw`.
  - Verified existing `AgnnuSqlitePlugin.java` (`Executors.newSingleThreadExecutor()`) and adaptive `PartnerSyncService.java` cadence (`baseDelay = interactive ? 15L : 45L`).

---

## 4. Related P3 Reports

- [P3_BENCHMARK_BASELINE.md](file:///Users/anujsandhu/Projects/anvesha/docs/project-audit/P3_BENCHMARK_BASELINE.md)
- [P3_OPTIMIZATION_RESULTS.md](file:///Users/anujsandhu/Projects/anvesha/docs/project-audit/P3_OPTIMIZATION_RESULTS.md)
- [P3_DEVICE_COMPATIBILITY.md](file:///Users/anujsandhu/Projects/anvesha/docs/project-audit/P3_DEVICE_COMPATIBILITY.md)
- [P3_STRESS_TEST_RESULTS.md](file:///Users/anujsandhu/Projects/anvesha/docs/project-audit/P3_STRESS_TEST_RESULTS.md)
