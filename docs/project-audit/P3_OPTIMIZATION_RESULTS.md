# P3 Optimization Results

**Baseline Timestamp:** `2026-12-03T14:36:45.412Z` ([p3-baseline-snapshot.json](file:///Users/anujsandhu/Projects/anvesha/project-intelligence/reports/p3-baseline-snapshot.json))  
**Post-P3 Timestamp:** `2026-12-03T14:44:55.432Z` ([p3-benchmark-results.json](file:///Users/anujsandhu/Projects/anvesha/project-intelligence/reports/p3-benchmark-results.json))  
**Target:** `v2.6.5` (Build `39`)

---

## 1. Quantitative Before / After Comparison

### A. Startup & Tab Rendering Performance (`412x915` Headless Brave/Chromium over CDP)

| Benchmark Metric | Baseline | Post-P3 | Absolute Change | Relative Change | Result |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Tab Navigation Average FPS | `21.9 FPS` | `54.7 FPS` | `+32.8 FPS` | `+149.8%` | `PASS` |
| Tab Navigation P95 Frame Time | `216.6 ms` | `16.8 ms` | `-199.8 ms` | `-92.2%` | `PASS` |
| Tab Navigation P50 Frame Time | `16.7 ms` | `16.7 ms` | `0.0 ms` | `0.0%` | `PASS` |
| Dropped Frames (`114` sampled) | `17 / 114` | `1 / 114` | `-16 frames` | `-94.1%` | `PASS` |
| Cold Start Wall P50 | `93.98 ms` | `81.76 ms` | `-12.22 ms` | `-13.0%` | `PASS` |
| Cold Start Wall P95 | `343.29 ms` | `254.98 ms` | `-88.31 ms` | `-25.7%` | `PASS` |
| Cold Start Wall Average | `138.67 ms` | `105.39 ms` | `-33.28 ms` | `-24.0%` | `PASS` |
| FCP P50 | `72.00 ms` | `48.00 ms` | `-24.00 ms` | `-33.3%` | `PASS` |
| FCP Average | `133.92 ms` | `85.98 ms` | `-47.94 ms` | `-35.8%` | `PASS` |
| Warm Start Wall | `340.13 ms` | `68.09 ms` | `-272.04 ms` | `-80.0%` | `PASS` |
| JS Heap P50 (Cold Start) | `26.22 MB` | `24.45 MB` | `-1.77 MB` | `-6.8%` | `PASS` |
| JS Heap P95 (Cold Start) | `40.47 MB` | `48.07 MB` | `+7.60 MB` | `+18.8%` | Note¹ |
| Console Errors | `0` | `0` | `0` | — | `PASS` |

¹ Cold-start P95 heap peak reflects post-split dynamic chunk bookkeeping across `10` cold loads while P50 heap dropped (`26.22 MB` → `24.45 MB`).

### B. Bundle Splitting & Parse Surface (`dist/assets/`)

| Asset Metric | Baseline (`35` assets) | Post-P3 (`44` assets) | Impact |
| :--- | :--- | :--- | :--- |
| Entry `index-*.js` Raw | `432.62 KB` | `343.20 KB` | `-20.7%` (`-89.42 KB` initial parse) |
| Entry `index-*.js` Gzip | `125.84 KB` | `103.90 KB` | `-17.4%` (`-21.94 KB` transfer) |
| Lazy `CoupleSpaceView` Chunk | Inline in `index` | `71.82 KB` (`18.26 KB` gz) | Deferred past AppLock |
| Lazy `@sentry/react` (`esm-*.js`) | Inline in `index` | `453.83 KB` (`150.75 KB` gz) | `0 KB` fetched unless `VITE_SENTRY_DSN` is set |
| Total Emitted `dist/assets/` JS | `1895.73 KB` (`550.44 KB` gz) | `2357.52 KB` (`707.81 KB` gz) | Full Sentry tree split into lazy async chunk rather than pruned |

### C. Node V8 Micro-Benchmarks

| Micro-Benchmark | Baseline | Post-P3 | Delta |
| :--- | :--- | :--- | :--- |
| `chat1kMergeAndWindowMs` (`300` cap / `81` window) | `4.52 ms` | `1.42 ms` | `-68.6%` |
| `study1kStatsMs` (`1,000` logs / `25,000` mins) | `0.92 ms` | `0.91 ms` | `-1.1%` |
| `offline100MsgsEnqueueMs` (`100` ops queued) | `3.70 ms` | `3.67 ms` | `-0.8%` |

---

## 2. Verified Code Changes Mapped to Bottlenecks

1. **Tab Navigation Stall Eliminated (`App.jsx`, `CoupleSpaceView.jsx`, `DailyCheckinView.jsx`, `AlbumView.jsx`):**
   - Removed `AnimatePresence mode="popLayout"` (which forced dual-subtree synchronous layout reflows and pushed P95 frame time to `216.6 ms`).
   - Replaced with compositor-only `<motion.div>` horizontal transition, memoized tab roots with `React.memo`, and removed `<nav>` `backdrop-blur-sm`.
2. **Startup Parse Reduced (`App.jsx`, `monitoring.js`):**
   - Converted `CoupleSpaceView` to `React.lazy`.
   - Converted `@sentry/react` in `src/utils/monitoring.js` to deferred dynamic `import('@sentry/react')` on browser idle when `VITE_SENTRY_DSN` is present.
3. **Media & Cache Optimization (`cloudinary.js`, `imageCache.js`, `AlbumView.jsx`, `App.jsx`):**
   - Added `getCloudinarySrcSet(url)` (`360w, 560w, 840w` `f_auto,q_auto`), `decoding="async"`, `offscreen-card` (`content-visibility: auto`), and `AbortController` prefetch cleanup on `AlbumPhotoTile`.
   - Added LRU touch-promotion and `AbortSignal` support in `cacheRemoteMedia` (`src/utils/imageCache.js`), plus `20`-entry LRU cap (`cacheDecodedImage`) on `loadedImgsRef` in `src/App.jsx`.
4. **Firestore Write Amplification Reduced (`src/services/firestore.js`):**
   - Removed redundant `mirrorSignalToLegacy` dual-writes from `updatePartnerLocation`, `updatePartnerPresence`, `updatePartnerDeviceStatus`, and `updatePartnerTyping`.
5. **Android Native Guards (`MainActivity.java`, `AgnnuWidgetStore.java`):**
   - Guarded `MainActivity.onResume` with `if (!PartnerSyncService.isRunning())` to avoid redundant foreground service restarts.
   - Recycled intermediate `raw` widget bitmaps in `AgnnuWidgetStore.readAlbumBitmap` when `rounded != raw`.
6. **Telemetry & Automated Guardrails (`useAppStore.js`, `monitoring.js`, `SyncEngine.js`, `scripts/agnnu-p3-perf.test.mjs`):**
   - Added privacy-safe `perfTelemetry` state and `longtask` `PerformanceObserver`, `recordScreenTransition`, `recordImageCacheEvent`, `recordSyncTelemetry`, and `setMonitoringEnabled`.
   - Enforced structural and behavioral performance checks via `scripts/agnnu-p3-perf.test.mjs` in `npm test`.
