# Production Readiness Scorecard (Live Snapshot)

> **Generated:** 2026-12-02T07:22:37.262Z | **Snapshot:** `2026-12-02T072237Z` | **Git:** `main@2217b48`

- **Verified Readiness Score:** **16.5%**
- **Checks Actually Verified:** **90%** *(UNKNOWN checks earn 0 points cleanly)*
- **Verdict:** **Not Production Ready (Single-Couple Prototype)**
- **Breakdown:** PASS `1` · PARTIAL `3` · FAIL `7` · UNKNOWN `2`

| Check | Weight | Status | Verification Method | Observed Evidence |
| :--- | :---: | :---: | :--- | :--- |
| Authentication | 12% | **FAIL** | Static inspection of firestore.js, appLock.js, & IdentityPickerModal.jsx | No Firebase Auth or JWT; mutable localStorage identity & weak static-salt 4-digit PIN |
| Authorization & Isolation | 12% | **FAIL** | Static inspection of firestore.rules & pairing flows | All endpoints operate without role enforcement on single global couple doc |
| Database Security Rules | 12% | **FAIL** | Parsed local firestore.rules (live Console rules UNKNOWN) | Parsed 6 open match blocks ('allow read, write: if true') |
| API & Header Security | 8% | **PARTIAL** | Static inspection of vercel.json & PartnerSyncService.java | Basic headers configured in vercel.json; CSP/HSTS missing & Android REST passes apiKey in URL query |
| Media Upload & Asset Security | 8% | **FAIL** | Inspection of cloudinary.js, public/, & AlbumView delete handler | Unsigned Cloudinary upload preset, orphaned CDN deletions, & static couple JPEGs in public/ |
| Automated Testing & Linting | 10% | **FAIL** | Executed test-collector & parsed package.json + Gradle test suites | 0 JS app tests; Android instrumented test fails package match (true) |
| Build & Release Packaging | 8% | **PASS** | Executed npm run build & checked Vite output + release artifacts | Vite build succeeded in 1728ms (23 assets) |
| Dependency Health (npm audit) | 6% | **FAIL** | npm audit --json (checked) + AST/regex import scan | 5 high CVEs; unused deps: lucide-react |
| Android Native Reliability | 6% | **UNKNOWN** | Inspected AndroidManifest.xml, gradle configs, R8 flags (hardware execution UNKNOWN) | versionCode 8, targetSdk undefined, foreground service polling vs FCM |
| Performance & Bundle Hygiene | 5% | **PARTIAL** | Analyzed dist/assets chunk sizes & imageCache lifecycle | 1392.72 kB total bundle; 3 bottlenecks flagged |
| Logging, Crash & Telemetry | 5% | **FAIL** | Searched repository for Crashlytics, Sentry, & analytics SDKs | Zero automated crash reporting or production telemetry integrated |
| Database Backups & Recovery | 4% | **UNKNOWN** | Repository inspection (external GCP Firestore scheduled export policy cannot be verified offline) | No backup/export scripts in repository; GCP Console backup policy unverified |
| Deployment & CI/CD Configuration | 4% | **PARTIAL** | Inspected vercel.json & .github/workflows/ | vercel.json=true, ciWorkflows=ci-release.yml, project-intelligence.yml |
