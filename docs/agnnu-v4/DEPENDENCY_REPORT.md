# Agnnu V4 Dependency Report

| Package | Exact Version | Purpose | Required / Optional | Integration Location |
|---|---|---|---|---|
| `zustand` | `5.1.0` | Lightweight reactive store for UI sync status & perf telemetry | Required | `src/store/useAppStore.js` |
| `@tanstack/react-query` | `5.108.4` | Async query caching, retries & release/manifest fetch reuse | Required | `src/main.jsx`, `src/App.jsx` |
| `@capacitor/haptics` | `9.0.0` | Native Android tactile feedback engine | Required | `src/utils/haptics.js` |
| `@capacitor/status-bar` | `9.0.2` | Theme-adaptive Android edge-to-edge status bar chrome | Required | `src/utils/nativeChrome.js` |
| `@capacitor/keyboard` | `9.0.0` | IME visibility detection to hide bottom dock while typing | Required | `src/utils/nativeChrome.js` |
| `@sentry/react` | `11.22.0` | PII-scrubbed crash and error monitoring when DSN configured | Optional (DSN-gated) | `src/utils/monitoring.js`, `src/App.jsx` |
| `rollup-plugin-visualizer` | `7.3.0` | Bundle treemap inspection (`ANALYZE=1 npm run build`) | DevOnly (`devDependencies`) | `vite.config.js` |

## Redundancy Avoidance
- Retained `framer-motion` (`^12.38.0`) as the sole animation & gesture runtime instead of duplicating React Spring or GSAP.
- Retained existing IndexedDB portrait cache (`src/utils/imageCache.js`) + Firestore `persistentLocalCache` rather than adding Dexie on top.
