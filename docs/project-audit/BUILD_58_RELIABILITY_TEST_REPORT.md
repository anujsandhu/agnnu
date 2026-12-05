# Reliability results · Build 62

**Controlled chat run:** 3,000 verified sends out of 3,000 intended, alternating 1,500 each way in 140.12 seconds. Each required a distinct message ID, sender-side synced status, expected partner-side persisted text and ownership, and empty final queues. This denominator excludes offline and deliberately rejected operations. The one-sided 95% exact binomial lower bound is 99.9002% if trials are independent. Sequential operations shared two sessions and one local emulator, so these results cannot establish a production success rate or device SLA.

| Scenario | Evidence |
|---|---|
| Unit/regression | 69 passed. Lint passed. |
| Offline then reconnect | Emulator verified a message, daily photo record and daily answer after reconnect. Photo fixture supplied a remote URL. |
| Retry and replay | Deliberately rejected attachment metadata stayed queued with its prior upload URL; corrected metadata reached the partner. Repeated date creation retained the original ID. Replay of an older quick note preserved the newer note. |
| Access changes | A denied listener retried while other streams delivered. Revocation blocked access. |
| Shared features | Emulator asserted partner visibility for quick messages, daily answers, album records, study subjects, soundtrack, plans, letters, dates, moods, location, presence, battery and direct signal. |
| Restart | Existing unit test recovered pending operations using a retained adapter. The Firefox test harness was attempted twice; the headless process exited before delivering its result. Durable IndexedDB process-restart and browser transaction rollback remain unverified. |
| Android and external services | No attached Android phone or configured system image. Actual SQLite process death, WorkManager scheduling, Wi-Fi/cellular handover, camera upload, production sign-in and notification delivery remain unverified. |
| Extended stress | The measured 140-second session does not cover an overnight soak, simultaneous real-device edits or resource usage under background restrictions. |

Two transient emulator write-stream UNKNOWN errors appeared during an intermediate run that passed. The intentionally denied media-metadata write produced PERMISSION_DENIED as expected in the final feature test. Neither result identifies the earlier production request on the user's phone.

To repeat with an isolated demo project and the repository rules, start Auth and Firestore emulators and set AGNNU_TEST_AUTH_PORT and AGNNU_TEST_FIRESTORE_PORT. Run node scripts/agnnu-cloud-emulator.mjs, followed by AGNNU_BENCH_COUNT=3000 node scripts/agnnu-sync-roundtrip.mjs. Fixtures only target loopback. The Firefox test uses an expendable browser profile.
