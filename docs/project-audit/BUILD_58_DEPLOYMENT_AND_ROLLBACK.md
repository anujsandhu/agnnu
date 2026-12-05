# Internal test and rollback · Build 62

Use the signed Agnnu v2.6.13 bundle with version code 62 for the internal track. Keep existing installations, pairing and pending records. No database reset or new Firebase deployment is required for these client changes.

1. Update one phone in place. Exchange chat messages and connection notes with the older partner build. Inspect both timelines.
2. Update the second phone. Queue a chat and photo offline, terminate and reopen the app, then reconnect. Verify the partner receives each once and can reopen the photo.
3. Exercise screen lock, background resume and Wi-Fi/cellular handover. Confirm Device settings reports the queue draining. Record build, times and sanitized error codes for failures.
4. Hold wider rollout pending the physical tests, real cloud media validation and prolonged-session checks.

If delivery regresses, pause the rollout. Keep the current installation and local data. An older APK may be rejected as a downgrade and does not understand the new CONNECTION_NOTE queue type. Ship a forward recovery build with an unused higher version code, the compatible queue reader and a targeted revert. Drain or migrate new-format operations before removing support for them. No upload, push or production data change was performed.
