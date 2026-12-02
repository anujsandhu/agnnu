# Agnnu V4 Technology Stack

## Platform & Runtime Foundation
- **Framework**: React `^19.3.1` with React DOM `^19.3.1`, Vite `^8.0.3`, and Tailwind CSS `^4.2.2` (`@tailwindcss/vite`).
- **Native Shell**: Capacitor `^9.0.0` (`@capacitor/core`, `@capacitor/android`, `@capacitor/cli`, `@capacitor/local-notifications`).
- **Realtime Sync & Media**: Firebase Firestore `^13.4.0` (`persistentLocalCache` + `persistentMultipleTabManager`), Cloudinary image storage, and IndexedDB image caching.
- **AI Personalization**: Groq Chat Completions API (`src/services/groq.js`, `api/groq.js`) using `qwen/qwen3.8-27b` primary with `openai/gpt-oss-20b` fallback via gitignored `VITE_GROQ_API_KEY`.

## Added V4 Engineering Stack
- **State & Async Caching**: `zustand@5.1.0` (`src/store/useAppStore.js`) and `@tanstack/react-query@5.108.4` (`QueryClientProvider` in `src/main.jsx`).
- **Native Android Integration**: `@capacitor/haptics@9.0.0` (`src/utils/haptics.js`), `@capacitor/status-bar@9.0.2`, and `@capacitor/keyboard@9.0.0` (`src/utils/nativeChrome.js`).
- **Observability & Tooling**: `@sentry/react@11.22.0` (`src/utils/monitoring.js` with PII scrubbing) and `rollup-plugin-visualizer@7.3.0` (`ANALYZE=1` in `vite.config.js`).
- **Motion Engine**: Unified on `framer-motion@^12.38.0` (`<MotionConfig reducedMotion="user">`) without adding competing GSAP/React Spring engines.
