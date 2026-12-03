# Technology Stack Evaluation

> **Snapshot:** `2026-12-03T130513Z` · **Revision:** `main@0c0d227` (`v2.6.4`, build `38`)  
> Every technology below was verified directly against `package.json`, `vite.config.js`, `android/app/build.gradle`, and `src/`.

## Classification Legend
- **Already Implemented:** Actively imported and used in core runtime paths.
- **Required to Improve:** Installed or integrated, but has measurable performance, security, or completeness gaps.
- **Optional Enhancement:** Useful later after core stability/performance phases, not required now.
- **Redundant:** Overlaps another actively used library with high bundle/maintenance cost.
- **Not Recommended:** Unnecessary complexity or ecosystem mismatch for a 2-person private Android/PWA app.

---

## Complete Stack Evaluation Matrix

| Technology | Version / Status in Repo | Classification | Compatibility & Bundle Impact | Performance & Maintenance Assessment | Action |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **React** | `19.3.1` (`react-dom` `19.3.1`) | **Required to Improve** | Core (`vendor-react`: `205K`) | Functional, but huge monolith components (`App.jsx` 3.1k LOC, `CoupleSpaceView.jsx` 3.1k LOC) trigger cascading renders. Needs component splitting + `React.memo`/selectors. | Keep, decompose monoliths |
| **Vite** | `8.0.3` (Rolldown chunks) | **Already Implemented** | Build tool (`57s` full build, manual chunking enabled) | Excellent ES2022 bundling and chunk control. Good long-term baseline. | Keep |
| **Tailwind CSS** | `4.2.2` (`@tailwindcss/vite`) | **Already Implemented** | Compiled CSS (`index.css` bundle: `80K`) | Fast utility styling; replace residual modal `backdrop-blur-*` on low-end Android GPUs cleanly with solid dims (`0c0d227` started this). | Keep |
| **Motion (Framer Motion)** | `12.38.0` | **Required to Improve** | Core animation (`vendor-motion`: `135K`) | Used cleanly in `M3` cards, `QuickTraySheet`, `WhisperChatModal`, `StudyTabView`. Excessive `AnimatePresence` + `layout` animations on long lists hurts WebView frame times. | Keep as **sole** declarative gesture/UI animation lib; reduce simultaneous nodes |
| **GSAP** | Not installed | **Not Recommended** | Adds ~`70K+` JS + imperative DOM lifecycle conflicts | Motion 12 + Web Animations + CSS already handle UI transitions & timelines cleanly; GSAP duplicates Motion without gain. | Do **not** install |
| **React Spring** | Not installed | **Not Recommended** | Physics runtime overlapping Motion 12 springs | Motion 12 already supplies spring physics (`useMotionValue`, `useTransform`, `SPRING_CONFIGS`). Installing React Spring creates redundant bundle bloat. | Do **not** install |
| **Rive** | Not installed | **Optional Enhancement** | Adds WASM/Canvas runtime (~`150K+`) | Helpful only for bespoke interactive vector mascots in Phase E; use lightweight inline 3D SVGs (`Icons3D.jsx`) until interactive art needs state machines. | Defer to Phase E if bespoke mascot needed |
| **Lottie** | Not installed | **Not Recommended** | Adds JSON player (`dotlottie`/`lottie-web` ~`140K–250K`) | Custom clay 3D SVGs (`Icons3D.jsx`) + `canvas-confetti` (`10K`) already cover celebrations with tiny payload and zero parser lag. | Do **not** install |
| **Zustand** | `5.1.0` | **Already Implemented** | Tiny store (`useAppStore.js`, 48 LOC) | Fast, selector-friendly state for `syncStatus`, `connectionState`, telemetry, and prefs. Underutilized—could absorb `App.jsx` live slices cleanly. | Keep & expand selectively |
| **TanStack Query** | `5.108.4` | **Redundant** | Wraps entire `main.jsx` (`QueryClientProvider`) for **1 query** (`App.jsx:1324`) | Firestore `onSnapshot` + `SyncEngine` + `LocalDatabase` already own server state and caching. Removing this single `useQuery` saves provider weight & complexity. | **Remove** (replace 1 update fetch with plain async effect/Zustand) |
| **Dexie.js** | `4.4.7` | **Already Implemented** | IndexedDB persistence (`DexieAdapter.js`) | Solid schema-versioned Web/PWA fallback store backing `LocalDatabase`. Well suited for browser offline sync. | Keep for PWA/Web |
| **Android SQLite (`AgnnuSqlitePlugin`)** | Custom Java (`257` LOC) vs `@capacitor-community/sqlite` | **Required to Improve** | Zero extra JS npm overhead (`agnnu_offline_v5.db`) | Clean custom KV SQLite bridge; needs background thread execution in Java (`ExecutorService`) so large `queryRecords`/`bulkPut` calls never block Capacitor bridge threads, plus `LIMIT/WHERE` pushed to SQL instead of JS linear scan. | Keep custom plugin, move queries off UI thread + index SQL queries |
| **Capacitor Haptics** | `9.0.0` | **Already Implemented** | Native bridge (`src/utils/haptics.js`) | Clean light/medium/selection wrapper with vibration fallback. | Keep |
| **Cloud Firestore (`firebase`)** | `13.4.0` | **Required to Improve** | Huge chunk (`vendor-firestore`: `566K`, 5 high npm CVEs via `@grpc/grpc-js`) | Persistent multi-tab IndexedDB cache active, but lazy-loading Firestore after `AppLock` and bounding collection queries (`portraits`, `bucketList`, `loveNotes`) is essential for startup latency & cost. | Keep, upgrade tree & lazy-load + bound queries |
| **Firebase Cloud Messaging (FCM)** | **NOT Implemented** (`google-services.json` missing) | **Required to Improve** | Critical native gap | Needed urgently to eliminate `4s/12s` HTTP background polling in `PartnerSyncService.java`, saving battery and ~`21.6k` reads/day. | Implement in Phase C/F |
| **Web Workers** | Built-in (`portraitWorker.js`) | **Required to Improve** | Lightweight (`1.3K` worker chunk) | Successfully offloads Living Portrait luminance/Sobel pixel preprocessing. Can also offload JSON compression or search filtering if album/chat scales. | Keep |
| **Sentry** | `@sentry/react` `11.22.0` | **Required to Improve** | Initialized in `monitoring.js` (`70` LOC) | Good privacy scrubber (`scrubSensitiveEvent`), **but inactive** because `VITE_SENTRY_DSN` is unset in `.env` and CI, and Android Java native crashes are uncaptured. | Configure DSN + add Crashlytics or Sentry Android |
| **Perfetto / Android Profiler** | External tooling | **Required to Improve** | Zero bundle cost | Must be run on physical Android devices to replace estimated FPS/memory assumptions with real trace baselines. | Use in Phase B benchmarks |
| **Android WorkManager** | `androidx.work:work-runtime:2.10.0` | **Required to Improve** | Java native (`AgnnuSyncWorker.java`) | Enforces `NetworkType.CONNECTED` periodic check cleanly, but `doWork()` currently checks widget/release only and does **not** flush JS/SQLite `syncQueue` mutations when app is terminated! | Complete native outbox flush (with Firebase ID token) |
| **Icon Libraries (`@phosphor-icons/react` + `lucide-react`)** | Phosphor `2.1.10` + Lucide `1.12.0` | **Redundant (`lucide-react`)** | `vendor-icons`: `212K` | `lucide-react` is imported solely for `AlertTriangle` in `Dialog.jsx:4`. Replacing that 1 icon with Phosphor `Warning` eliminates an entire icon package from Vite's module graph (~7,600 transformed files observed in build logs!). | **Remove `lucide-react`** |
