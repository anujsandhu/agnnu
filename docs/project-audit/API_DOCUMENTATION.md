# External APIs & Native Bridge (Live Snapshot)

> **Generated:** 2026-12-03T13:59:55.685Z | **Custom HTTP API Endpoints:** 0

## External Service Integrations

| Service | Method | Endpoint Pattern | Auth Model | Status |
| :--- | :--- | :--- | :--- | :--- |
| Cloud Firestore REST v1 (Android Foreground Service) | `GET / PATCH` | `https://firestore.googleapis.com/v1/projects/{projectId}/databases/(default)/documents/appSettings/coupleSignals` | Firebase API key query param (no user bearer auth) | Implemented |
| Cloud Firestore Web SDK v13 Streams | `WebChannel onSnapshot / setDoc / getDocs` | `https://firestore.googleapis.com` | Open rules (allow read, write: if true) | Implemented |
| Cloudinary Unsigned Image Upload | `POST multipart/form-data` | `https://api.cloudinary.com/v1_1/{cloudName}/image/upload` | Unsigned preset (delete API unimplemented) | Partially implemented |
| Optional Native Version Manifest Check | `GET` | `{VITE_VERSION_CHECK_URL} (optional)` | None | Implemented (native only) |

## Android Capacitor Plugin Bridge (`AppPermissions`)

Methods exposed to JS runtime: `checkStatus()`, `requestAll()`, `requestOne()`, `openAppSettings()`, `startBackgroundSync()`, `stopBackgroundSync()`, `syncAuthTokens()`, `getBackgroundSyncStatus()`, `checkBiometricAvailable()`, `authenticateBiometric()`, `getDeviceStatus()`, `getCurrentLocation()`, `updateWidgetState()`, `checkPlayStoreUpdate()`, `startPlayStoreUpdate()`, `openPlayStore()`, `addCalendarEvent()`, `consumePendingWidgetTarget()`
