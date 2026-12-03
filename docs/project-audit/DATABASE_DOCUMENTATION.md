# Database & Persistence Audit (Live Snapshot)

> **Generated:** 2026-12-03T13:59:55.685Z

- **Provider:** Google Cloud Firestore (NoSQL) + Client IndexedDB (living_portrait_cache_v1) + localStorage

## Collections & Singleton Documents

| Path | Kind | Index | Query Bound |
| :--- | :--- | :--- | :--- |
| `portraits` | Collection | createdAt | Unbounded |
| `dailyCheckins` | Collection | dateKey | limit(60) |
| `bucketList` | Collection | createdAt | Unbounded |
| `loveNotes` | Collection | createdAt | Unbounded |
| `specialDates` | Collection | createdAt | Unbounded |
| `appSettings/coupleSignals` | Singleton Doc | N/A | <1 KB hot state |
| `appSettings/coupleLive` | Singleton Doc | N/A | Unbounded dailyAnswers map |
| `appSettings/lock` | Singleton Doc | N/A | 1 PIN hash |
| `appSettings/appRelease` | Singleton Doc | N/A | Optional release metadata |

## Firestore Rules (`firestore.rules`)

- `/coupleMembers/{docId}`: `allow read: if isSignedIn() && (request.auth.uid == uid || isCoupleMember())`
- `/coupleSlots/{docId}`: `allow read, write: if false`
- `/conversations/{docId}`: `allow read: if isCoupleMember()`
- `/messages/{docId}`: `allow read: if isCoupleMember()`
- `/deliveryReceipts/{docId}`: `allow read: if isCoupleMember()`
- `/attachments/{docId}`: `allow read: if isCoupleMember()`
- `/portraits/{docId}`: `allow read: if isCoupleMember()`
- `/dailyCheckins/{docId}`: `allow read: if isCoupleMember()`
- `/dailyAnswers/{docId}`: `allow read: if isCoupleMember()`
- `/bucketList/{docId}`: `allow read: if isCoupleMember()`
- `/loveNotes/{docId}`: `allow read: if isCoupleMember()`
- `/specialDates/{docId}`: `allow read: if isCoupleMember()`
- `/appSettings/{docId}`: `allow read: if isCoupleMember() && docId in ['coupleLive', 'coupleSignals', 'lock', 'appRelease']`

## Consistency & Scaling Risks

- Dual-write mirrorSignalToLegacy doubles write volume
