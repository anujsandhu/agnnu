# System & Technical Architecture (Live Snapshot)

> **Generated:** 2026-12-02T11:47:13.777Z | **Git:** `main@e2895c0`

- **Pattern:** Serverless Client-First Hybrid (React 19 + Vite 8 + Capacitor 9 Android + Cloud Firestore + Cloudinary)
- **Custom Backend Server:** No (Direct BaaS)
- **Frontend Modules:** 21 components · 2 services · 13 utilities · `src/App.jsx` (2545 LOC)
- **Android Native:** 3 Java classes · `agunnu.vercel.app` (SDK 26-36)
- **Database:** Google Cloud Firestore

```mermaid
flowchart LR
    PWA["React 19 + Vite 8 PWA / Capacitor WebView"] --> Firestore[("Cloud Firestore
6 Collections + appSettings")]
    PWA --> Cloudinary["Cloudinary Unsigned Upload"]
    Android["AppPermissionsPlugin + PartnerSyncService (12s poll)"] --> Firestore
    Android --> Biometric["Android BiometricPrompt / LocationManager"]
```

## Observed Architectural Risks

- **[MEDIUM] ARCH-MONO-APP** (`src/App.jsx`): Root component has 2545 LOC combining lock, sync, GPS, updater, permissions, and tab routing.
- **[HIGH] ARCH-SINGLE-TENANT** (`src/services/firestore.js`): Couple state relies on fixed singleton documents (appSettings/coupleSignals & coupleLive) and hardcoded partner keys.
- **[MEDIUM] ARCH-DUAL-WRITE** (`src/services/firestore.js`): mirrorSignalToLegacy writes twice on every ephemeral ping/location/alarm update.
