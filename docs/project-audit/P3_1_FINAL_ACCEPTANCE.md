# Agnnu Phase P3.1 Final Acceptance Report

**Project:** Agnnu (`v2.6.5`, Android `versionCode 39`)  
**Baseline:** `main@cc815f3` · **P3 Audit:** `1bc42b8` · **P3.1 Closure:** Current verified workspace build  
**Audit Date:** `2026-12-03`

---

## 1. Final P3.1 Acceptance Matrix

| Area | Requirement | Evidence Summary | Status |
| :--- | :--- | :--- | :--- |
| Heap regression | Root cause identified or explicitly unresolved | Identified via V8 `takeHeapSnapshot` diff + `20` forced-GC runs: `40.47→48.07 MB` was uncollected major GC inside `p3-benchmark.mjs` (`9.74 MB` P50 / `11.10 MB` P95 post-GC) + V8 JIT code objects (`+2.30 MB`); fixed `SwipeableBubble` timer cleanup & shared IDB handle | `PASS` *(Chromium CDP)* / `UNKNOWN` *(Android native PSS)* |
| Sentry | Network behavior verified | `VITE_SENTRY_DSN` unset: `0` Sentry chunk requests cold & post-unlock; `VITE_SENTRY_DSN` set: `0` eager requests, `1` deferred idle fetch (`+453 ms`), `0` duplicates, full PII scrubbing | `PASS` |
| Rendering | Repeatable navigation measurements | Warm 10-round CDP nav (`740` frames): **`60.0 FPS`**, `16.75 ms` avg P95 (`16.8 ms` max), **`0 / 740` dropped frames**, `0` long tasks, `0` CLS after preloading & memoizing `StudyTabView` | `PASS` *(Chromium 60 Hz)* / `UNKNOWN` *(Android `gfxinfo`)* |
| Firestore | Legacy producer/consumer compatibility proven | Mapped all writers/readers (`coupleLive`, `coupleSignals`, `dailyAnswers`) + all 3 Android Java services (`PartnerSyncService`, `AgnnuCoupleWidgetProvider`, `AgnnuSyncWorker`); proved `coupleSignals` + `pickNewerPartnerMap` compatibility without destructive removals | `PASS` |
| Android | Device frame and memory profiling | Gradle unit tests & AndroidTest compilation passed; Release R8 `.aab` packaged. Physical device profiling (`am start -W`, `gfxinfo`, `meminfo`, Perfetto, `connectedDebugAndroidTest`) blocked by `adb: not found` | `UNKNOWN` *(Hardware unavailable)* |
| Memory soak | 30-minute stability | Chromium 92s / 36 heavy multi-modal cycles plateaued (`12.94→14.07 MB`, `1470` Blink / `926` live DOM nodes constant, `575` listeners constant, `0` errors); true 30-min physical Android session requires attached device | `PASS` *(Chromium accelerated soak)* / `UNKNOWN` *(30-min Android hardware)* |
| Offline | Recovery and queue integrity | Verified online↔offline transition, DNS/503 transient backoff, attempt-8 failure ceiling (no infinite loops), `IN_FLIGHT` mid-sync crash recovery, SHA-256 attachment dedupe, and single-flight drain coalescing in `agnnu-p3-perf.test.mjs` & `agnnu-v5.test.mjs` | `PASS` |
| Regression | All automated tests pass | `49 / 49` Node tests passing across 5 suites (`project-intelligence`, `v4`, `v5`, `security`, `p3/p3.1-perf`) + `eslint` `0` errors | `PASS` |
| Build | Production and Android release build pass | `vite build` (`19.34s`), `./gradlew testDebugUnitTest compileDebugAndroidTestJavaWithJavac`, and `npm run android:aab` + `release:pack` (`release/agnnu-v2.6.5-play.aab`) all passed | `PASS` |
| Security | No new security regression | `npm audit --json`: `0` vulnerabilities (`386` deps); `agnnu-security.test.mjs` passing; zero secrets in client bundles; monitoring PII scrubber expanded | `PASS` |

---

## 2. Unresolved Items & Next Action Outside Sandbox

1. **Physical Android Hardware Acceptance (`UNKNOWN`):** Connect a physical Android 10–15 device via `adb` and run the commands documented in [P3_1_ANDROID_DEVICE_BENCHMARK.md](file:///Users/anujsandhu/Projects/anvesha/docs/project-audit/P3_1_ANDROID_DEVICE_BENCHMARK.md) (`am start -W`, `dumpsys gfxinfo framestats`, 30-minute `dumpsys meminfo`, `./gradlew connectedDebugAndroidTest`) to convert hardware acceptance cells from `UNKNOWN` to verified `PASS`.
