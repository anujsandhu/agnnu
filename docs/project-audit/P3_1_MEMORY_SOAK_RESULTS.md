# P3.1 Chromium Soak & Weak-Network Recovery Results

**Target:** `Agnnu v2.6.5` (Build `39`)  
**Soak Script:** [p3-1-verify.mjs](file:///Users/anujsandhu/Projects/anvesha/scripts/p3-1-verify.mjs) · **Output:** [p3-1-verification.json](file:///Users/anujsandhu/Projects/anvesha/project-intelligence/reports/p3-1-verification.json)  
**Weak-Network Automated Suite:** [agnnu-p3-perf.test.mjs](file:///Users/anujsandhu/Projects/anvesha/scripts/agnnu-p3-perf.test.mjs) & [agnnu-v5.test.mjs](file:///Users/anujsandhu/Projects/anvesha/scripts/agnnu-v5.test.mjs)

---

## 1. Sustained Chromium Navigation & Modal Soak (`PASS` — Browser Simulation)

Notice: Because physical Android hardware is unavailable (`adb not found`), real 30-minute Android process PSS/ANR/WebView soak remains `UNKNOWN` and is separated cleanly from this Chromium CDP soak test (`92` continuous seconds executing **`36` full active multi-modal user cycles** = `144` tab switches + `36` Focus Timer toggles + `36` Album Lightbox open/closes + `36` Whisper Chat modal open/closes).

| Elapsed (s) | Completed Full Cycles | Post-GC Heap (`MB`) | Heap Total (`MB`) | Blink DOM Nodes | Live DOM Nodes | Open Dialogs | JS Listeners |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `3 s` | `1` | `12.94` | `13.89` | `1,470` | `926` | `0` | `575` |
| `18 s` | `7` | `13.34` | `14.64` | `1,470` | `926` | `0` | `575` |
| `33 s` | `13` | `13.66` | `15.14` | `1,470` | `926` | `0` | `577` |
| `49 s` | `19` | `13.82` | `15.39` | `1,470` | `926` | `0` | `575` |
| `64 s` | `25` | `13.93` | `15.39` | `1,470` | `926` | `0` | `575` |
| `79 s` | `31` | `14.01` | `15.64` | `1,470` | `926` | `0` | `575` |
| `92 s` | `36` | `14.07` | `15.64` | `1,470` | `926` | `0` | `575` |

- **DOM Node Growth Across 36 Heavy Cycles:** `0` (`1,470` → `1,470` Blink nodes; `926` → `926` live nodes).
- **Event Listener Growth:** `0` (`575` → `575` listeners).
- **Memory Trend:** Curves smoothly into plateau (`13.93` → `14.01` → `14.07 MB` across the final `28 s`), consistent with V8 JIT optimization caches (~14 MB vs `11.23 MB` cold dashboard).
- **Crashes / Runtime Exceptions:** `0`.
- **Blob Cache Bounds:** Verified in `agnnu-p3-perf.test.mjs` (`MAX_MEMORY_BLOB_URLS = 48` + `URL.revokeObjectURL` on eviction + `clearBlobUrlCache()`).
- **30-Minute Physical Android WebView / PSS / Thermal Soak:** `UNKNOWN` (`adb not found`).

---

## 2. Weak Network & Offline Recovery Verification (`PASS` — Deterministic Suite)

Executed across [agnnu-p3-perf.test.mjs](file:///Users/anujsandhu/Projects/anvesha/scripts/agnnu-p3-perf.test.mjs) and [agnnu-v5.test.mjs](file:///Users/anujsandhu/Projects/anvesha/scripts/agnnu-v5.test.mjs):

| Failure / Recovery Condition | Verified Behavior | Status |
| :--- | :--- | :--- |
| Online → Offline → Online | Messages & attachments enqueue immediately in `LocalDatabase`; UI updates optimistically and drains on reconnect | `PASS` |
| Temporary DNS / 503 failure (`DNS_PROBE_FINISHED_NO_INTERNET`) | `evaluateFailure` schedules bounded exponential backoff (`calculateBackoffMs` `0.5x–1.0x` jitter, max `120s`) into `RETRY_WAIT` | `PASS` |
| No Infinite Retry Loop (`attempts >= 8`) | Transitions operation cleanly to `FAILED` on attempt `8` (`fatal: true`) without discarding local message or attachment | `PASS` |
| App Kill / Backgrounding Mid-Sync (`IN_FLIGHT`) | `SyncQueue.recoverInterrupted()` resets orphaned `IN_FLIGHT` ops to pending and delivers cleanly on reboot | `PASS` |
| Concurrent Duplicate `drainQueue()` Calls | Single-flight `activeDrainPromise` locking ensures `3` simultaneous `drainQueue()` calls yield exactly `1` remote delivery | `PASS` |
| Offline 150-Op Stress + Coalescing | `100` messages + `50` rapid mood updates coalesce cleanly into `101` queued ops (`3.77 ms` enqueue in V8) | `PASS` |
| Real Physical Cellular Radio Drop / Reconnect | Not testable without physical Android device | `UNKNOWN` |
