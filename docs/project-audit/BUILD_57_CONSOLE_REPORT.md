# Agnnu engineering report · Build 57
**5 December 2026 · v2.6.13 · Android release candidate**

**Decision: ready for a controlled two-phone test. Broad production readiness remains unverified.** The most important result is a reproducible change in sync behavior. On Build 56, one rejected live query could disconnect unrelated features for a valid member. With the Build 57 fix, the same query remained denied while the partner account continued receiving updates. The evidence does not establish which query or credential originally failed on the user's phone.

## Evidence and environment

The supplied 1,025-line text is an engineering audit brief. It specifies tests and acceptance criteria but contains no Android logcat capture. This report uses the Build 56 device screenshots, the failing baseline assertion, the Build 57 unit and Gradle console logs, the repository's integration assertions and a fresh Firebase emulator run. The active checkout is Agnnu, branch main, based on 85acaca with local changes. The signed candidate includes working-tree changes. The older repository path in the brief was not the checkout tested.

## Application inventory

The React app presents Us, Daily, Study and Album. Zustand holds shared UI state. The offline services route changes through local storage, a sync queue and Firestore. Android combines a Capacitor WebView with native SQLite, notifications and background work. The web distribution includes a PWA manifest and service worker. The API includes pairing, AI requests and signed media operations. The Firebase integration run covered cloud records; it did not exercise each deployed API or the PWA install and update lifecycle.

## Sync incident and root cause

| Stage | Evidence | Interpretation |
|---|---|---|
| Build 56 on phone | At 9:47 the hero showed “Cloud sync disconnected”. At 9:48 it showed “Sync issue”. Device settings showed “Cloud access changed. Checking this device’s pairing.” | A listener received permission-denied or unauthenticated. The UI combined these cases and did not identify the failing feature. |
| Before fix, local reproduction | A valid emulator member subscribed to a deliberately restricted document. The assertion expected ready and received blocked. | The shared listener handler promoted one failure to app-wide blocked status. This could stop healthy subscriptions. |
| Build 57, same condition | The restricted listener returned permission-denied and retried. The account remained ready and partner-visible writes succeeded. | The handler now rechecks membership and retries the failed listener independently, with increasing delay capped at two minutes. |
| Membership actually removed | After the test member record was removed, forced verification returned blocked. | Access revocation still works under the repository rules. No rule relaxation or partner PIN reset was required for the repair. |

Implementation and reproduction are in src/services/firestore.js and scripts/agnnu-cloud-emulator.mjs. Severity was **P1** because one feature could interrupt unrelated couple updates. Data loss was not established.

## Pipeline and feature results

| Path | What was exercised | Result and limit |
|---|---|---|
| Authentication and membership | Two anonymous emulator identities, missing membership, seeded membership, restricted listener and later revocation | Passed. Pairing records were seeded. Hosted PIN creation, redemption and recovery were not exercised. |
| Daily Moments and quick messages | Partner answers, retained question, two-way quick notes and partner snapshots | Passed with two emulator accounts. |
| Offline chat and Daily | Queued a text, a daily photo record and an answer while offline. Drain deferred. After reconnect, all three synced, the queue emptied and the partner could read them. | Passed. The photo used a supplied remote URL. Camera capture and actual image upload remain unverified. |
| Album, plans, letters and dates | Wrote an album record, bucket-list item, love note and special date. Read each through the partner account. | Passed for record persistence and partner reads. Editing, full-resolution display and deletion were outside this run. |
| Study and Soundtrack | Saved subjects and a YouTube Music song, then checked the partner-visible signal document. | Passed for shared data. Timer lifecycle, playback and Android share sheet remain unverified on hardware. |
| Connection and notifications | Wrote and read mood, location, presence, battery status, weather-care signal and direct alarm. Cleared the alarm. | Passed for cloud records. GPS accuracy, background scheduling, operating-system delivery and chime playback require a phone. |
| Other offline scenarios in the brief | Process kill and restart, interrupted media transfer, concurrent edits to the same record, packet loss and sustained slow network | No end-to-end result recorded for these scenarios. |

## Quality, build and performance

| Measurement | Recorded result | Meaning |
|---|---|---|
| Node test suite | 68 passed, 0 failed, 0 skipped | Automated assertions across the configured suites. Code coverage percentage was not measured. |
| Repository lint | ESLint over src, api and scripts produced no findings | An npm environment warning accompanied the run. |
| Web release build | Vite completed in 18.67 s. Entry JS 346.95 kB (121.55 kB gzip). Entry CSS 82.14 kB (15.81 kB gzip). | These are individual emitted assets and build time. Additional chunks contribute to transfer and runtime cost. |
| Android release build | Gradle succeeded in 36 s. Of 215 actionable tasks, 15 ran and 200 were up to date. | Incremental build. Signed AAB is 4,965,654 bytes. Signature and manifest v2.6.13 (57) verified during packaging. |
| On-device startup | Build 56 settings displayed 129 ms and “Worker active” once. | One app-reported sample with unknown start conditions. No comparable Build 57 sample, P50/P95 or performance improvement can be claimed. |
| Hardware access | ADB listed no attached devices | No physical Build 57 logcat, memory, battery, navigation frame timing or two-phone latency measurement. |

## Console warnings and unresolved questions

- **Firestore:** The fresh integration run exited successfully but printed two Write-stream RPC errors with code 2 (UNKNOWN). At the same time the emulator server logged a closed stream while notifying listeners. All asserted remote records and queue outcomes passed. The operation behind each warning was not identified. Repeat the denial and revocation scenarios on a fresh emulator and correlate timestamps before treating the warning as resolved.
- **Node:** The emulator harness and unit tests reported an invalid local-storage file option. Browser and Android storage persistence across process death need their own validation.
- **Gradle:** Android analytics settings were unwritable, and Gradle reported deprecated features incompatible with Gradle 10. The release build succeeded. Review deprecations before upgrading the toolchain.
- **npm:** The http-proxy environment configuration generated a future compatibility warning. The live dependency audit reported **five high-severity findings** along one dependency chain, from websocket-driver through faye-websocket and the Firebase database packages. It listed two upstream advisories, GHSA-mxfr-rg9v-vp3c and GHSA-pgmr-8h6h-x8vv, and reported no fix available. The offline audit had printed zero; the live result governs this report. Review whether the affected server functionality is reachable in deployed code before broad rollout. The audit does not show exploitation or explain the device sync error.
- **Security scope:** The emulator exercised the repository rules, including genuine denial and revocation. Hosted API authorization, deployed Firestore rules, production media access and runtime exposure to the dependency findings need independent verification.

## Release decision and next evidence

1. Update two already-paired phones to Build 57 through an internal track. Leave app data intact. Record the installed build and the time of each action on both phones.
2. Send a fresh message each way. On one phone, queue a Daily answer offline, restore connectivity and verify the exact text on the partner phone. Record delivery time, queue state and any Firebase error code.
3. Upload an actual camera photo, reopen the app after termination, then send a notification with the receiving app backgrounded. Confirm the partner sees the image and hears the configured chime.
4. If access fails, capture a short redacted device log around the first failure. The feature, Firebase error code and membership-check result are needed to decide whether production rules, sign-in or feature-specific access requires repair. Exclude PINs, tokens, coordinates and message contents.

The console record supports the listener fix and the tested cloud paths. It does not establish production delivery, sustained smoothness, cross-device compatibility or a complete security review.
