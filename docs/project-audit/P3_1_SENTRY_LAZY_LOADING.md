# P3.1 Sentry Lazy Loading Verification Report

**Target:** `Agnnu v2.6.5` (Build `39`) · [monitoring.js](file:///Users/anujsandhu/Projects/anvesha/src/utils/monitoring.js)  
**Environment:** Brave/Chromium Headless (`412x915` CDP) serving Vite preview (`dist/` without DSN and an isolated temporary build with `VITE_SENTRY_DSN` configured)  
**Raw Evidence:** [p3-1-verification.json](file:///Users/anujsandhu/Projects/anvesha/project-intelligence/reports/p3-1-verification.json)

---

## 1. Verification Summary

- Note: Moving `@sentry/react` to dynamic `import('@sentry/react')` splits the SDK into its own asynchronous Vite chunk (`dist/assets/esm-BECf-tAx.js`, `453.83 KB` raw / `150.75 KB` gzip); `@sentry/react` remains an installed dependency when configured, and is **never requested over the network** when `VITE_SENTRY_DSN` is absent.

| Check | `VITE_SENTRY_DSN` Unset (`dist/`) | `VITE_SENTRY_DSN` Configured (Isolated Build) | Status |
| :--- | :--- | :--- | :--- |
| Eager Sentry `<link rel="modulepreload">` in `dist/index.html` | `0` | `0` | `PASS` |
| Eager Sentry chunk request at mount | `0` | `0` | `PASS` |
| Sentry chunk (`esm-BECf-tAx.js`) request count after `2.7–2.9s` idle | `0` | `1` (`+453 ms` idle offset) | `PASS` |
| Post-unlock + navigation + soak Sentry requests | `0` | — | `PASS` |
| Total initial HTTP requests / JS requests (no DSN) | `67` total / `27` JS (`501,412` B transferred) | — | `PASS` |
| Duplicate initialization / duplicate chunk requests | N/A | `1` total (`sentryPromise` singleton + `initialized` guard) | `PASS` |
| Runtime console errors | `0` | `0` | `PASS` |

---

## 2. Code Audit & Hardening (`src/utils/monitoring.js`)

1. **Zero Eager Import:** Confirmed zero top-level static `import ... from '@sentry/react'` statements; SDK loads exclusively via `import('@sentry/react')` inside `loadSentryIfConfigured()`.
2. **Idempotence & Toggle Safety:**
   - `initMonitoring()` checks `if (initialized) return;` and now checks `if (getConfiguredDsn() && monitoringEnabled)` before scheduling the idle loader.
   - `sentryPromise` singleton ensures concurrent `captureSafeError()` / idle callbacks never trigger duplicate fetches or duplicate `mod.init(...)` calls.
   - `setMonitoringEnabled(false)` disables telemetry updates and disconnects `PerformanceObserver`; `setMonitoringEnabled(true)` cleanly re-attaches the long-task observer if already initialized.
3. **Zero PII Exposure (`scrubSensitiveEvent` + `sendDefaultPii: false`):**
   - Strips `event.user`, `request.cookies`, `request.headers`, URL query strings, `console` breadcrumb payloads, and sensitive keys (`body`, `message`, `caption`, `pinHash`, `lat`, `lng`, plus P3.1 additions `email`, `phone`, `token`, `idToken`, `pairingCode`).
4. **Automated Regression Coverage:** Enforced in [agnnu-p3-perf.test.mjs](file:///Users/anujsandhu/Projects/anvesha/scripts/agnnu-p3-perf.test.mjs) (`P3-E/G`, `P3-H`, `P3.1-A/B/C`).
