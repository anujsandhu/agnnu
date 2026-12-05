# Performance measurements · Build 61 to 62

Two separate Node processes ran the application messaging services with separate authenticated emulator identities and separate memory databases on the same Mac. Each run alternated sequential sends. All times below are milliseconds, shown as P50 / P95 / P99.

| Metric | Build 61, 100 sends | Build 62, 100 sends | Build 62, 3,000 sends |
|---|---:|---:|---:|
| Send through local persistence and enqueue | 0.07 / 0.23 / 0.28 | 0.05 / 0.13 / 0.25 | 0.05 / 0.11 / 0.20 |
| Send through queue drain and sender acknowledgement check | 24.92 / 46.53 / 77.20 | 23.50 / 36.37 / 61.22 | 39.84 / 60.51 / 105.67 |
| Send through verification in partner’s local database | 27.80 / 46.85 / 77.51 | 27.76 / 40.65 / 64.95 | 44.07 / 65.58 / 111.00 |

The 100-send partner P95 decreased 6.20 ms. This is one sequential comparison on loopback, with different emulator histories and warm-up conditions. It cannot isolate the contribution of any individual change. The partner check starts after the sender acknowledges, so the observed time includes the verification delay. Rendering, radio latency, Android SQLite and public Firebase timings are unmeasured. No comparable Build 57 timing trace was available.

Sync-status refresh now requests uploading attachments by indexed status on Dexie, reducing delivery of unrelated photo payloads. The native key/value bridge still scans the table for matching JSON fields. Quick notes carry a transaction read and a compatibility write. Upload retries can avoid resending bytes. No production billing, bandwidth or per-user cost data was collected.
