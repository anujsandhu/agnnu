# Production Readiness Scorecard & Rollout Assessment

> **Snapshot:** `2026-12-03T130513Z` · **Revision:** `main@0c0d227` (`v2.6.4`, build `38`)  
> **Rule:** `UNKNOWN` checks **never** count as passed (`0` points awarded). All statuses reflect verified manual code inspection rather than optimistic heuristic guesses.

---

## 1. Rollout Readiness by Target Environment

| Deployment Tier | Verdict | Justification & Blockers |
| :--- | :---: | :--- |
| **1. Personal Use (Anuj & Anvesha only)** | **READY (With Caution)** | Core features, Study tab, V5 offline message queues, Home widget, and Play build work cleanly. Keep pairing private & deploy hardened rules cleanly once native token sync lands. |
| **2. Private Beta (Trusted Testers)** | **CONDITIONAL / BLOCKER** | Blocked by **`SEC-CRIT-01R`** (any anonymous UID can register in `coupleMembers` bypassing rules) and **`SEC-HIGH-01R`** (Android REST polling fails `403` under strict rules). |
| **3. Play Console Internal Testing** | **CONDITIONAL / BLOCKER** | Signed `v2.6.4` `.aab` builds (`4.1M`), **but** upload should wait until `SEC-CRIT-01R`, `ExampleInstrumentedTest`, and `PartnerSyncService` auth token gaps are fixed. |
| **4. Play Console Closed Testing** | **BLOCKED** | Blocked by `PartnerSyncService` `4s/12s` battery-draining polling (replace with FCM), inactive Sentry telemetry (`VITE_SENTRY_DSN` unset), and exposed client `VITE_GROQ_API_KEY`. |
| **5. Public Play Store Release** | **BLOCKED (6 Hard Blockers)** | Multi-tenant `/couples/{coupleId}` isolation missing, anonymous auth rule bypass (`SEC-CRIT-01R`), personal portraits shipped in `public/`, unsigned Cloudinary Android fallback, 5 high npm CVEs, and zero live E2E/device hardware perf proofs. |

---

## 2. Verified Readiness Scorecard Matrix

| Category | Weight | Status | Verified Evidence Observed |
| :--- | :---: | :---: | :--- |
| **Authentication & Membership Isolation** | `12%` | **FAIL** | Firebase Anonymous Auth active, **but** `firestore.rules:23` lets any signed-in UID self-register into `coupleMembers/{uid}` (`SEC-CRIT-01R`). |
| **Authorization & Tenant Scope** | `12%` | **PARTIAL** | All `11` Firestore paths enforce `isCoupleMember()`, **but** hardcoded `anuj`/`anvesha` singleton architecture prevents multi-couple isolation. |
| **Android / API Token Alignment** | `12%` | **FAIL** | Android `PartnerSyncService`, `AgnnuSyncWorker`, and `AgnnuWidgetStore` call Firestore REST without Firebase Auth Bearer token; `/api/groq` unauthenticated (`SEC-HIGH-01R`, `SEC-HIGH-02R`). |
| **Media Upload & Personal Asset Security** | `8%` | **FAIL** | Native Android falls back to unsigned Cloudinary preset; `/api/media/*` skips `isCoupleMember()` check; `5` personal JPEGs (`~568 KB`) remain public under `public/` (`SEC-MED-02`). |
| **App Lock & Device Crypto** | `6%` | **PASS** | `appLock.js`: PBKDF2-SHA256 `100,000` iterations, `16B` salt, constant-time compare, `5`-attempt cooldown; `AgnnuSecurePrefs` + Strong/Weak `BiometricPrompt` verified. |
| **Automated JS & Native Testing** | `10%` | **PARTIAL** | `35/35` JS tests (`5` intel + `17` v4 + `13` v5) pass cleanly (`npm test`), **but** Android unit test is a `2+2` stub, `ExampleInstrumentedTest` is **broken**, and E2E/CI lint/typecheck are absent. |
| **Build & Bundle Packaging** | `8%` | **PASS** | Vite build compiles cleanly (`29` assets, `1,994.95 kB`) and Gradle `bundleRelease` produces signed R8-minified `.aab` (`4.1M`). |
| **Offline-First Data Engine (V5)** | `8%` | **PARTIAL** | Core chat/check-ins/notes/bucket durable outbox implemented & unit-tested; Study tab uses `localStorage` and Android WorkManager does not drain native outbox. |
| **Dependency Vulnerabilities** | `6%` | **FAIL** | `npm audit` reports `5 High` (`@firebase/firestore`, `@firebase/firestore-compat`, `@grpc/grpc-js`, `firebase`, `tar`). |
| **Performance & Bundle Hygiene** | `6%` | **PARTIAL** | Portrait worker offloaded cleanly, **but** monolith files (`App` `3.1k`, `CoupleSpace` `3.1k`), `10` `backdrop-blur-xl` layers, duplicate `lucide-react` + `React Query`, blob URL leak, and hardware FPS **`UNKNOWN`**. |
| **Logging, Crash & Telemetry** | `5%` | **FAIL** | `@sentry/react` scrubber implemented in `monitoring.js`, **but** `VITE_SENTRY_DSN` is unset (`no-op` at runtime) and zero native Android Crashlytics exists. |
| **FCM Push & Background Reliability** | `4%` | **FAIL** | `google-services.json` & `firebase-messaging` absent; `PartnerSyncService` polls REST every `4s/12s`. |
| **Live Console Rules, Backups & Two-Device E2E** | `3%` | **UNKNOWN** | External Firebase Console state, GCP backup schedule, and physical two-phone Perfetto/offline stress results unverified locally. |
