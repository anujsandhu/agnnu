# Database & Persistence Audit (Live Snapshot)

> **Generated:** 2026-12-02T16:10:04.910Z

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

- `/coupleMembers/{docId}`: `allow read: if isSignedIn() && (request.auth.uid == uid || isCoupleMember())`
- `/conversations/{docId}`: `allow read: if isCoupleMember()`
- `/messages/{docId}`: `allow read: if isCoupleMember()`
- `/deliveryReceipts/{docId}`: `allow read: if isCoupleMember()`
- `/attachments/{docId}`: `allow read: if isCoupleMember()`
- `/portraits/{docId}`: `allow read: if isCoupleMember()`
- `/dailyCheckins/{docId}`: `allow read: if isCoupleMember()`
- `/bucketList/{docId}`: `allow read: if isCoupleMember()`
- `/loveNotes/{docId}`: `allow read: if isCoupleMember()`
- `/specialDates/{docId}`: `allow read: if isCoupleMember()`
- `/appSettings/{docId}`: `allow read: if isCoupleMember()`

## Consistency & Scaling Risks

- coupleLive.dailyAnswers grows monotonically inside one 1 MiB document
- Dual-write mirrorSignalToLegacy doubles write volume
