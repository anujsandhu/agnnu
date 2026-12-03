# Engineering Development Roadmap (Live Snapshot)

> **Generated:** 2026-12-03T13:59:55.685Z | Linked dynamically to open security findings.

### RM-A1: Enable Firebase Auth & Scope Firestore Rules
- **Phase:** Phase A — Critical Fixes | **Priority:** P0 | **Complexity:** High | **Status:** `COMPLETED`
- **Dependencies:** None
- **Acceptance Criteria:** firestore.rules rejects unauthenticated requests (`request.auth != null`) and scopes reads/writes to couple membership.

### RM-A2: Add Authenticated Serverless API for Signed Cloudinary Operations
- **Phase:** Phase A — Critical Fixes | **Priority:** P0 | **Complexity:** Medium | **Status:** `COMPLETED`
- **Dependencies:** RM-A1
- **Acceptance Criteria:** Photo uploads use signed short-lived tokens and portrait deletes invoke Cloudinary destroy API.

### RM-A3: Harden App Lock PIN Derivation & Remove Hardcoded Default PIN
- **Phase:** Phase A — Critical Fixes | **Priority:** P0 | **Complexity:** Medium | **Status:** `COMPLETED`
- **Dependencies:** RM-A1
- **Acceptance Criteria:** No hardcoded DEFAULT_PIN or static LOCK_SALT; per-user PBKDF2 hashing and EncryptedSharedPreferences natively.

### RM-A4: Fix Android ExampleInstrumentedTest Package ID Mismatch
- **Phase:** Phase A — Critical Fixes | **Priority:** P1 | **Complexity:** Low | **Status:** `PLANNED`
- **Dependencies:** None
- **Acceptance Criteria:** ExampleInstrumentedTest.java asserts 'agunnu.vercel.app'.

### RM-B1: Multi-Tenant /couples/{coupleId} Schema Migration
- **Phase:** Phase B — Core Completion | **Priority:** P1 | **Complexity:** High | **Status:** `COMPLETED`
- **Dependencies:** RM-A1
- **Acceptance Criteria:** All Firestore documents isolate per coupleId with crypto-random expiring pairing codes.

### RM-B2: Offline Album Viewing & Accurate >30-Day Streaks
- **Phase:** Phase B — Core Completion | **Priority:** P2 | **Complexity:** Medium | **Status:** `PLANNED`
- **Dependencies:** None
- **Acceptance Criteria:** Cached IndexedDB album photos remain browsable offline; streaks do not truncate at limit(30).

### RM-C1: Decompose Monolithic App.jsx & Remove Dead Dependencies
- **Phase:** Phase C — Optimization | **Priority:** P1 | **Complexity:** Medium | **Status:** `PLANNED`
- **Dependencies:** RM-B1
- **Acceptance Criteria:** Extract feature hooks, drop unused lucide-react & dead exports, lazy-load Firebase SDK chunk after App Lock.

### RM-D1: Replace 12s Android REST Polling with Event-Driven FCM Push
- **Phase:** Phase D — Production Readiness | **Priority:** P0 | **Complexity:** High | **Status:** `COMPLETED`
- **Dependencies:** RM-A1, RM-A2
- **Acceptance Criteria:** Partner online, alarm, activity, and ping alerts deliver via FCM without continuous REST polling.

### RM-D2: Automated Vitest + ESLint + Playwright + Crashlytics Setup
- **Phase:** Phase D — Production Readiness | **Priority:** P1 | **Complexity:** Medium | **Status:** `COMPLETED`
- **Dependencies:** RM-C1
- **Acceptance Criteria:** Zero high npm CVEs, strict CSP header in vercel.json, unit/E2E coverage enforced in CI.

### RM-E1: Client-Side E2E Encryption for Secret Whispers & Android Glance Widget
- **Phase:** Phase E — Future Development | **Priority:** P3 | **Complexity:** High | **Status:** `PLANNED`
- **Dependencies:** RM-B1
- **Acceptance Criteria:** Whispers encrypted via ECDH couple keypair and live widget displays partner mood + distance.
