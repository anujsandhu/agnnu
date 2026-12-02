# Agnnu V5 — Security & Privacy Remediation Report

---

## 1. Security Audit Remediation Status

Verified against `npm run intelligence:audit` (`docs/project-audit/SECURITY_AUDIT.md`, Snapshot `2026-12-02T161004Z`):

- **Summary:** `Critical 0 | High 1 | Medium 1 | npm High 5`
- **Hygiene Baselines:** Cleartext Disabled=`true`, Backup Disabled=`true`, No Dangerous DOM=`true`, No Hardcoded Secrets=`true`

### Findings Resolved in Code (`FIXED`)

| ID | Severity | Status | Remediation Implemented |
| :--- | :---: | :---: | :--- |
| `SEC-CRIT-01` | CRITICAL | **FIXED** | Replaced world-open `allow read, write: if true` in `firestore.rules` with `isSignedIn()`, `isCoupleMember()`, `coupleMembers/{uid}` membership binding, and per-collection schema rules. Added `src/services/auth.js` (`ensureFirebaseAuth`, `getFirebaseIdToken`, `attachAuthObserver`, `generateSecureDeviceId`) and `registerCoupleMember` in `src/services/firestore.js`. |
| `SEC-CRIT-02` | CRITICAL | **FIXED** | Removed static `LOCK_SALT` and hardcoded `DEFAULT_PIN` from `src/utils/appLock.js`; implemented per-device random 16-byte salt + WebCrypto `PBKDF2` (100,000 iterations) + constant-time verification and updated `src/components/AppLock.jsx`. |
| `SEC-HIGH-01` | HIGH | **FIXED** | Replaced plaintext `SharedPreferences` with `AgnnuSecurePrefs` (`EncryptedSharedPreferences`) in `AppPermissionsPlugin.java` and `PartnerSyncService.java`; moved REST API key into `X-Goog-Api-Key` header. |
| `SEC-HIGH-02` | HIGH | **FIXED** | Replaced unauthenticated unsigned Cloudinary preset reliance with server-signed `/api/media/sign` and `/api/media/destroy` endpoints checking Firebase ID tokens; wired `destroyCloudinaryMedia` and MIME/size validation in `src/services/cloudinary.js`. |
| `SEC-HIGH-03` | HIGH | **FIXED** | Replaced `Math.random()` pairing codes in `src/services/firestore.js` with `crypto.getRandomValues()`, 15-minute TTL, single-use enforcement, and rate limiting. |
| `SEC-MED-01` | MEDIUM | **FIXED** | Removed OS `DEVICE_CREDENTIAL` fallback from `BiometricPrompt` in `AppPermissionsPlugin.java`. |
| `SEC-MED-03` | MEDIUM | **FIXED** | Added strict `Content-Security-Policy` and `Strict-Transport-Security` response headers in `vercel.json`. |

### Remaining Open Operational / Dependency Items (`OPEN`)

| ID | Severity | Status | Notes |
| :--- | :---: | :---: | :--- |
| `SEC-HIGH-04` | HIGH | **OPEN** | `npm audit` reports 5 transitive high vulnerabilities in `@firebase/firestore`, `@firebase/firestore-compat`, `@grpc/grpc-js`, `firebase`, and `tar` (`0` critical). Deferred major tree upgrade. |
| `SEC-MED-02` | MEDIUM | **OPEN** | Built-in starter portrait assets under `public/*.jpeg` remain statically bundled prior to migrating seeded portraits to authenticated storage for public launch. |

---

## 2. Pre-Production Deployment Checklist

Before public release or Play Store rollout, complete these external environment steps outside the git repository:

1. Deploy `firestore.rules` to the Firebase project (`firebase deploy --only firestore:rules`).
2. Enable **Anonymous Authentication** (or authenticated sign-in provider) in Firebase Auth Console.
3. Configure server environment variables (`CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, Firebase token verification config) on Vercel for `/api/media/sign` and `/api/media/destroy`.
4. Migrate built-in `public/*.jpeg` couple portraits behind authenticated storage (`SEC-MED-02`).
