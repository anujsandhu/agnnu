# Agnnu V5 — Per-Feature Conflict Resolution & Tombstones

> **Module:** `src/services/offline/ConflictResolver.js`  
> **Principle:** Reject universal Last-Write-Wins (LWW); apply domain-appropriate deterministic policies per entity type with conflict auditing and deletion tombstones.

---

## 1. Per-Entity Policy Matrix

| Feature | Policy (`ConflictResolver`) | Deletions & Audit |
| :--- | :--- | :--- |
| **Messages (`resolveMessage`)** | Immutable `messageId`; never overwrites a different message. Preserves higher `editedAt` text and strictly monotonic `deliveryStatus` rank (`LOCAL_PENDING` < `SENDING`/`FAILED` < `SERVER_ACCEPTED` < `DELIVERED` < `READ`). | `deletedAt = Math.max(...)` tombstone stops deleted messages from reappearing. |
| **Love Notes (`resolveLoveNote`)** | Monotonic optimistic `version` counter (`LoveNotesRepo.update` increments `version` and advances `updatedAt` monotonically). Same-version concurrent offline edits keep primary winner (`remoteTs >= localTs`), preserve losing edit inside `conflictBranch`, bump `version`, set `conflictDetected: true`, and record an audit entry. | Tombstone (`deletedAt`) wins if either side deleted the note. |
| **Bucket List (`resolveBucketItem`)** | Field-level timestamp merging independently across `title` (`titleUpdatedAt`), `done` (`doneUpdatedAt`), and `category` (`categoryUpdatedAt`). Partner A editing title while Partner B toggles `done` merges both cleanly instead of dropping one field. | `deletedAt` tombstone prevents deleted defaults/items resurrecting from stale clients; records `FIELD_LEVEL_MERGE` audit entry on overlapping multi-field divergence. |
| **Moods (`resolveMood`)** | Coalesced `OPS.MOOD_UPDATE` locally + highest `updatedAt` valid server-accepted update wins. | No deletion needed (singleton per `partnerId`). |
| **Daily Check-ins (`resolveCheckin`)** | Unique composite identity `${dateKey}_${slot}_${who}` preserving `authorIstDay` and local `clientCreatedAt` timestamps; prevents duplicate submission overwrites when offline. | Prefers committed `imageUrl`; flags `conflict: true` if two distinct uploaded image URLs collide on the same slot. |
| **Attachments** | Stable `attachmentId` + `sha256` content digest deduplication (`AttachmentQueue`). | Explicit tombstone / server destruction (`OPS.ATTACHMENT_DELETE` → `destroyCloudinaryMedia`). |

---

## 2. Conflict Audit Log

Conflicts (`CONCURRENT_SAME_VERSION_EDIT`, `FIELD_LEVEL_MERGE`) are recorded via `recordConflictAudit()` in `LocalDatabase.syncMetadata` under key `conflict_audit_log` (capped at `MAX_AUDIT_ENTRIES = 100`), queryable via `getConflictAuditLog()`.
