# Technical Debt Register (Live Snapshot)

> **Generated:** 2026-12-02T16:10:04.910Z | **Tracked Items:** 7

- **[HIGH] SEC-HIGH-04:** npm audit reports 5 high and 0 critical dependency vulnerabilities. (*package.json, package-lock.json*)
- **[MEDIUM] SEC-MED-02:** Personal built-in couple portraits remain bundled under public/*.jpeg and are publicly fetchable without authentication. (*public/, src/data/portraits.js*)
- **[MEDIUM] ARCH-MONO-APP:** Root component has 2861 LOC combining lock, sync, GPS, updater, permissions, and tab routing. (*src/App.jsx*)
- **[HIGH] ARCH-SINGLE-TENANT:** Couple state relies on fixed singleton documents (appSettings/coupleSignals & coupleLive) and hardcoded partner keys. (*src/services/firestore.js*)
- **[MEDIUM] ARCH-DUAL-WRITE:** mirrorSignalToLegacy writes twice on every ephemeral ping/location/alarm update. (*src/services/firestore.js*)
- **[LOW] PERF-BLOB-LEAK:** blobUrlCache in src/utils/imageCache.js caches ObjectURLs without revoking evicted blobs.
- **[MEDIUM] PERF-ANDROID-POLL:** PartnerSyncService polls Firestore every 12s (~14.4k reads/day/couple) when active.
