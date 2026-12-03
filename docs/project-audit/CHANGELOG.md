# Engineering & Release Changelog

> **Verified Audit Baseline:** `2026-12-03T130513Z` · `main@0c0d227` (`v2.6.4`, build `38`)

---

## Audit Snapshot Delta History

| Snapshot ID | Git Revision | App Version | Verified Readiness / Score | Source Modules & LOC | Verified `npm test` |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **`2026-12-03T130513Z` (Manual + Scanner)** | `main@0c0d227` | `v2.6.4` (`38`) | **Personal Ready / Closed & Public Blocked** *(Scanner raw heuristic froze at 50.5%)* | `src` 87 (`29,859 LOC`) + Java 8 (`3,382 LOC`); Scanner: 102 (`34,702 LOC`) | **`35/35` passing** (`agnnu-v4` + `agnnu-v5` + `intel`) |
| `2026-12-02T161004Z` | `main@5588eea` | `v2.3.11` (report labeled `v2.4.0` build 22) | `50.5%` Conditional Beta | 87 modules (`24,923 LOC`) | `6/6` intel-only (`0` app JS tests recorded) |
| `2026-12-02T124452Z` | `main@54922a7` | `v2.2.x` | `16.5%` | 62 modules (`18,824 LOC`) | Intel-only |

---

## Verified Releases Since Previous Audit (`5588eea` → `0c0d227`)

- **`0c0d227` (`v2.6.4`, build `38`) — 2026-12-03:** Portaled `StudyWalkthroughModal` to `document.body` (`z-[150]`) above the bottom nav dock and removed backdrop blur across `StudyWalkthroughModal`, `Dialog`, and `OfflineModal`.
- **`779456a` (`v2.6.3`, build `37`) — 2026-12-03:** Isolated `B.Tech` (`Anuj`) and `Commerce` (`Anvesha`) subjects per user, restructured Study Tab into a clean 5-tab segmented workspace, and added once-per-release `StudyWalkthroughModal`.
- **`10dc470` (`v2.6.2`, build `36`) — 2026-12-03:** Added stream recommendations, `PartnerQuizHub` scoreboards + custom/Groq shared tests, and `8` new clay 3D Study icons (`Icons3D.jsx`).
- **`b3a4e54` (`v2.6.1`, build `35`) — 2026-12-03:** Added custom couple subjects, Groq Easy/Medium/Hard MCQ calibration (`llama-3.3-70b-versatile` fallback), and LeetCode-style green streak chart (`StudyHeatmap.jsx`).
- **`ea1392a` (`v2.6.0`, build `34`) — 2026-12-03:** Launched Study Tab (`StudyTabView`, `StudyMusicPlayer` audio-only YouTube player, Focus Timer/Stopwatch, Tasks, Reminders, AI Quick Quiz, Learning Tracker, Partner Progress Sync).
- **`86006b3` (`v2.5.4`, build `33`) — 2026-12-03:** Fixed minimized whisper card scrollability and upgraded full-chat gestures/spring animations.
- **`e1bc76e` (`v2.5.3`, build `32`) — 2026-12-03:** Enlarged Android widget (`4x3`) with album preview & 5 deep-linked quick actions.
- **`34e2812` (`v2.5.2`, build `31`) — 2026-12-03:** Replaced buggy date selection with portaled `InAppDatePicker` and added Google Calendar + `.ics` export (`calendarIntegration.js`).
- **`9d4e52a` (`v2.5.1`, build `30`) — 2026-12-03:** Added device-aware Hinglish/English flirty AI notifications (`groq.js` + `PartnerSyncService`).
- **`7b24343` (`v2.5.0`, build `29`) — 2026-12-03:** Added Whisper chat custom retention days, reactions, replies, Play Core In-App Updates, and background release notifications (`AgnnuSyncWorker`).
- **`1350385` / `98c219a` / `5a5edc8` (`v2.4.4–v2.4.6`) — 2026-12-03:** Moved offline queue sync silently to backend, fixed `AlbumView` `DownloadSimple` import, shipped album widget refresh & signed `.aab`-only packaging.
- **`141a7ca` / `70f6abe` / `b5f15ba` (`v2.4.1–v2.4.3`) — 2026-12-03:** Added `AgnnuCoupleWidgetProvider`, simplified background partner alerts, and hardened R8/EncryptedPrefs/WorkManager startup.
- **`f83013d` (`v2.4.0` V5 Engine) — 2026-12-02:** Implemented V5 Offline-First `LocalDatabase` (`SQLite` + `Dexie`), `SyncEngine`, `MessagingEngine`, `AttachmentQueue`, `ConflictResolver`, `firestore.rules`, `api/media/*`, PBKDF2 `AppLock`, `@sentry/react` scrubbing, and `scripts/agnnu-v5.test.mjs`.
