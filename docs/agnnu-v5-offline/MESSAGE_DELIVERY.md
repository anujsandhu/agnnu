# Agnnu V5 — WhatsApp-Style Messaging & Delivery Receipts

---

## 1. Message Record Schema (`MessagingEngine.js`)

Messages stored in `LocalDatabase.messages` and Firestore `conversations/{conversationId}/messages/{messageId}` follow a structured WhatsApp-inspired model:

| Field | Purpose |
| :--- | :--- |
| `messageId` | Immutable deterministic/UUID identifier (`msg-...`) preventing duplicate sends or silent overwrites |
| `conversationId` | Target conversation partition (default `'main'`) |
| `senderId` / `senderUid` | Couple role (`anuj` / `anvesha`) and authenticated Firebase Auth UID |
| `messageType` | `'text'` or `'image'` (when `attachmentIds` non-empty) |
| `text` | Message body (cleared to `''` upon tombstone deletion) |
| `attachmentIds` | Array of linked `LocalDatabase.attachments` IDs |
| `clientCreatedAt` | Local device creation epoch ms for immediate offline ordering |
| `serverCreatedAt` | Authoritative Firestore `serverTimestamp()` set on server acceptance |
| `editedAt` | Timestamp of latest message edit |
| `deletedAt` | Soft-delete tombstone timestamp preventing stale resurrection |
| `deliveryStatus` | Current monotonic delivery state |
| `replyToMessageId` | Optional quoted parent `messageId` |

---

## 2. Monotonic Delivery State Machine (`DELIVERY_STATUS`)

```text
LOCAL_PENDING ──▶ SENDING ──▶ SERVER_ACCEPTED ──▶ DELIVERED ──▶ READ
                     │
                     └──▶ FAILED (permanent rejection / max attempts)
```

- **Strict invariant:** `SERVER_ACCEPTED` indicates Firestore committed the message document inside `runTransaction(db, ...)` (skipping write if `snap.exists()` for idempotency). It is **never** treated as partner delivery (`DELIVERED`) or partner read (`READ`).
- Status progression enforces monotonic rank (`LOCAL_PENDING: 0`, `SENDING: 1`, `FAILED: 1`, `SERVER_ACCEPTED: 2`, `DELIVERED: 3`, `READ: 4`) in both `ConflictResolver.resolveMessage()` and `MessagingEngine.acknowledgeReceipt()`.

---

## 3. Separate Delivery & Read Receipts

- Partner clients acknowledge receipt via `MessagingEngine.acknowledgeReceipt({ conversationId, messageId, recipientId, status })`.
- Each receipt creates a distinct document in `deliveryReceipts` (`receiptId = "${messageId}_${recipientId}"`) queued via `OPS.MESSAGE_RECEIPT` and written authenticated to Firestore `deliveryReceipts/{receiptId}`.
- Unread counters (`getUnreadCount(conversationId, viewerId)`) count non-deleted incoming messages whose status has not reached `DELIVERED`/`READ` (`m.senderId !== viewerId && !m.deletedAt && m.deliveryStatus !== DELIVERY_STATUS.READ`).

---

## 4. Editing, Tombstones & Pagination

- **Edits (`editMessage`):** Only the original `senderId` can update text; sets `editedAt` locally first and enqueues `OPS.MESSAGE_EDIT`.
- **Deletions (`deleteMessage`):** Only `senderId` can delete; creates a local tombstone (`deletedAt`, `text: ''`) and enqueues `OPS.MESSAGE_DELETE`, preventing stale snapshots from restoring deleted whispers.
- **History Pagination (`listMessages`):** Supports `pageSize` and `beforeTs` cursor filtering over local indexed records ordered chronologically by `serverCreatedAt || clientCreatedAt`.
