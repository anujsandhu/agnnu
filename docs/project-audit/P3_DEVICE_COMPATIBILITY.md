# P3 Device & Environment Compatibility Matrix

**Version:** `v2.6.5` (Build `39`)  
**Android Manifest Targets:** `applicationId "agunnu.vercel.app"`, `minSdkVersion 26`, `targetSdkVersion 36`, `compileSdkVersion 37`

---

## 1. Compatibility & Verification Matrix

| Target Environment | Runtime / SDK | Verification Method | Status | Notes |
| :--- | :--- | :--- | :--- | :--- |
| Desktop / Mobile Emulated Chromium | Brave/Chromium `158.1.100.59` (`412x915` CDP) | `node scripts/p3-benchmark.mjs post-p3` against `vite preview` | `PASS` | `0` console errors; `54.7 FPS` tab switching; `16.8 ms` P95 frame time |
| Node.js Runtime & Offline Core | `Node v25.8.1` (`macOS 27.2.1`) | `npm test` (5 suites incl. `agnnu-p3-perf.test.mjs`) | `PASS` | All unit, offline queue, coalescing, P0/P3 regression, and V8 stress tests passing |
| Android Gradle Build & JUnit Tests | `OpenJDK 21` / `compileSdk 37` / `minSdk 26` | `./gradlew testDebugUnitTest compileDebugAndroidTestJavaWithJavac` & `npm run android:aab` | `PASS` | Verified Java compilation, unit tests, R8/ProGuard shrinking (`minifyEnabled true`), and Play AAB packaging |
| Android 10–15 Physical Hardware WebView | API `29–35` (`adb` / Perfetto / `gfxinfo`) | Physical USB/Wi-Fi device benchmark (`adb not found`) | `UNKNOWN` | No physical device attached in sandbox |
| Physical Device Instrumented Tests | AndroidX JUnit / Espresso | `./gradlew connectedDebugAndroidTest` | `UNKNOWN` | Requires connected Android device or emulator |
| Low-RAM (`<= 3 GB`) Physical WebView | Android Go / Budget OEM WebView | Real OEM thermal/memory soak | `UNKNOWN` | Not executed without physical hardware |
| iOS Safari / WKWebView | WebKit mobile viewport | iOS device or Simulator | `UNKNOWN` | Not tested in this Android-first + Linux/macOS CI pass |

---

## 2. How to Reproduce Physical Android Device Benchmarks (`adb` Required)

Once an Android 10–15 device is connected via `adb`:

1. **Cold Launch Time (`am start -W`):**
   ```bash
   for i in $(seq 1 10); do
     adb shell am force-stop agunnu.vercel.app
     adb shell am start -W -n agunnu.vercel.app/com.anvesha.iloveyou.MainActivity | grep TotalTime
   done
   ```
2. **GPU Frame Histogram (`gfxinfo`):**
   ```bash
   adb shell dumpsys gfxinfo agunnu.vercel.app reset
   # Navigate Study -> Album -> Daily -> Us and open WhisperChatModal
   adb shell dumpsys gfxinfo agunnu.vercel.app framestats
   ```
3. **Process Memory Footprint (`meminfo`):**
   ```bash
   adb shell dumpsys meminfo agunnu.vercel.app
   ```
4. **Instrumented Tests & Chromium Automated Suite:**
   ```bash
   cd android && ./gradlew connectedDebugAndroidTest
   npm run build && node scripts/p3-benchmark.mjs post-p3
   ```
