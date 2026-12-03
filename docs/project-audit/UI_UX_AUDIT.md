# UI/UX, Interaction & Motion Design Audit

> **Snapshot:** `2026-12-03T130513Z` · **Revision:** `main@0c0d227` (`v2.6.4`, build `38`)  
> **Reference Direction:** Lovora-inspired romantic editorial minimalism, responsive tactile controls, clean visual hierarchy, and reliable Android touch gestures.

---

## 1. Design Tokens & Visual Language (`src/config/designTokens.js`, `src/index.css`)

- **Themes Supported:** `dark`, `light`, `romance` via CSS variables (`--surface-canvas`, `--surface-card`, `--surface-card-strong`, `--surface-well`, `--surface-header`, `--surface-nav`, `--accent`, `--border-subtle`).
- **3D Tactile Icon System (`src/components/Icons3D.jsx`, `989 LOC`):** Cohesive claymorphic SVG suite (`Heart3D`, `Camera3D`, `Album3D`, `StudyBook3D`, `StudyCap3D`, `StudyFlame3D`, `StudyHeadphones3D`, `StudyTimer3D`, `StudyQuizBrain3D`, `StudyTrophy3D`, `StudyChecklist3D`, `StudyBell3D`).
- **Motion System (`MotionConfig reducedMotion="user"`, `androidMotion.js`):** Respects OS reduced-motion preferences cleanly (`index.css` `@media (prefers-reduced-motion: reduce)` + Framer Motion root wrapper).

---

## 2. Screen-by-Screen Audit & Redesign Opportunities

| Screen / Component | Current UX State | Verified Friction & Visual Debt | Lovora-Inspired Upgrade Priority |
| :--- | :--- | :--- | :--- |
| **Us Home Dashboard (`CoupleSpaceView.jsx`)** | Header greeting, Hero card, Mini Whisper, Moods/Pings, Quick Notes, Alarm, Song, Bucket List, Love Notes, Special Dates, Drag Reorder (`Reorder.Group`) | **High card density:** `10+` vertically stacked cards with uneven densities and `3,171 LOC` tightly coupled UI; card artwork (`us-cards/*.webp`) competes with text contrast on compact cards. | **Split cleanly:** Group primary daily intimacy (`Partner Hero`, `Mini Chat`, `Mood Pulse`) above progressive collapsible sheets; unify card padding (`16px`/`20px` scale) & consistent typographic rhythm. |
| **Living Portrait (`PortraitCanvas.jsx` + Tab)** | Fullscreen or contained ASCII/Emoji canvas with aura overlay | Continuous particle loop + many floating glass pill controls (`App.jsx:2439–2639`) using `backdrop-blur-xl`. | Auto-fade floating overlay controls after `3s` idle cleanly (already partially patterned) + replace heavy blur stack with crisp semi-opaque obsidian surfaces. |
| **Whisper Full Chat (`WhisperChatModal.jsx`, `WhisperProfileSheet.jsx`)** | Full-screen chat with replies, reactions, image picker, custom chat retention days, mute, swipe gestures | **Scroll/gesture friction fixes shipped (`v2.5.4`)**, **but** chat list is unvirtualized (`all retained messages` mapped in DOM); lacks delivery/read checkmarks cleanly aligned to WhatsApp mental model across both `main` and `whisper` threads. | Add virtualized/windowed message list (`>100` msgs), crisp single/double/blue-tick visual clarity, swipe-to-reply spring haptic snap, and cleaner photo lightbox transition. |
| **Study Tab (`StudyTabView.jsx` + `StudyWalkthroughModal.jsx`, `v2.6.0–v2.6.4`)** | 5-tab workspace (`Focus`, `Quick Quiz`, `Tasks`, `Streak`, `Scores & Tests`), personal stream subjects only, audio-only YT controller, LeetCode green chart, portal walkthrough | Just de-cluttered in `v2.6.3` & overlay-fixed in `v2.6.4`; `StudyTabView` still renders inside single `1,585 LOC` file and timer ticks every `1s` across parent. | Extract leaf subcomponents cleanly (`FocusTimerCard`, `QuickQuizCard`, `StudyTasksCard`) so 1s timer ticks don't re-render sibling trees. |
| **Daily Check-In (`DailyCheckinView.jsx`)** | Morning/Evening IST slots + 30-day streak & camera capture | Card layout functional, **but** lacks side-by-side "Today's Pair Reveal" interactive card flip / blurred-until-both-submit romantic unlock moment. | Add dual-card flip / reveal animation when both Anuj and Anvesha complete a slot (`SwipeCardDeck` / Motion spring). |
| **Photo Album (`AlbumView.jsx`)** | Cloud gallery, upload, like, `PinchZoomViewer` lightbox | Shows `3` blurred header chips; offline mode needs seamless browsable gallery from IndexedDB `mediaBlobs` instead of blocking offline UX. | Add horizontal shared-element transition into `PinchZoomViewer` (`layoutId`), offline cached album indicator, and masonry spacing consistency. |
| **Modals, Date/Select Trays (`Dialog.jsx`, `InAppDatePicker.jsx`, `InAppSelect.jsx`, `QuickTraySheet.jsx`)** | Portaled bottom trays (`InAppDatePicker`, `InAppSelect`, `StudyWalkthroughModal` fixed in `v2.6.4`) | **Inconsistency:** `Dialog.jsx` still pulls `lucide-react` (`AlertTriangle`) while entire app uses Phosphor; `QuickTraySheet.jsx` uses non-portaled `z-40` relative to parent vs `z-[135]` portal sheets. | Standardize **every** modal/bottom sheet on `createPortal(..., document.body)` + dim-only `bg-black/60` (`no blur`), drag handle bar (`v2.3.10`), and Phosphor icons exclusively. |
| **Profile & Settings (`ProfileSettingsView.jsx`, `AppLock.jsx`)** | Identity switch, theme, wallpaper, PIN lock, biometric, export, debug/telemetry | Settings modal (`928 LOC`) packs debug stats, wallpaper picker, haptics, PIN, pairing code, and auto-updater into one dense scroll sheet. | Group into clear editorial sections (`Account & Pairing`, `Security & Biometrics`, `Appearance`, `Notifications & Calendar`, `Diagnostics`). |

---

## 3. Gesture & Interaction Matrix (Current Coverage)

- **Implemented (`src/components/gestures/`):**
  - `PullToRefresh.jsx` (used in `CoupleSpaceView`, `StudyTabView`)
  - `PinchZoomViewer.jsx` (`AlbumView` lightbox)
  - `SwipeCardDeck.jsx` (available primitive; check adoption across memories/questions)
  - Drag-to-dismiss bottom sheets (`Dialog`, `OfflineModal`, `InAppDatePicker`, `ProfileSettingsView`)
  - `Reorder.Group` drag-and-drop dashboard tiles (`CoupleSpaceView`)
- **Missing / Target Phase E Interactions:** Shared-element photo lightbox transitions (`layoutId`), swipe-right-to-reply spring threshold feedback in Whisper chat, interactive memory stack browsing in Album/Us, and Android predictive back animation alignment (`enableOnBackInvokedCallback="true"`).
