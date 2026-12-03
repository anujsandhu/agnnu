# Infrastructure & Deployment Documentation

> **Snapshot:** `2026-12-03T130513Z` · **Revision:** `main@0c0d227` (`v2.6.4`, build `38`)  
> *Live Vercel runtime logs and Google Play Console release tracks remain external to the repository (`UNKNOWN`).*

---

## 1. Web Hosting & Serverless Runtime (`vercel.json`)

- **Hosting Target:** Vercel static Vite build (`dist/`) + Node Serverless Functions (`api/`).
- **Security Headers Verified in `vercel.json`:**
  - `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(self), geolocation=(self)`
  - `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
  - `Content-Security-Policy`: `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://res.cloudinary.com https://i.ytimg.com; media-src 'self' data: blob:; connect-src 'self' https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://api.cloudinary.com https://api.groq.com; frame-src https://www.youtube.com https://www.youtube-nocookie.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none';`
  - **Immutable Cache:** `/assets/*` (`max-age=31536000, immutable`); **No-Cache:** `/version.json`, `/sw.js`.
- **PWA Service Worker (`public/sw.js`):** Cache `iloveyou-app-v6` — Cache-First for `/assets/*` and static media, Network-First for HTML shell; explicitly unregistered inside Capacitor Android WebView (`src/main.jsx:61`).

---

## 2. Android Build & Packaging (`android/`, `scripts/pack-release.mjs`)

- **Application Identity:** Package `agunnu.vercel.app` · Namespace `com.anvesha.iloveyou` · Version **`2.6.4`** (`versionCode 38`).
- **Signing & Shrinking:** Release keystore loaded from `android/keystore.properties` (excluded from git); V1–V4 signing enabled; R8 `minifyEnabled true` + `shrinkResources true`.
- **Verified Latest Build Output (`release/`):**
  - **`release/agnnu-v2.6.4-play.aab`** (`4.1M`, Play Store App Bundle — APKs omitted/removed per user preference since `v2.4.5`).
  - **`release/version.json`** (`350B`, version `2.6.4`, build `38`).
- **In-App Updates:** Google Play Core `AppUpdateManager` (`IMMEDIATE` / `FLEXIBLE`) + periodic background release check via `AgnnuSyncWorker` against `appSettings/appRelease`.

---

## 3. CI/CD Workflows (`.github/workflows/`)

- **`ci-release.yml`:** Triggers on push/PR to `main` and `v*` tags; installs Node `22`, populates `.env` from GitHub Secrets, runs build & release workflows. **Gaps observed:** `.env` block in `ci-release.yml` omits `VITE_SENTRY_DSN`, `VITE_GROQ_PROXY_URL`, and `VITE_MEDIA_SIGN_URL`!
- **`project-intelligence.yml`:** Runs automated audit scripts; should execute `npm test` and lint checks cleanly once fixed.
