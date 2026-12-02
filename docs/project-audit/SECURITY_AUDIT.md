# Security Audit Report (Live Snapshot)

> **Generated:** 2026-12-02T08:28:59.226Z | **Snapshot:** `2026-12-02T082859Z` | **Git:** `main@6f0f737`
> *Static & npm audit intelligence only; live remote pentests and external Console rules remain unverified offline.*

## Summary

- **Critical Open:** 2
- **High Open:** 4
- **Medium Open:** 3
- **Low Open:** 0
- **npm audit:** `unavailable` (Critical: 0, High: 0, Moderate: 0)
- **Hygiene Baselines:** Cleartext Disabled=`true`, Backup Disabled=`true`, No Dangerous DOM=`true`, No Hardcoded Secrets=`true`

## Security Findings Registry

| ID | Severity | Status | Summary | Files |
| :--- | :---: | :---: | :--- | :--- |
| SEC-CRIT-01 | **CRITICAL** | **OPEN** | World-readable and world-writable Firestore rules (allow read, write: if true) with zero server authentication. | `firestore.rules`, `src/services/firestore.js` |
| SEC-CRIT-02 | **CRITICAL** | **OPEN** | Client-side 4-digit App Lock relies on static hardcoded LOCK_SALT and hardcoded fallback DEFAULT_PIN ("1225"). | `src/utils/appLock.js`, `src/services/firestore.js` |
| SEC-HIGH-01 | **HIGH** | **OPEN** | Android background service stores Firebase project/apiKey unencrypted in SharedPreferences and appends ?key=... query strings. | `android/app/src/main/java/com/anvesha/iloveyou/AppPermissionsPlugin.java`, `android/app/src/main/java/com/anvesha/iloveyou/PartnerSyncService.java` |
| SEC-HIGH-02 | **HIGH** | **OPEN** | Unsigned public Cloudinary upload preset permits unauthenticated uploads and deleted portraits remain orphaned on CDN. | `src/services/cloudinary.js`, `src/App.jsx` |
| SEC-HIGH-03 | **HIGH** | **OPEN** | Secret pairing code uses non-cryptographic Math.random() inside single shared pairing document without TTL or rate limits. | `src/services/firestore.js`, `src/components/IdentityPickerModal.jsx` |
| SEC-HIGH-04 | **HIGH** | **OPEN** | npm audit reports 5 high and 0 critical dependency vulnerabilities. | `package.json`, `package-lock.json` |
| SEC-MED-01 | **MEDIUM** | **OPEN** | Android BiometricPrompt allows fallback to OS DEVICE_CREDENTIAL on API 30+, bypassing separate app PIN isolation. | `android/app/src/main/java/com/anvesha/iloveyou/AppPermissionsPlugin.java` |
| SEC-MED-02 | **MEDIUM** | **OPEN** | Personal built-in couple portraits remain bundled under public/*.jpeg and are publicly fetchable without authentication. | `public/`, `src/data/portraits.js` |
| SEC-MED-03 | **MEDIUM** | **OPEN** | Vercel HTTP configuration lacks Content-Security-Policy (CSP) and Strict-Transport-Security (HSTS) response headers. | `vercel.json` |

---

### SEC-CRIT-01 [CRITICAL] — Status: `OPEN`
- **Description:** World-readable and world-writable Firestore rules (allow read, write: if true) with zero server authentication.
- **Evidence:** `openFirestoreRules=true, hasFirebaseAuthUsage=false`
- **Verification:** Detected `allow read, write: if true` in firestore.rules
- **First / Last Detected:** `2026-12-02T07:17:51.190Z` → `2026-12-02T08:28:59.224Z`
- **Remediation:** Enable Firebase Authentication and restrict firestore.rules to allowlisted authenticated couple UIDs + schema rules.

### SEC-CRIT-02 [CRITICAL] — Status: `OPEN`
- **Description:** Client-side 4-digit App Lock relies on static hardcoded LOCK_SALT and hardcoded fallback DEFAULT_PIN ("1225").
- **Evidence:** `hasStaticLockSalt=true, hasDefaultPinFallback=true`
- **Verification:** Detected LOCK_SALT and DEFAULT_PIN exports in src/utils/appLock.js
- **First / Last Detected:** `2026-12-02T07:17:51.190Z` → `2026-12-02T08:28:59.224Z`
- **Remediation:** Remove hardcoded DEFAULT_PIN, derive PIN hashes with random per-user salt + PBKDF2 (>=100k rounds), and bind session locks to Auth.

### SEC-HIGH-01 [HIGH] — Status: `OPEN`
- **Description:** Android background service stores Firebase project/apiKey unencrypted in SharedPreferences and appends ?key=... query strings.
- **Evidence:** `unencryptedAndroidPrefs=true, apiKeyInAndroidQuery=true`
- **Verification:** Inspected getSharedPreferences & REST URL format string in Android Java source
- **First / Last Detected:** `2026-12-02T07:17:51.190Z` → `2026-12-02T08:28:59.224Z`
- **Remediation:** Replace REST polling + SharedPreferences key storage with FCM push notifications or EncryptedSharedPreferences + X-Goog-Api-Key headers.

### SEC-HIGH-02 [HIGH] — Status: `OPEN`
- **Description:** Unsigned public Cloudinary upload preset permits unauthenticated uploads and deleted portraits remain orphaned on CDN.
- **Evidence:** `cloudinaryUnsignedPreset=true, cloudinaryDeleteOrphan=true`
- **Verification:** Inspected upload_preset in cloudinary.js and deleteFirestorePortrait in src/App.jsx
- **First / Last Detected:** `2026-12-02T07:17:51.190Z` → `2026-12-02T08:28:59.224Z`
- **Remediation:** Proxy image upload signing and deletion through authenticated serverless endpoints checking Firebase ID tokens.

### SEC-HIGH-03 [HIGH] — Status: `OPEN`
- **Description:** Secret pairing code uses non-cryptographic Math.random() inside single shared pairing document without TTL or rate limits.
- **Evidence:** `mathRandomPairingCode=true`
- **Verification:** Verified Math.random() inside generateSecretCode in firestore.js
- **First / Last Detected:** `2026-12-02T07:17:51.190Z` → `2026-12-02T08:28:59.224Z`
- **Remediation:** Use crypto.getRandomValues(), add 15-minute TTL, and enforce atomic single-use pairing via server transaction.

### SEC-HIGH-04 [HIGH] — Status: `OPEN`
- **Description:** npm audit reports 5 high and 0 critical dependency vulnerabilities.
- **Evidence:** `packages=@firebase/firestore(high), @firebase/firestore-compat(high), @grpc/grpc-js(high), firebase(high), tar(high)`
- **Verification:** Skipped in partial mode — preserved prior status (OPEN)
- **First / Last Detected:** `2026-12-02T07:17:51.190Z` → `2026-12-02T07:36:30.741Z`
- **Remediation:** Upgrade firebase / @capacitor/cli transitive trees cleanly (`@grpc/grpc-js`, `tar`) and re-run npm audit.

### SEC-MED-01 [MEDIUM] — Status: `OPEN`
- **Description:** Android BiometricPrompt allows fallback to OS DEVICE_CREDENTIAL on API 30+, bypassing separate app PIN isolation.
- **Evidence:** `deviceCredentialBiometricFallback=true`
- **Verification:** Found DEVICE_CREDENTIAL flag in AppPermissionsPlugin.java
- **First / Last Detected:** `2026-12-02T07:17:51.190Z` → `2026-12-02T08:28:59.224Z`
- **Remediation:** Restrict BiometricPrompt authenticators to BIOMETRIC_STRONG | BIOMETRIC_WEAK with negative app PIN fallback if isolation from device lockscreen is desired.

### SEC-MED-02 [MEDIUM] — Status: `OPEN`
- **Description:** Personal built-in couple portraits remain bundled under public/*.jpeg and are publicly fetchable without authentication.
- **Evidence:** `personalPublicMedia=undefined`
- **Verification:** Scanned public/ directory for non-icon static portrait JPEGs
- **First / Last Detected:** `2026-12-02T07:17:51.190Z` → `2026-12-02T08:28:59.224Z`
- **Remediation:** Move personal portraits behind authenticated cloud storage prior to any public deployment or Play Store release.

### SEC-MED-03 [MEDIUM] — Status: `OPEN`
- **Description:** Vercel HTTP configuration lacks Content-Security-Policy (CSP) and Strict-Transport-Security (HSTS) response headers.
- **Evidence:** `hasCspHeader=false, hasHstsHeader=false`
- **Verification:** Parsed headers array inside vercel.json
- **First / Last Detected:** `2026-12-02T07:17:51.190Z` → `2026-12-02T08:28:59.224Z`
- **Remediation:** Add strict Content-Security-Policy and Strict-Transport-Security headers in vercel.json.
