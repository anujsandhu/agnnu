# Database & Persistence Audit (Live Snapshot)

> **Generated:** 2026-12-02T07:36:30.743Z

- **Provider:** Google Cloud Firestore (NoSQL) + Client IndexedDB (living_portrait_cache_v1) + localStorage

## Collections & Singleton Documents

| Path | Kind | Index | Query Bound |
| :--- | :--- | :--- | :--- |
| `portraits` | Collection | createdAt | Unbounded |
| `dailyCheckins` | Collection | dateKey | limit(30) |
| `bucketList` | Collection | createdAt | Unbounded |
| `loveNotes` | Collection | createdAt | Unbounded |
| `specialDates` | Collection | createdAt | Unbounded |
| `appSettings/coupleSignals` | Singleton Doc | N/A | <1 KB hot state |
| `appSettings/coupleLive` | Singleton Doc | N/A | Unbounded dailyAnswers map |
| `appSettings/lock` | Singleton Doc | N/A | 1 PIN hash |
| `appSettings/appRelease` | Singleton Doc | N/A | Optional release metadata |

## Firestore Rules (`firestore.rules`)

- `/portraits/{docId}`: `allow read, write: if true`
- `/dailyCheckins/{docId}`: `allow read, write: if true`
- `/bucketList/{docId}`: `allow read, write: if true`
- `/loveNotes/{docId}`: `allow read, write: if true`
- `/specialDates/{docId}`: `allow read, write: if true`
- `/appSettings/{docId}`: `allow read, write: if true`

## Consistency & Scaling Risks

- coupleLive.dailyAnswers grows monotonically inside one 1 MiB document
- bucketList/loveNotes fall back to defaults when collection becomes empty
- Dual-write mirrorSignalToLegacy doubles write volume
