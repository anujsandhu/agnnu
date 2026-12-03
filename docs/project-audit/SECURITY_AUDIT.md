# Security & Privacy Audit Report

> **Snapshot:** `2026-12-03T130513Z` · **Revision:** `main@0c0d227` (`v2.6.4`, build `38`)  
> *Based on manual code inspection of `firestore.rules`, `auth.js`, `appLock.js`, `cloudinary.js`, `groq.js`, `api/*.js`, Android Java native sources, `vercel.json`, and `npm audit --json`. Live Cloud Firestore Console rules and remote pentests remain `UNKNOWN` offline.*

---

## 1. Executive Security Summary

- **Critical Open:** `1` (**`SEC-CRIT-01R`** — Newly uncovered rule bypass in `firestore.rules`!)
- **High Open:** `4` (`SEC-HIGH-01R`, `SEC-HIGH-02R`, `SEC-HIGH-03R`, `SEC-HIGH-04`)
- **Medium Open:** `3` (`SEC-MED-02`, `SEC-MED-04`, `SEC-MED-05`)
- **Verified Hardened / Fixed Since Pre-V4 Audit:** `7` controls (`SEC-CRIT-02`, `SEC-HIGH-01`, `SEC-HIGH-03`, `SEC-MED-01`, `SEC-MED-03`, Manifest cleartext/backup flags, Sentry PII scrubbing)
- **npm audit:** `5 High` (`0 Critical`, `0 Moderate`) across `@firebase/firestore`, `@firebase/firestore-compat`, `@grpc/grpc-js`, `firebase`, and `tar`.

---

## 2. Detailed Security Findings Registry

### CRITICAL
- **`SEC-CRIT-01R` [OPEN — CRITICAL] Anonymous Self-Registration Bypasses Couple Isolation (`firestore.rules:23-31`, `src/services/auth.js:119`)**
  - **Evidence:** `firestore.rules` checks `isCoupleMember()` (does `/coupleMembers/$(request.auth.uid)` exist with `role in ['anuj', 'anvesha']`). However, `match /coupleMembers/{uid}` allows `allow create, update: if isSignedIn() && request.auth.uid == uid && request.resource.data.role in ['anuj', 'anvesha']`.
  - **Risk:** Since Firebase Anonymous Auth (`signInAnonymously`) is open to anyone possessing the public `VITE_FIREBASE_API_KEY`, any unauthorized actor can register their own UID into `/coupleMembers/{uid}` and pass `isCoupleMember()` on all 11 collections/documents.
  - **Remediation:** Restrict `coupleMembers` creation to either (a) Google/Email Firebase Auth UID allowlist (`request.auth.uid in ['<UID_1>', '<UID_2>']` or custom claims), or (b) Firebase Auth + server-verified one-time pairing endpoint (`Admin SDK` validating atomic unused pairing token + strict 2-member cap) and set `allow create, update, delete: if false` for direct client writes to `coupleMembers`.

### HIGH
- **`SEC-HIGH-01R` [OPEN — HIGH] Android Native REST Calls Lack Firebase Bearer ID Token (`PartnerSyncService.java`, `AgnnuSyncWorker.java`, `AgnnuWidgetStore.java`)**
  - **Evidence:** Android background polling and widget fetches send only `X-Goog-Api-Key: <apiKey>` and omit `Authorization: Bearer <firebaseIdToken>`.
  - **Risk:** Once strict `firestore.rules` (`request.auth != null`) are enforced on live Cloud Firestore, all Android background sync, release notification checks, and home-widget updates receive HTTP `403` and silently fail. Conversely, if live rules remain permissive to keep the service working, Cloud Firestore stays exposed.
  - **Remediation:** Store refreshable Firebase Auth credentials/token in `AgnnuSecurePrefs` (`EncryptedSharedPreferences`) and refresh via `securetoken.googleapis.com` when expired, attaching `Authorization: Bearer <idToken>` (or move alerts to authenticated FCM push).

- **`SEC-HIGH-02R` [OPEN — HIGH] Client-Bundled Groq API Key & Missing `/api/groq` Auth Gate (`.env`, `src/services/groq.js`, `api/groq.js`)**
  - **Evidence:** `VITE_GROQ_API_KEY` is configured directly in `.env` while `VITE_GROQ_PROXY_URL` is unset, embedding the secret key into the client APK/web JS bundle. Even when `/api/groq` is used, `api/groq.js` accepts unauthenticated `POST` requests without verifying a Firebase ID token or origin rate limit.
  - **Remediation:** Clear `VITE_GROQ_API_KEY` from client builds, point native & web to `VITE_GROQ_PROXY_URL=https://<domain>/api/groq`, and require verified `coupleMember` Firebase ID token inside `api/groq.js`.

- **`SEC-HIGH-03R` [OPEN — HIGH] Cloudinary Unsigned Fallback on Android & Missing Ownership Check in `/api/media/*` (`src/services/cloudinary.js:51`, `api/media/sign.js`, `api/media/destroy.js`)**
  - **Evidence:** On native Android (`localhost` / `capacitor://`), `fetchUploadSignature` calls relative `/api/media/sign`, fails, and falls back cleanly to unsigned `VITE_CLOUDINARY_UPLOAD_PRESET`. Furthermore, `api/media/sign.js` and `api/media/destroy.js` verify Firebase Auth `uid` via `accounts:lookup`, **not** `coupleMembers` membership or resource ownership.
  - **Remediation:** Set absolute HTTPS URL in `VITE_MEDIA_SIGN_URL` / `VITE_MEDIA_DESTROY_URL`, verify `/coupleMembers/{uid}` in serverless handlers using Firebase Admin or Firestore REST, and disable unsigned presets in Cloudinary.

- **`SEC-HIGH-04` [OPEN — HIGH] Dependency Vulnerabilities (`npm audit`: `5 High`)**
  - **Packages:** `@firebase/firestore`, `@firebase/firestore-compat`, `@grpc/grpc-js` (cert auth & error leak advisories), `firebase` tree, and `tar` (`<=` vulnerable archive extraction advisories in CLI/tooling tree).

### MEDIUM
- **`SEC-MED-02` [OPEN — MEDIUM] 5 Personal Portrait JPEGs Shipped Unauthenticated in `public/` (`~568 KB`)**
  - **Evidence:** `public/4316140A...jpeg`, `6BC0A6C9...jpeg`, `9FA1FFF1...jpeg`, `E3C859BE...jpeg`, `F6CD9F51...jpeg` remain publicly reachable on Vercel and extractable from APK assets prior to AppLock PIN unlock (`AppLock` only gates React UI rendering, not bundled asset files).
  - **Remediation:** Move personal seed portraits out of `public/` into authenticated storage or encrypted local vault before any public Play Store distribution.

- **`SEC-MED-04` [OPEN — MEDIUM] Remote Error Telemetry Inactive (`VITE_SENTRY_DSN` Unset)**
  - **Evidence:** `src/utils/monitoring.js` has solid PII scrubbing (`scrubSensitiveEvent` strips `user`, `cookies`, `body`, `lat/lng`, `pinHash`), but `.env` and `ci-release.yml` omit `VITE_SENTRY_DSN`.

- **`SEC-MED-05` [OPEN — MEDIUM] Plaintext Messages & Unencrypted App Data at Rest**
  - **Note:** As explicitly audited against Section 9, **Agnnu does NOT implement E2EE** (no Signal/ECDH key exchange). Messages and whispers sit as plaintext fields in Firestore & local SQLite (`AgnnuSqlitePlugin`). Do not represent chats as end-to-end encrypted without building a proper audited cryptographic protocol.

---

## 3. Verified Security Controls Implemented (Fixes Confirmed in Code)

- `SEC-CRIT-02` **FIXED:** PBKDF2-SHA256 `100,000` rounds with `16`-byte random salt (`pbkdf2_v1$...`), constant-time equality, `5`-attempt `30s` cooldown, and zero hardcoded `DEFAULT_PIN` (`src/utils/appLock.js:11-145`).
- `SEC-MED-01` **FIXED:** `BiometricPrompt` uses strong/weak authenticators without `DEVICE_CREDENTIAL` OS PIN bypass (`AppPermissionsPlugin.java`).
- `SEC-HIGH-01` **FIXED:** `AgnnuSecurePrefs` uses Android `EncryptedSharedPreferences`; REST calls moved API key out of URL `?key=` into `X-Goog-Api-Key` header.
- `SEC-HIGH-03` **FIXED:** `generateSecureDeviceId` & pairing codes use `crypto.getRandomValues` (`src/services/auth.js:161`, `firestore.js`).
- `SEC-MED-03` **FIXED:** `vercel.json` enforces strict `CSP`, `HSTS` (`max-age=63072000; includeSubDomains; preload`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`.
- **Android Manifest Hardening:** `android:allowBackup="false"`, `android:usesCleartextTraffic="false"`.
