# Us page redesign acceptance

The original Us screen stacked full feature editors under the relationship card. The hero combines the couple overview, four shortcuts, and Connection details for mood, location, device status and pings. The heading opens profile settings and the bell opens the Notifications control. Today’s check-ins, Daily Moments, Plans & Memories and Love Letters follow the hero. Daily Moments and Love Letters each have one heading, and the decorative quotation is removed. Special Days and Bucket List appear together, and both forms retain drafts after visiting a focused feature. The centered hero uses a local pastel sky image. The check-in summaries are read-only. The four global tabs remain Us, Daily, Study and Album.

| Phase | Files and result | Verification |
| --- | --- | --- |
| Architecture | `US_PAGE_INFORMATION_ARCHITECTURE.md` and `US_PREMIUM_DESIGN_AUDIT.md` record ownership, UI state, listener and offline dependencies, themes, and the icon inventory. | Baseline Git tree was clean. All 51 existing tests passed. |
| Navigation | `UsNavigation.jsx`, `CoupleSpaceView.jsx`, `WhisperChatModal.jsx`, `Dialog.jsx`, and `InAppSelect.jsx` handle focused screens and overlay back. | Browser back and forward, the Android bridge callback, in-app Back, and in-app date picker back passed. |
| Dashboard and feature layout | `UsDashboard.jsx`, `CoupleSpaceView.jsx`, and `usCollection.js` render the compact dashboard and inline sections. Bucket and letter subscriptions run while the dashboard is visible. | The three focused screens and the inline cards passed. The browser verified the four shortcuts and Connection within the hero, the notification bell’s destination, matching card corners, unique headings, read-only check-in summaries, and both Plans editors together. It sent a Hug and checked its thread bubble and clay icon, saved and selected a custom mood, removed it, verified the three reorderable sections, queued a Whisper and plan offline, and found both after reopening. Two new tests cover offline item reconciliation, stale updates and listener cleanup. |
| Visual refinement | `Premium3DIcon.jsx`, `AvatarChip.jsx`, `us.css`, `index.css`, `App.jsx`, `src/assets/premium/`, and `public/icons/premium/` supply the themed layout, avatar initials fallback and local clay icons and an optimized background image at `public/us-cards/editorial-sky.webp`. The four dock icons are bundled for offline use. | Chromium checks passed at 320, 360, 375, 390, 412, 430, 768 and 1280 px. The browser verified the dock icons loaded after the offline flow. |
| Regression | `scripts/agnnu-us-browser.mjs`, `scripts/agnnu-us-collection.test.mjs`, and `package.json` provide repeatable checks. | `npm run lint`, `npm test` (53 passed), `npm run build`, Capacitor sync, and Android `assembleDebug testDebugUnitTest` (2 unit tests passed). |

## Screenshots

Captured from an isolated browser at 390 × 844 unless otherwise noted. The original and new light screenshots use the same viewport.

- [Original Us dashboard](us-redesign/00-before-dashboard.png)
- [Updated Us dashboard](us-redesign/01-dashboard.png) and [Charcoal theme](us-redesign/10-midnight-dashboard.png)
- [Connection thread](us-redesign/02-connection.png), [custom mood picker](us-redesign/12-mood-picker.png), [Soundtrack](us-redesign/03-soundtrack.png), [Direct Signal](us-redesign/04-direct-signal.png), and [Whisper Chat](us-redesign/08-whisper-chat.png)
- [Daily Moments](us-redesign/05-daily-moments.png), [Special Days](us-redesign/06-plans-memories.png), [Bucket List](us-redesign/06b-bucket-list.png), and [Love Letters](us-redesign/07-love-letters.png)
- [Returned to Us with browser Back](us-redesign/09-browser-back.png) and [320 px view](us-redesign/11-dashboard-320.png)

## Performance

The Us JavaScript chunk was 74,289 bytes before and 68,094 bytes after. Gzip size was 18,874 to 18,935 bytes, plus 2,592 bytes of Us CSS. Whisper Chat’s lazy JavaScript chunk changed from 8,803 to 8,857 bytes gzip. The pastel sky image adds 5,372 bytes. In one local Chromium run, clicks reached the Soundtrack and Direct Signal headings in 37 and 45 ms. The first Whisper opening, including lazy rendering, took 373 ms. These are single-run local timings with no device or network benchmark.

The icon family comes from generated transparent clay artwork. The original sheet used muted rose, mauve and ivory. Hug and Kiss use matching clay renders of two embracing figures and closed lips. The 18 optimized icons are 96 × 96 WebP files totaling 45,972 bytes. The sky background is a separate generated pastel-cloud texture optimized to a 960 px WebP. Whisper Chat remains lazy-loaded and retains the existing message window.

## Reproduce the browser checks

Start a local Vite server with the Firebase API key, auth domain, project ID and app ID empty. Launch a fresh Chromium profile with remote debugging on port 9283. Run `node scripts/agnnu-us-browser.mjs`. The test defaults to `http://127.0.0.1:4183` and refuses to write test data when it detects a configured Firebase environment. Set `AGNNU_SMOKE_SCREENSHOTS` to save screenshots. The browser test exercises the actual app using local storage and IndexedDB.

## Verification limits

Android hardware Back, camera, GPS, notification sound and vibration were not exercised on a device because no device or emulator was attached. The Android bridge callback passed in Chromium. Browser mutation tests used an isolated local profile with Firebase disabled, so live partner-to-partner delivery and production synchronization were not exercised. Existing automated tests cover the queue, conflict resolution, receipt handling, media and native wiring.
