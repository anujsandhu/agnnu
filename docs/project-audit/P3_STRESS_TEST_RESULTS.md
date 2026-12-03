# P3 Stress Test Results

**Version:** `v2.6.5` (Build `39`)  
**Automated Stress Harness:** [agnnu-p3-perf.test.mjs](file:///Users/anujsandhu/Projects/anvesha/scripts/agnnu-p3-perf.test.mjs) & [p3-benchmark.mjs](file:///Users/anujsandhu/Projects/anvesha/scripts/p3-benchmark.mjs)

---

## 1. Stress Test Matrix (Scenarios 1–7)

| Scenario | Workload / Condition | Measured Result | Status |
| :--- | :--- | :--- | :--- |
| 1. Large Chat History (`1,000` msgs) | Merge & window `1,000` messages (merged cap `300`, rendered slice `81`, `visibleLimit = 80`) | `1.42 ms` in V8 (`-68.6%` vs `4.52 ms` baseline); initial DOM render capped at `80` in `WhisperChatModal.jsx` | `PASS` |
| 2. Offline Queue Storm (`150` ops) | `100` messages + `50` rapid mood updates under `CONNECTION_STATE.OFFLINE` | Enqueued `100` messages in `3.67 ms`; coalesced `50` mood updates into `1` op (`101` total queued ops) in `MemoryDatabaseAdapter`; jittered backoff verified (`1000–2000 ms` at step 2) | `PASS` |
| 3. Study Dataset Aggregation (`1,000` logs) | Aggregate subject minutes across `1,000` sessions (`25,000` mins) | `0.91 ms` in V8; `FocusTimerCard` isolated (`memo`) from `StudyTabView` (no 1s parent interval) | `PASS` |
| 4. Rapid Tab Navigation Burst | Repeated tab transitions across `412x915` Chromium CDP viewport (`114` frames) | `54.7 FPS` average, `16.8 ms` P95 frame time, `1 / 114` dropped frames, `0` console errors | `PASS` |
| 5. Media & Cache Lifecycle Churn | Repeated `AlbumPhotoTile` mounts/unmounts & `imageCache` Blob URL tracking | `AbortController` aborts unmounted prefetches; `clearBlobUrlCache` / `revokeCachedMediaUrl` release ObjectURLs; `loadedImgsRef` capped at `20` entries; `AgnnuWidgetStore` recycles intermediate `raw` bitmaps | `PASS` |
| 6. Long-Running `30`-Minute Physical Session | Real Android WebView + `PartnerSyncService` process soak (`dumpsys meminfo`) | Physical device unavailable (`adb not found`) | `UNKNOWN` |
| 7. Weak Cellular / Packet-Loss Reconnect | Real Android radio transition (3G/LTE drop -> online) with Firestore SDK | Real carrier radio harness unavailable | `UNKNOWN` |

---

## 2. Privacy & Telemetry Guardrail Verification

Verified in `agnnu-p3-perf.test.mjs`:
- `setMonitoringEnabled(false)` cleanly halts updates to `perfTelemetry` (`recordScreenTransition('study', 99)` ignored while disabled).
- Re-enabling telemetry (`setMonitoringEnabled(true)`) resumes numeric timing/counter recording (`lastTransitionTab`, `lastTransitionMs`, `imageCacheHits`, `syncAvgMs`) without recording PII, chat payloads, auth tokens, or coordinates.
