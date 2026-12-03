# P3.1 Android Device & 60 FPS Rendering Validation Report

**Target:** `Agnnu v2.6.5` (Android `versionCode 39`, `applicationId "agunnu.vercel.app"`, `minSdkVersion 26`, `targetSdkVersion 36`, `compileSdkVersion 37`)  
**ADB Device Check Executed (`2026-12-03`):**
- `which adb` → `adb: not found`
- `adb devices -l` → `command not found: adb`

---

## 1. Honest Separation: Software Simulation vs Physical Hardware

Because neither `adb` nor an attached Android 10–15 device / AVD exists in this workspace, **all physical Android hardware runtime metrics are explicitly classified `UNKNOWN`** per P3.1 acceptance rules. Meanwhile, Android Gradle compilation/unit-tests, R8 release AAB packaging, and real headless Chromium (`412x915` mobile viewport) navigation profiling ran directly and passed.

### A. Verified Local Build & Chromium Navigation Closing the 60 FPS Gap (`PASS`)

| Navigation Benchmark (Chromium `412x915` CDP) | Pre-P3 (`cc815f3`) | Post-P3 | Post-P3.1 (Preload + `StudyTabView` `memo`) | Status |
| :--- | :--- | :--- | :--- | :--- |
| Repeatable Warm Nav Rounds (10 rounds, 740 frames) | — | `58.38 FPS` (`3 / 740` drops; `200.1 ms` max) | **`60.00 FPS` (`0 / 740` drops; `16.8 ms` max)** | `PASS` |
| Warm Nav P50 / P95 Frame Time | `16.7` / `216.6 ms` | `16.7` / `16.8 ms` | **`16.7` / `16.7–16.8 ms` (`16.75 ms` avg)** | `PASS` |
| Main-Thread Long Tasks & CLS (10 Nav Rounds) | — | — | **`0` long tasks (`[]`), `0` CLS (`0`)** | `PASS` |
| Immediate Post-Unlock Transition (`<600ms`, before idle preload) | `21.9 FPS` | `54.7 FPS` (`1` drop) | `53.4 FPS` (`2` drops; `16.8 ms` P95) | Bounded¹ |

¹ In standard 60 Hz Chromium v-sync (`1000/60 = 16.67 ms`), steady zero-jank frame deltas measure `16.7–16.8 ms` (`60.0 FPS`, `0` dropped frames $> 20\text{ ms}$, `0` long tasks); transitions triggered within the first `<600ms` post-unlock prior to `scheduleIdle` preloading still parse the initial lazy tab bundle once.

### B. Android Build & Gradle Compilation (`PASS`)

- `./gradlew testDebugUnitTest compileDebugAndroidTestJavaWithJavac`: `BUILD SUCCESSFUL` (`141 actionable tasks`).
- `npm run android:aab && npm run release:pack`: Built signed/shrunk R8 Play bundle `release/agnnu-v2.6.5-play.aab` (`4.3M`).

### C. Physical Android Device Metrics (`UNKNOWN` — Hardware Unavailable)

| Physical Android Metric | Command / Tool | Status |
| :--- | :--- | :--- |
| 10x Cold Launch (`TotalTime`) | `adb shell am start -W -n agunnu.vercel.app/com.anvesha.iloveyou.MainActivity` | `UNKNOWN` |
| GPU Frame Histogram (`framestats`) | `adb shell dumpsys gfxinfo agunnu.vercel.app framestats` | `UNKNOWN` |
| Memory Footprint (Startup / Tabs / 15m / 30m) | `adb shell dumpsys meminfo agunnu.vercel.app` | `UNKNOWN` |
| Android Instrumented Tests | `./gradlew connectedDebugAndroidTest` | `UNKNOWN` |
| `PartnerSyncService` / `WorkManager` / Battery / WakeLocks | `adb shell dumpsys activity services com.anvesha.iloveyou` & `dumpsys jobscheduler` / Perfetto | `UNKNOWN` |

---

## 2. Exact Commands to Execute on Physical Android Hardware

```bash
which adb && adb devices -l
adb install -r android/app/build/outputs/apk/debug/app-debug.apk

# 1. 10x Cold Start Timing
for i in $(seq 1 10); do
  adb shell am force-stop agunnu.vercel.app
  adb shell am start -W -n agunnu.vercel.app/com.anvesha.iloveyou.MainActivity | grep TotalTime
done

# 2. GPU Frame Profile (Us -> Study -> Daily -> Album -> Whisper)
adb shell dumpsys gfxinfo agunnu.vercel.app reset
# Perform manual navigation across all tabs + modals
adb shell dumpsys gfxinfo agunnu.vercel.app framestats

# 3. Memory & Service Diagnostics
adb shell dumpsys meminfo agunnu.vercel.app
adb shell dumpsys activity services agunnu.vercel.app
cd android && ./gradlew connectedDebugAndroidTest
```
