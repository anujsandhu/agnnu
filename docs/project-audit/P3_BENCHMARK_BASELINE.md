# P3 Benchmark Baseline (`main@cc815f3`)

**Captured At:** `2026-12-03T14:36:45.412Z`  
**App Version:** `v2.6.5` (Build `39`)  
**Benchmark Script:** [p3-benchmark.mjs](file:///Users/anujsandhu/Projects/anvesha/scripts/p3-benchmark.mjs)  
**Raw Snapshot JSON:** [p3-baseline-snapshot.json](file:///Users/anujsandhu/Projects/anvesha/project-intelligence/reports/p3-baseline-snapshot.json)

---

## 1. Environment Profile

| Dimension | Measured Value | Status |
| :--- | :--- | :--- |
| Headless Browser Engine | Brave / Chromium (`158.1.100.59`, `412x915` mobile viewport over CDP) | Verified |
| Host OS & Node Runtime | `macOS 27.2.1` (`BuildVersion: 26B131`), `Node v25.8.1` | Verified |
| Vite Build Artifact | `npm run build` (`dist/assets/`, `35` assets) | Verified |
| Physical Android Device (`adb`) | `adb not found` (no USB/wireless Android target connected) | `UNKNOWN` |

---

## 2. Production Bundle Baseline (`dist/assets/`)

- **Total Assets:** `35`
- **Total Size:** `2531.92 KB` raw / `1112.99 KB` gzip
- **JavaScript Total:** `1895.73 KB` raw / `550.44 KB` gzip
- **CSS Total:** `81.66 KB` raw
- **Media Total:** `554.53 KB` raw

### Top JavaScript Chunks (Baseline)

| Chunk | Raw Size | Gzip Size |
| :--- | :--- | :--- |
| `vendor-firestore-edAki6ng.js` | `566.33 KB` | `167.52 KB` |
| `index-92repji3.js` (Entry Bundle) | `432.62 KB` | `125.84 KB` |
| `vendor-icons-z_0ULKKs.js` | `211.45 KB` | `47.41 KB` |
| `vendor-react-DerK_tQJ.js` | `205.10 KB` | `63.37 KB` |
| `vendor-motion-C_qgPHU9.js` | `135.03 KB` | `43.94 KB` |
| `StudyTabView-Cw9OUNEn.js` | `83.85 KB` | `19.47 KB` |
| `vendor-firebase-core-CWQ8f8HF.js` | `69.37 KB` | `20.73 KB` |
| `WhisperChatModal-B9EPo186.js` | `33.49 KB` | `8.53 KB` |
| `AlbumView-CVStMoSl.js` | `24.84 KB` | `7.47 KB` |
| `ProfileSettingsView-CHJEaIOX.js` | `23.59 KB` | `6.03 KB` |

---

## 3. Startup & Rendering Baseline (10 Cold Starts + Warm Start + Tab Navigation)

| Metric | P50 | P95 | Max | Average | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Cold Start Wall (`ms`) | `93.98` | `343.29` | `343.29` | `138.67` | `10` samples, `412x915` |
| First Contentful Paint (`ms`) | `72.00` | `343.29` | `343.29` | `133.92` | `10` samples |
| Time to Interactive (`ms`) | `93.98` | `343.29` | `343.29` | `138.67` | `10` samples |
| JS Heap Used (`MB`) | `26.22` | `40.47` | `40.47` | `25.98` | `10` samples |
| DOM Node Count | `793` | `793` | `793` | `792` | Locked + landing shell |
| Warm Start Wall (`ms`) | — | — | `340.13` | `340.13` | Cached browser context |
| Console Errors | — | — | `0` | `0` | Zero runtime exceptions |

### Tab Navigation Frame Profile (Baseline)

- **Average FPS:** `21.9 FPS`
- **P50 Frame Duration:** `16.7 ms`
- **P95 Frame Duration:** `216.6 ms` *(severe layout stall under `AnimatePresence mode="popLayout"`)*
- **Dropped Frames:** `17 / 114` (`14.9%`)
- **Unlocked Dashboard DOM Nodes:** `302`

---

## 4. Node V8 Micro-Benchmarks (Baseline)

| Workload | Measured Latency | Throughput / Notes |
| :--- | :--- | :--- |
| `chat1kMergeAndWindowMs` | `4.52 ms` | Merged cap `300`, rendered window `81` entries |
| `study1kStatsMs` | `0.92 ms` | `25,000` computed study minutes |
| `offline100MsgsEnqueueMs` | `3.70 ms` | `100` local-first queued ops in `MemoryDatabaseAdapter` |

---

## 5. Physical Hardware Baseline Gaps (`UNKNOWN`)

Because `adb` and a physical Android device were unavailable during this run, the following hardware baselines remain `UNKNOWN`:
- Android Cold/Warm WebView splash-to-first-frame timing via `am start -W` / Perfetto.
- Real Mali/Adreno GPU frame histogram (`dumpsys gfxinfo com.anvesha.iloveyou`).
- Native PSS / Dalvik / GL / Ashmem memory residency over 30 minutes.
- Real Android `PartnerSyncService` wakeups and cellular packet-loss reconnect latency.
