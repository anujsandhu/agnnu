# P3.1 Firestore Legacy Migration Compatibility Report

**Target:** `Agnnu v2.6.5` (Build `39`)  
**Audited Files:** [firestore.js](file:///Users/anujsandhu/Projects/anvesha/src/services/firestore.js), [PartnerSyncService.java](file:///Users/anujsandhu/Projects/anvesha/android/app/src/main/java/com/anvesha/iloveyou/PartnerSyncService.java), [AgnnuCoupleWidgetProvider.java](file:///Users/anujsandhu/Projects/anvesha/android/app/src/main/java/com/anvesha/iloveyou/AgnnuCoupleWidgetProvider.java), [AgnnuSyncWorker.java](file:///Users/anujsandhu/Projects/anvesha/android/app/src/main/java/com/anvesha/iloveyou/AgnnuSyncWorker.java), [firestore.rules](file:///Users/anujsandhu/Projects/anvesha/firestore.rules)  
**Test Evidence:** `P3.1-D` in [agnnu-p3-perf.test.mjs](file:///Users/anujsandhu/Projects/anvesha/scripts/agnnu-p3-perf.test.mjs) & `agnnu-v4.test.mjs` (`mergeCoupleState`).

---

## 1. Why This Audit Was Required

Phase P3 removed background dual-writes (`mirrorSignalToLegacy`) to `appSettings/coupleLive` from four high-frequency signal writers in `src/services/firestore.js`:
- `updatePartnerLocation`
- `updatePartnerPresence`
- `updatePartnerDeviceStatus`
- `updatePartnerTyping`

P3.1 audited every producer and consumer across the web app, Capacitor Android native background services, home-screen widgets, notifications, and Firestore rules.

---

## 2. Producer / Consumer Compatibility Matrix

| Feature / Path | Writer(s) & Target Doc | Web Reader (`v2.6.x`) | Android Native Readers (`PartnerSyncService`, `AgnnuSyncWorker`, Widget) | Hypothetical Obsolete Pre-`coupleSignals` Web Client | Compatibility Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Live GPS (`locations.*`) | Web & `PartnerSyncService` → `coupleSignals` only | `coupleLive` + `coupleSignals` (`pickNewerPartnerMap` by `updatedAt`) | Reads/writes **`coupleSignals` only** | Would miss high-freq updates if strictly reading `coupleLive` | `PASS` (Supported `v2.4+` / Native) |
| Presence (`presence.*`) | Web → `coupleSignals` only | `coupleLive` + `coupleSignals` (by `lastSeenAt`) | Reads/writes **`coupleSignals`** | Would miss high-freq presence | `PASS` (Supported `v2.4+` / Native) |
| Battery / Charging / Screen (`deviceStatus.*`) | Web & `PartnerSyncService` → `coupleSignals` only | `coupleLive` + `coupleSignals` (by `updatedAt`) | Reads/writes **`coupleSignals` only** | Would miss high-freq telemetry | `PASS` (Supported `v2.4+` / Native) |
| Live Typing (`typing.*`) | Web → `coupleSignals` only | `coupleLive` + `coupleSignals` (by `at`) | Not polled natively; Web reads `coupleSignals` | Would miss typing pill | `PASS` (Supported `v2.4+`) |
| Moods, Pings, AI Push, Alarms, Whisper Chat, Study Progress/Challenges | Web & Widget (`lastPing`) → `coupleSignals` + **`mirrorSignalToLegacy`** → `coupleLive` | `coupleLive` + `coupleSignals` | Reads/writes **`coupleSignals`** | Still synced via `mirrorSignalToLegacy` | `PASS` |
| Profiles, Wallpaper, Custom Moods/Quick Notes/Questions, Seed Tombstones | Web → `coupleLive` | `coupleLive` + `coupleSignals` | Reads `album` / `dailyAnswers` / `coupleSignals` | Reads `coupleLive` | `PASS` |
| Daily Answers | Web → sharded `dailyAnswers/{dayKey}` (plus fallback read on `coupleLive.dailyAnswers`) | Reads sharded `dailyAnswers` + merges `coupleLive`/`coupleSignals` | N/A (Web feature) | Fallback preserved | `PASS` |

---

## 3. Audit Conclusions & Safety Rules

1. **Zero Impact on Supported Web & Native Clients:** Every Android Java component (`PartnerSyncService.java`, `AgnnuCoupleWidgetProvider.java`, `AgnnuSyncWorker.java`) exclusively targets `appSettings/coupleSignals` and never reads `appSettings/coupleLive`. `subscribeCoupleState` on the web subscribes to both `coupleLive` and `coupleSignals` and resolves fields by latest timestamp (`pickNewerPartnerMap`), while `PartnerSyncService` writes timestamps in epoch ms compatible with web `Date.now()`.
2. **No Destructive Removals:** `coupleLive` reads, fallback `dailyAnswers`, `mirrorSignalToLegacy` on user-initiated actions (moods, pings, alarms, whisper chat, study progress), and `firestore.rules` allowlists (`['coupleLive', 'coupleSignals', 'lock', 'appRelease']`) remain intact.
3. **Upgrade Note:** Only deprecated pre-`coupleSignals` builds (if any remained un-updated) would stop receiving live GPS/typing/battery/presence updates until upgraded to `v2.6.5` (which Play Store / in-app updater + `AgnnuSyncWorker` prompts automatically).
