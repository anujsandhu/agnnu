# Performance & Rendering Engineering Audit

> **Snapshot:** `2026-12-03T130513Z` · **Revision:** `main@0c0d227` (`v2.6.4`, build `38`)  
> **Device Benchmark Status (`60 FPS` / Perfetto / Memory):** **`UNKNOWN`** — No physical Android Perfetto trace or Chrome DevTools WebView CPU profile has been recorded yet; benchmarks below isolate concrete code-level bottlenecks and define exact measurement steps before refactoring.

---

## 1. Production Bundle Footprint (`dist/assets/`, Total `1,994.95 kB`)

Measured directly from Vite `8.0.3` production output (`29` assets):

| Chunk / Asset | Raw Size | Notes & Optimization Opportunity |
| :--- | :---: | :--- |
| `vendor-firestore-*.js` | `566K` | Eagerly imported on boot path via `src/services/firestore.js`; defer until post-`AppLock` or split Firestore Lite for initial read |
| `index-*.js` | `459K` | Includes monolithic `App.jsx` (`3,102 LOC`), `CoupleSpaceView.jsx` (`3,171 LOC`), V5 offline engine, & `@tanstack/react-query` wrapper |
| `vendor-icons-*.js` | `212K` | Includes **both** `@phosphor-icons/react` and `lucide-react` (single `AlertTriangle` import in `Dialog.jsx:4`) |
| `vendor-react-*.js` | `205K` | React `19.3.1` + `react-dom` |
| `vendor-motion-*.js` | `135K` | Framer Motion `12.38.0` loaded on main path |
| `StudyTabView-*.js` | `82K` | Lazy-loaded, clean code split |
| `index-*.css` | `80K` | Compiled Tailwind CSS 4 |
| `vendor-firebase-core-*.js` | `69K` | Firebase App + Auth |
| Other lazy chunks | ~`186K` | `WhisperChatModal` (`33K`), `AlbumView` (`25K`), `ProfileSettingsView` (`22K`), `DailyCheckinView` (`20K`), `PortraitCanvas` (`16K`), Worker (`1.3K`) |
| `public/` Personal Media | `568K` | 5 portrait JPEGs + `296K` icons/cards (`872.63 kB` total in scanner) |

---

## 2. Investigated Root Causes of Perceived Lag & Battery Drain

### A. React Render & Component Monolith Bottlenecks
1. **Oversized Components (`App.jsx` 3,102 LOC, `CoupleSpaceView.jsx` 3,171 LOC, `StudyTabView.jsx` 1,585 LOC):**
   - `App.jsx` (`741`) holds a root `useEffect` subscribing to `subscribeCoupleState`; every typing event, location ping, presence heartbeat (`every 30s`), or study tick updates top-level `coupleState`, re-evaluating large JSX subtrees cleanly unless memoized per slice.
   - `CoupleSpaceView.jsx` maintains **30+ independent `useState` hooks** (`lines 381-440`) alongside `Reorder.Group` + live `MessagingEngine` + bucket list + love notes + calendar state. Typing inside a quick note or whisper draft re-renders sibling dashboard tiles in the same component.
   - `StudyTabView.jsx` updates `timerState` **every second** (`setInterval(..., 1000)` at line 317) when Focus Timer is running — triggering a full `StudyTabView` + child re-render (`StudyMusicPlayer`, `StudyTabView` cards) every `1000ms` unless timer UI is isolated into its own leaf component (`StudyFocusTimerCard`).

### B. Animation & GPU Compositing Overhead
1. **Residual `backdrop-blur-xl` / `backdrop-blur-md` Layers (`App.jsx` header pills, quick tray/cards):**
   - Fixed modal overlays (`StudyWalkthroughModal`, `Dialog`, `OfflineModal`) were cleaned in `v2.6.4` (`0c0d227`) to remove backdrop blur, **but** `App.jsx` lines `2439–2639` & `2999` still apply **`10` separate `backdrop-blur-xl` / `backdrop-blur-lg` / `backdrop-blur-sm` surfaces** simultaneously on the Portrait/Us shell, plus `AlbumView.jsx` (`3` pills). On Adreno/Mali budget Android WebViews, multiple stacked `backdrop-filter` passes force offscreen GPU readbacks every frame during scroll.
2. **Continuous Motion & `AnimatePresence` Trees:** Large nested `m3CardProps` stagger animations on scroll lists increase first-paint main-thread scripting.

### C. Living Portrait (`PortraitCanvas.jsx`, `1,002 LOC`)
- **What is Good:** Already offloads Sobel edge-detection, vignette masking, and luminance boost cleanly to `src/workers/portraitWorker.js` (`1.3K` transferrable ArrayBuffer) and pre-renders `auraCanvas` vignette + tinted heart sprite cache (`getTintedHeartSprite`).
- **Remaining Gap:** Continuous `requestAnimationFrame` rain/dust loop runs unconditionally while active; pausing or throttling to `30 FPS` when idle/low-battery (`navigator.getBattery()` / WebView paused) cuts GPU draw calls cleanly. Also `tintedHeartSprites` map has no max LRU cap (`Map` grows with color variations).

### D. Firebase & Network Synchronization Overhead
1. **Android `PartnerSyncService` Polling (`4s` / `12s`):** `PartnerSyncService.java:122` polls `appSettings/coupleSignals` every **4 seconds** when screen is interactive (`~900` reads/hour) and **12 seconds** when screen is off (`~300` reads/hour).
2. **Unbounded Firestore Listeners (`src/services/firestore.js`):** `subscribeFirestorePortraits` (`line 240`), `subscribeBucketList` (`line 1386`), `subscribeLoveNotes` (`line 1513`), and `subscribeSpecialDates` (`line 1598`) attach listeners without `limit()`, loading entire historical collections on boot.
3. **Dual-Write `mirrorSignalToLegacy`:** Doubles Firestore write operations and causes redundant `unsubLive` + `unsubSignals` emission cascades on every ping/location/mood change.

### E. Images & Memory Lifecycle
- **`PERF-BLOB-LEAK` (`src/utils/imageCache.js:49,100`):** `blobUrlCache` caches `URL.createObjectURL(blob)` in memory and `mediaBlobs` in IndexedDB evicts at `60` entries, **but never calls `URL.revokeObjectURL()`** on evicted/replaced URLs.
- **Synchronous DataURL Resize Fallback:** `compressImageForCache` runs on main UI thread via `canvas.toDataURL` (`quality 0.9`, `maxDim 1600`) before upload instead of `createImageBitmap` + `OffscreenCanvas` in Web Worker.
- **Missing Thumbnail Tier:** Album & Daily Check-in grids render full uploaded `1600px` Cloudinary URLs without Cloudinary transform params (`w_400,q_auto,f_auto`) for thumbnails.

---

## 3. Target Baseline Benchmarking Protocol (Before Phase B Changes)

Do **not** claim FPS or boot improvements without capturing real measurements first using:
1. **Perfetto + Android Studio Profiler (Pixel / mid-range Snapdragon/Dimensity APK):**
   - Measure cold start to first interactive frame (`AppLock` -> `Us` tab), 95th percentile frame duration (`< 16.6ms` for 60 FPS / `< 8.3ms` for 120 Hz), and WebView GPU compositing time while scrolling `CoupleSpaceView` and `AlbumView`.
2. **Chrome DevTools Performance Trace (USB Debugging WebView):**
   - Record React commit counts during: (a) incoming whisper message, (b) Focus Timer 1s ticks, (c) drag reordering Us tiles.
3. **Lighthouse / Bundle Telemetry:** Compare `recordStartupReady()` (`bootMs` in `useAppStore`) across 10 cold launches.
