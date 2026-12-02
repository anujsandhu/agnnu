# Technical Debt Register (Live Snapshot)

> **Generated:** 2026-12-02T07:22:37.262Z | **Tracked Items:** 16

- **[CRITICAL] SEC-CRIT-01:** World-readable and world-writable Firestore rules (allow read, write: if true) with zero server authentication. (*firestore.rules, src/services/firestore.js*)
- **[CRITICAL] SEC-CRIT-02:** Client-side 4-digit App Lock relies on static hardcoded LOCK_SALT and hardcoded fallback DEFAULT_PIN ("1225"). (*src/utils/appLock.js, src/services/firestore.js*)
- **[HIGH] SEC-HIGH-01:** Android background service stores Firebase project/apiKey unencrypted in SharedPreferences and appends ?key=... query strings. (*android/app/src/main/java/com/anvesha/iloveyou/AppPermissionsPlugin.java, android/app/src/main/java/com/anvesha/iloveyou/PartnerSyncService.java*)
- **[HIGH] SEC-HIGH-02:** Unsigned public Cloudinary upload preset permits unauthenticated uploads and deleted portraits remain orphaned on CDN. (*src/services/cloudinary.js, src/App.jsx*)
- **[HIGH] SEC-HIGH-03:** Secret pairing code uses non-cryptographic Math.random() inside single shared pairing document without TTL or rate limits. (*src/services/firestore.js, src/components/IdentityPickerModal.jsx*)
- **[HIGH] SEC-HIGH-04:** npm audit reports 5 high and 0 critical dependency vulnerabilities. (*package.json, package-lock.json*)
- **[MEDIUM] SEC-MED-01:** Android BiometricPrompt allows fallback to OS DEVICE_CREDENTIAL on API 30+, bypassing separate app PIN isolation. (*android/app/src/main/java/com/anvesha/iloveyou/AppPermissionsPlugin.java*)
- **[MEDIUM] SEC-MED-02:** Personal built-in couple portraits remain bundled under public/*.jpeg and are publicly fetchable without authentication. (*public/, src/data/portraits.js*)
- **[MEDIUM] SEC-MED-03:** Vercel HTTP configuration lacks Content-Security-Policy (CSP) and Strict-Transport-Security (HSTS) response headers. (*vercel.json*)
- **[MEDIUM] ARCH-MONO-APP:** Root component has 2399 LOC combining lock, sync, GPS, updater, permissions, and tab routing. (*src/App.jsx*)
- **[HIGH] ARCH-SINGLE-TENANT:** Couple state relies on fixed singleton documents (appSettings/coupleSignals & coupleLive) and hardcoded partner keys. (*src/services/firestore.js*)
- **[MEDIUM] ARCH-DUAL-WRITE:** mirrorSignalToLegacy writes twice on every ephemeral ping/location/alarm update. (*src/services/firestore.js*)
- **[MEDIUM] PERF-BUNDLE-FIREBASE:** vendor-firebase-DkXPxGFT.js (557 kB) parses eagerly at startup before unlock.
- **[LOW] PERF-BLOB-LEAK:** blobUrlCache in src/utils/imageCache.js caches ObjectURLs without revoking evicted blobs.
- **[MEDIUM] PERF-ANDROID-POLL:** PartnerSyncService polls Firestore every 12s (~14.4k reads/day/couple) when active.
- **[LOW] DEP-UNUSED:** Unused runtime packages in package.json: `lucide-react`
