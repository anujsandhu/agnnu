# P3.1 Memory Investigation Report

**Target:** `Agnnu v2.6.5` (Build `39`) · Pre-P3.1 `1bc42b8` → Post-P3.1 working build  
**Environment:** Brave / Chromium `158.1.100.59` Headless (`412x915` CDP), `macOS 27.2.1`, `Node v25.8.1`  
**Raw Evidence:** [p3-1-diagnostics.json](file:///Users/anujsandhu/Projects/anvesha/project-intelligence/reports/p3-1-diagnostics.json), [p3-1-verification.json](file:///Users/anujsandhu/Projects/anvesha/project-intelligence/reports/p3-1-verification.json)  
**Hardware Device Trace Dependency:** Physical Android `dumpsys meminfo` / Profiler remains `UNKNOWN` (`adb not found`).

---

## 1. Investigation Statement

Phase P3 reported cold-start JS heap P95 moving from `40.47 MB` (baseline `cc815f3`) to `48.07 MB` while P50 improved from `26.22 MB` to `24.45 MB`. P3.1 audited whether that `+7.60 MB` P95 delta came from a real memory leak, chunk retention, DOM node buildup, or uncollected GC across repeated `Page.navigate` runs.

---

## 2. Methodology & Controlled Experiments

1. **20 Clean Cold Runs with Pre-GC & Forced Major GC (`HeapProfiler.collectGarbage`):**
   Compared uncollected `JSHeapUsedSize` (reproducing `p3-benchmark.mjs`) against post-GC `JSHeapUsedSize`, Blink DOM node counters, and `jsEventListeners`.
2. **V8 Heap Snapshot Constructor Diff (`HeapProfiler.takeHeapSnapshot`):**
   Captured full V8 heap histograms before and after `30` repeated full navigation cycles (`120` tab switches) post-GC to isolate retained object constructors (`>= 20 KB` or `>= 250` instances).
3. **Component & Modal Lifecycle Tracking:**
   Measured post-GC heap, Blink DOM counters (`nodes`), live document DOM nodes (`querySelectorAll('*').length`), open dialogs (`[role="dialog"]`), and `jsEventListeners` across: Startup → `Study` → `Daily` → `Album` → Album Lightbox open & close → `Us` → `WhisperChatModal` open & close.

---

## 3. Raw Measurements & Findings

### A. 20 Cold Starts (Pre-GC vs Forced Post-GC)

| Measurement Mode (`n = 20`) | P50 | P95 | Min | Max | Avg | DOM Nodes (P50) | JS Listeners (P50) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Pre-GC (`p3-1-diagnostics.json`) | `17.59 MB` | `18.31 MB` | `16.31 MB` | `18.80 MB` | `17.56 MB` | — | — |
| Post-GC (`p3-1-diagnostics.json`) | `8.08 MB` | `8.09 MB` | `8.01 MB` | `14.41 MB` | `8.39 MB` | `1,072` | `522` |
| Post-GC (`p3-1-verification.json`) | `9.74 MB` | `11.10 MB` | `9.70 MB` | `11.22 MB` | `9.99 MB` | `1,297` | `534` |
| Uncollected 10-nav `p3-benchmark.mjs` (`post-p3-1`) | `26.71 MB` | `43.18 MB` | — | `43.18 MB` | `26.18 MB` | `802` | — |

### B. V8 Heap Snapshot Diff Across `30` Navigation Rounds (`120` Tab Switches)

Out of `+2.79 MB` total post-GC heap growth after `30` warm navigation rounds (`10.95 MB` → `13.74 MB`), **`2,354 KB` (`84.4%`)** was V8 Maglev/TurboFan JIT compilation metadata rather than JavaScript application objects:
- `code:system / InstructionStream`: `+1,636.0 KB` (`+1,427`)
- `code:system / TrustedByteArray`: `+355.7 KB` (`+3,126`)
- `code:system / ProtectedFixedArray`: `+117.4 KB` (`+545`)
- `code:system / FeedbackVector`: `+107.3 KB` (`+866`)
- `native:system / WeakArrayList`: `+103.8 KB` (`+1,098`)
- `code:system / Code`: `+100.3 KB` (`+1,427`)
- App-level JS `object:Object`: only `+34.4 KB` total.

### C. Tab & Modal Unmount Lifecycle (`p3-1-verification.json`)

| Checkpoint | Post-GC Heap (`MB`) | Blink Nodes | Live DOM Nodes | Open Dialogs | JS Event Listeners |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `dashboardStartup` (`Us`) | `9.80` | `1,291` | `926` | `0` | `539` |
| `afterStudy` | `9.84` | `547` | `428` | `1` *(tour)* / closed on subsequent | `442` |
| `afterDaily` | `9.72` | `542` | `412` | `0` | `460` |
| `afterAlbum` | `14.64` | `608` | `316` | `0` | `685` |
| `albumModalOpen` | `12.03` | `641` | `348` | `0` | `527` |
| `albumModalClosed` | `12.07` | `592` | `309` | `0` | `576` |
| `afterReturnUs` | `10.92` | `1,470` | `926` | `0` | `575` |
| `whisperModalOpen` | `12.28` | `2,171` | `1,472` | `1` | `751` |
| `whisperModalClosed` | `11.27` | `1,470` | `926` | `0` | `575` |

---

## 4. Confirmed Root Cause & Fixes Applied

- **Root Cause of `40.47 -> 48.07 MB` P95 Delta:** In `scripts/p3-benchmark.mjs`, `10` back-to-back `Page.navigate` runs inside a single Chromium tab executed without calling `HeapProfiler.collectGarbage()`, allowing V8 to defer major GC sweeps past `40 MB` alongside minor split-module wrapper allocations. When forced GC runs across `20` cold loads, heap P95 is **`11.10 MB`** (`9.74 MB` P50).
- **Fixes Applied During Investigation:**
  1. Cleaned up unmounted `SwipeableBubble` timers (`tapTimerRef`, `burstTimerRef`) in [WhisperChatModal.jsx](file:///Users/anujsandhu/Projects/anvesha/src/components/WhisperChatModal.jsx).
  2. Reused a single shared IndexedDB handle (`cachedDbPromise`) in [imageCache.js](file:///Users/anujsandhu/Projects/anvesha/src/utils/imageCache.js) while preserving the `MAX_MEMORY_BLOB_URLS = 48` + `URL.revokeObjectURL` LRU limit.
  3. Made `CameraCaptureModal` lazy inside [ProfileSettingsView.jsx](file:///Users/anujsandhu/Projects/anvesha/src/components/ProfileSettingsView.jsx).
- **Test Evidence & Acceptance Status:** `PASS` for Chromium CDP & Node (`agnnu-p3-perf.test.mjs`); `UNKNOWN` for physical Android PSS/native heap.
