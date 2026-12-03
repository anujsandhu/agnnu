# Security Audit Report (Live Snapshot)

> **Generated:** 2026-12-03T13:59:55.685Z | **Snapshot:** `2026-12-03T135955Z` | **Git:** `main@ed0610d`
> *Static & npm audit intelligence only; live remote pentests and external Console rules remain unverified offline.*

## Summary

- **Critical Open:** 0
- **High Open:** 0
- **Medium Open:** 0
- **Low Open:** 0
- **npm audit:** `checked` (Critical: 0, High: 0, Moderate: 0)
- **Hygiene Baselines:** Cleartext Disabled=`true`, Backup Disabled=`true`, No Dangerous DOM=`true`, No Hardcoded Secrets=`true`

## Security Findings Registry

| ID | Severity | Status | Summary | Files |
| :--- | :---: | :---: | :--- | :--- |
| SEC-CRIT-01 | **CRITICAL** | **FIXED** | World-readable and world-writable Firestore rules (allow read, write: if true) with zero server authentication. | `firestore.rules`, `src/services/firestore.js` |
| SEC-CRIT-02 | **CRITICAL** | **FIXED** | Client-side 4-digit App Lock relies on static hardcoded LOCK_SALT and hardcoded fallback DEFAULT_PIN ("1225"). | `src/utils/appLock.js`, `src/services/firestore.js` |
| SEC-HIGH-01 | **HIGH** | **FIXED** | Android background service stores Firebase project/apiKey unencrypted in SharedPreferences and appends ?key=... query strings. | `android/app/src/main/java/com/anvesha/iloveyou/AppPermissionsPlugin.java`, `android/app/src/main/java/com/anvesha/iloveyou/PartnerSyncService.java` |
| SEC-HIGH-02 | **HIGH** | **FIXED** | Unsigned public Cloudinary upload preset permits unauthenticated uploads and deleted portraits remain orphaned on CDN. | `src/services/cloudinary.js`, `src/App.jsx` |
| SEC-HIGH-03 | **HIGH** | **FIXED** | Secret pairing code uses non-cryptographic Math.random() inside single shared pairing document without TTL or rate limits. | `src/services/firestore.js`, `src/components/IdentityPickerModal.jsx` |
| SEC-HIGH-04 | **HIGH** | **FIXED** | npm audit reports 0 high and 0 critical dependency vulnerabilities. | `package.json`, `package-lock.json` |
| SEC-MED-01 | **MEDIUM** | **FIXED** | Android BiometricPrompt allows fallback to OS DEVICE_CREDENTIAL on API 30+, bypassing separate app PIN isolation. | `android/app/src/main/java/com/anvesha/iloveyou/AppPermissionsPlugin.java` |
| SEC-MED-02 | **MEDIUM** | **FIXED** | Personal built-in couple portraits remain bundled under public/*.jpeg and are publicly fetchable without authentication. | `public/`, `src/data/portraits.js` |
| SEC-MED-03 | **MEDIUM** | **FIXED** | Vercel HTTP configuration lacks Content-Security-Policy (CSP) and Strict-Transport-Security (HSTS) response headers. | `vercel.json` |

---

### SEC-CRIT-01 [CRITICAL] — Status: `FIXED`
- **Description:** World-readable and world-writable Firestore rules (allow read, write: if true) with zero server authentication.
- **Evidence:** `openFirestoreRules=false, hasFirebaseAuthUsage=true`
- **Verification:** Verified resolved at 2026-12-03T13:59:55.649Z: openFirestoreRules=false, hasFirebaseAuthUsage=true
- **First / Last Detected:** `2026-12-02T07:17:51.190Z` → `2026-12-02T16:08:06.511Z`
- **Remediation:** Enable Firebase Authentication and restrict firestore.rules to allowlisted authenticated couple UIDs + schema rules.

### SEC-CRIT-02 [CRITICAL] — Status: `FIXED`
- **Description:** Client-side 4-digit App Lock relies on static hardcoded LOCK_SALT and hardcoded fallback DEFAULT_PIN ("1225").
- **Evidence:** `hasStaticLockSalt=false, hasDefaultPinFallback=false`
- **Verification:** Verified resolved at 2026-12-03T13:59:55.649Z: hasStaticLockSalt=false, hasDefaultPinFallback=false
- **First / Last Detected:** `2026-12-02T07:17:51.190Z` → `2026-12-02T12:44:52.954Z`
- **Remediation:** Remove hardcoded DEFAULT_PIN, derive PIN hashes with random per-user salt + PBKDF2 (>=100k rounds), and bind session locks to Auth.

### SEC-HIGH-01 [HIGH] — Status: `FIXED`
- **Description:** Android background service stores Firebase project/apiKey unencrypted in SharedPreferences and appends ?key=... query strings.
- **Evidence:** `unencryptedAndroidPrefs=false, apiKeyInAndroidQuery=false`
- **Verification:** Verified resolved at 2026-12-03T13:59:55.649Z: unencryptedAndroidPrefs=false, apiKeyInAndroidQuery=false
- **First / Last Detected:** `2026-12-02T07:17:51.190Z` → `2026-12-02T12:44:52.954Z`
- **Remediation:** Replace REST polling + SharedPreferences key storage with FCM push notifications or EncryptedSharedPreferences + X-Goog-Api-Key headers.

### SEC-HIGH-02 [HIGH] — Status: `FIXED`
- **Description:** Unsigned public Cloudinary upload preset permits unauthenticated uploads and deleted portraits remain orphaned on CDN.
- **Evidence:** `cloudinaryUnsignedPreset=false, cloudinaryDeleteOrphan=false`
- **Verification:** Verified resolved at 2026-12-03T13:59:55.649Z: cloudinaryUnsignedPreset=false, cloudinaryDeleteOrphan=false
- **First / Last Detected:** `2026-12-02T07:17:51.190Z` → `2026-12-02T12:44:52.954Z`
- **Remediation:** Proxy image upload signing and deletion through authenticated serverless endpoints checking Firebase ID tokens.

### SEC-HIGH-03 [HIGH] — Status: `FIXED`
- **Description:** Secret pairing code uses non-cryptographic Math.random() inside single shared pairing document without TTL or rate limits.
- **Evidence:** `mathRandomPairingCode=false`
- **Verification:** Verified resolved at 2026-12-03T13:59:55.649Z: mathRandomPairingCode=false
- **First / Last Detected:** `2026-12-02T07:17:51.190Z` → `2026-12-02T12:44:52.954Z`
- **Remediation:** Use crypto.getRandomValues(), add 15-minute TTL, and enforce atomic single-use pairing via server transaction.

### SEC-HIGH-04 [HIGH] — Status: `FIXED`
- **Description:** npm audit reports 0 high and 0 critical dependency vulnerabilities.
- **Evidence:** `packages=none`
- **Verification:** Verified resolved at 2026-12-03T13:59:55.649Z: packages=none
- **First / Last Detected:** `2026-12-02T07:17:51.190Z` → `2026-12-03T13:05:13.090Z`
- **Remediation:** Upgrade firebase / @capacitor/cli transitive trees cleanly (`@grpc/grpc-js`, `tar`) and re-run npm audit.

### SEC-MED-01 [MEDIUM] — Status: `FIXED`
- **Description:** Android BiometricPrompt allows fallback to OS DEVICE_CREDENTIAL on API 30+, bypassing separate app PIN isolation.
- **Evidence:** `deviceCredentialBiometricFallback=false`
- **Verification:** Verified resolved at 2026-12-03T13:59:55.649Z: deviceCredentialBiometricFallback=false
- **First / Last Detected:** `2026-12-02T07:17:51.190Z` → `2026-12-02T12:44:52.954Z`
- **Remediation:** Restrict BiometricPrompt authenticators to BIOMETRIC_STRONG | BIOMETRIC_WEAK with negative app PIN fallback if isolation from device lockscreen is desired.

### SEC-MED-02 [MEDIUM] — Status: `FIXED`
- **Description:** Personal built-in couple portraits remain bundled under public/*.jpeg and are publicly fetchable without authentication.
- **Evidence:** `personalPublicMedia=undefined`
- **Verification:** Verified resolved at 2026-12-03T13:59:55.649Z: personalPublicMedia=undefined
- **First / Last Detected:** `2026-12-02T07:17:51.190Z` → `2026-12-03T13:05:13.090Z`
- **Remediation:** Move personal portraits behind authenticated cloud storage prior to any public deployment or Play Store release.

### SEC-MED-03 [MEDIUM] — Status: `FIXED`
- **Description:** Vercel HTTP configuration lacks Content-Security-Policy (CSP) and Strict-Transport-Security (HSTS) response headers.
- **Evidence:** `hasCspHeader=true, hasHstsHeader=true`
- **Verification:** Verified resolved at 2026-12-03T13:59:55.649Z: hasCspHeader=true, hasHstsHeader=true
- **First / Last Detected:** `2026-12-02T07:17:51.190Z` → `2026-12-02T12:44:52.954Z`
- **Remediation:** Add strict Content-Security-Policy and Strict-Transport-Security headers in vercel.json.
