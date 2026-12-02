# Agnnu V4 Performance Report

## Web Worker & Canvas Offloading
- Living Portrait pixel morph sampling (luminance, edge magnitude via Sobel gradients, vignette shading) moved off the main UI thread into `src/workers/portraitWorker.js` via `src/workers/portraitWorkerClient.js` and `src/components/PortraitCanvas.jsx`.
- `warmPortraitWorker()` initializes during app boot alongside `recordStartupReady()` telemetry in `useAppStore`.

## Production Vite 8 Bundle Output (`ANALYZE=1 npm run build`)
Observed output from `vite v8.4.0` build (7,590 modules transformed in 25.71s; visualizer written to `project-intelligence/reports/bundle-stats.html`):
- `dist/index.html`: `1.97 kB` (`gzip: 0.72 kB`)
- `dist/assets/index-BwcyrXoa.css`: `72.35 kB` (`gzip: 12.77 kB`)
- `dist/assets/index-qG3fW6jO.js`: `234.16 kB` (`gzip: 68.01 kB`)
- `dist/assets/vendor-react-DerK_tQJ.js`: `210.02 kB` (`gzip: 65.59 kB`)
- `dist/assets/vendor-motion-C_qgPHU9.js`: `138.26 kB` (`gzip: 45.43 kB`)
- `dist/assets/vendor-icons-CDyZDgo5.js`: `178.41 kB` (`gzip: 43.22 kB`)
- `dist/assets/vendor-firestore-KvOpe57f.js`: `569.00 kB` (`gzip: 170.65 kB`)
- `dist/assets/portraitWorker-DqBzx9es.js`: `1.29 kB`
- Lazy-loaded view & modal chunks (`AlbumView`, `DailyCheckinView`, `ProfileSettingsView`, `PortraitCanvas`, `CameraCaptureModal`, `PermissionGateModal`, `QuickTraySheet`, `IdentityPickerModal`, `OfflineModal`, `UpdateModal`, `AlarmOverlayModal`) keep the initial couple shell responsive.

## Firestore Split & Cross-Version Performance
- Split high-frequency ephemeral writes (moods, GPS, typing, presence, lastPing, activeAlarm, songOfTheDay) onto `appSettings/coupleSignals` while asynchronously mirroring patches (`mirrorSignalToLegacy`) to `appSettings/coupleLive` (`mergeCoupleState`) so mixed old/new app pairs remain connected without blocking listeners.
