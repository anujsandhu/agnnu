# External APIs, Serverless Endpoints & Native Bridge Documentation

> **Snapshot:** `2026-12-03T130513Z` · **Revision:** `main@0c0d227` (`v2.6.4`, build `38`)  
> **Vercel Serverless Endpoints Observed:** `3` (`api/groq.js`, `api/media/sign.js`, `api/media/destroy.js`) · **Capacitor Custom `@PluginMethod`s:** `23` across `2` Java plugins.

---

## 1. External & Serverless HTTP Integrations

| Integration | Endpoint & Transport | Auth & Verification Status | Observed Behavior & Gaps |
| :--- | :--- | :--- | :--- |
| **Groq AI Proxy (`api/groq.js`)** | `POST /api/groq` -> `api.groq.com/openai/v1/chat/completions` | **Optional / Unauthenticated** (`req` caller not authenticated!) | Only active when `VITE_GROQ_PROXY_URL=/api/groq` is set; currently **unset** in `.env`, so client bundles `VITE_GROQ_API_KEY` directly! Also accepts unauthenticated POSTs on Vercel if deployed without auth check. |
| **Groq Direct Client (`src/services/groq.js`)** | `POST https://api.groq.com/openai/v1/chat/completions` | Client `Bearer VITE_GROQ_API_KEY` | Drives Hero Love Line, Daily Question, AI Flirt Pushes, and Subject+Difficulty Study MCQs (`llama-3.3-70b-versatile`, `qwen/qwen3.8-27b`, fallback bank). Exposes API key inside Vite JS bundle. |
| **Signed Upload Endpoint (`api/media/sign.js`)** | `POST /api/media/sign` | Firebase ID Token (`identitytoolkit accounts:lookup`) | Validates MIME (`jpeg/png/webp`), `<= 12 MB`, signs Cloudinary SHA-256 payload. **Gap 1:** Verifies any Firebase anonymous UID, not `coupleMembers` membership. **Gap 2:** Relative `/api/media/sign` fails on Capacitor native Android unless full HTTPS URL is set in `VITE_MEDIA_SIGN_URL` -> Android falls back to unsigned preset! |
| **Signed Destroy Endpoint (`api/media/destroy.js`)** | `POST /api/media/destroy` | Firebase ID Token | Same UID-only auth check (no `coupleMembers` ownership verification); skipped on native non-http origins or if `/api/media/destroy` unreachable. |
| **Cloudinary Direct Upload (`src/services/cloudinary.js`)** | `POST https://api.cloudinary.com/v1_1/{cloudName}/image/upload` | Server-signed OR unsigned `VITE_CLOUDINARY_UPLOAD_PRESET` | Falls back to unsigned preset (`anvesha_unsigned` pattern) on Android when no remote sign endpoint responds. |
| **Firestore WebChannel Streams (`src/services/firestore.js`)** | Firebase JS SDK v13.4.0 | Firebase Anonymous Auth token | Persistent local IndexedDB cache + real-time listeners (`coupleLive`, `coupleSignals`, `bucketList`, `loveNotes`, `portraits`, `dailyCheckins`, `specialDates`, `conversations/main/messages`). |
| **Firestore REST Native (`PartnerSyncService.java`, `AgnnuSyncWorker.java`, `AgnnuWidgetStore.java`)** | `GET / PATCH` `firestore.googleapis.com/v1/projects/...` | **`X-Goog-Api-Key` header ONLY (No `Authorization: Bearer <idToken>`)** | Fixed `?key=` URL leak from v2.3, **but** lacks Firebase Auth ID Token. Will return `403` whenever deployed `firestore.rules` enforce `request.auth != null`. |
| **Play Core In-App Updates (`MainActivity.java`)** | Google Play `AppUpdateManager` | Play Store native binder | Checks `IMMEDIATE` / `FLEXIBLE` updates cleanly when installed via Play Store (`agunnu.vercel.app`). |
| **YouTube Audio IFrame (`StudyMusicPlayer.jsx`)** | `youtube-nocookie.com` / `youtube.com` `embed` + `postMessage` | Public embed (`frame-src` allowed in CSP) | Audio-only `1x1` offscreen player with custom Play/Pause/Loop/Seek/Volume via `enablejsapi=1` (`vercel.json` CSP compliant). |

---

## 2. Capacitor Native Bridge Catalog

### A. `AppPermissionsPlugin` (`appPermissionsPlugin.js` ↔ `AppPermissionsPlugin.java`, 901 LOC)
`16` `@PluginMethod` entry points inspected directly:
- Permissions & System UI: `checkStatus()`, `requestAll()`, `requestOne()`, `openAppSettings()`
- Background Sync & Polling Service: `startBackgroundSync()`, `stopBackgroundSync()`, `getBackgroundSyncStatus()`
- Biometric & Device Telemetry: `checkBiometricAvailable()`, `authenticateBiometric()`, `getDeviceStatus()`, `getCurrentLocation()`, `getLastDeviceInteraction()`
- Play Store & Widget Helpers: `openBatteryOptimizationSettings()`, `checkPlayUpdate()`, `syncWidgetState()`, `consumePendingWidgetAction()`

### B. `AgnnuSqlitePlugin` (`SQLiteAdapter.js` ↔ `AgnnuSqlitePlugin.java`, 257 LOC)
`7` `@PluginMethod` entry points inspected directly:
- `initDatabase()`
- `getRecord({ table, key })`
- `putRecord({ table, key, record, updatedAt })`
- `bulkPut({ table, entries })`
- `deleteRecord({ table, key })`
- `queryRecords({ table, where, orderBy, desc, limit, offset })`
- `clearTable({ table })`
