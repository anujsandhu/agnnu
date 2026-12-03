# Technical Debt Register (Live Snapshot)

> **Generated:** 2026-12-03T13:59:55.685Z | **Tracked Items:** 4

- **[MEDIUM] ARCH-MONO-APP:** Root component has 3105 LOC combining lock, sync, GPS, updater, permissions, and tab routing. (*src/App.jsx*)
- **[HIGH] ARCH-SINGLE-TENANT:** Couple state relies on fixed singleton documents (appSettings/coupleSignals & coupleLive) and hardcoded partner keys. (*src/services/firestore.js*)
- **[MEDIUM] ARCH-DUAL-WRITE:** mirrorSignalToLegacy writes twice on every ephemeral ping/location/alarm update. (*src/services/firestore.js*)
- **[MEDIUM] PERF-ANDROID-POLL:** PartnerSyncService polls Firestore every 12s (~14.4k reads/day/couple) when active.
