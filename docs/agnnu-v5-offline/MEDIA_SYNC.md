# Agnnu V5 — Offline Media & Cloudinary Sync Engine

---

## 1. End-to-End Offline Media Sequence (`AttachmentQueue.js`, `cloudinary.js`)

Whether uploading a gallery memory (`MemoriesRepo.create`) or a daily check-in photo (`CheckinsRepo.submit`), media follows a two-stage dependency pipeline:

1. **Validate locally (`validateMediaPayload`):** Verifies MIME type (`image/jpeg`, `image/png`, `image/webp`, `image/gif`, `data:` URI) and payload byte limits before storage.
2. **Generate digest & thumbnail:** Computes SHA-256 (`computeSha256`) and creates a lightweight thumbnail (`createThumbnailDataUrl`, max dimension 160px).
3. **Save locally first (`ATTACHMENT_STATUS.LOCAL_SAVED`):** Inserts the full local record into `LocalDatabase.attachments` with `localRetained: true`. If an identical `sha256` already has a verified `remoteUrl`, reuses it immediately to prevent duplicate uploads.
4. **Render UI immediately:** `MemoriesRepo` / `CheckinsRepo` create the domain record (`memories` / `checkins`) using `localDataUrl` so the UI displays the photo instantly offline.
5. **Queue Stage 1 (`OPS.ATTACHMENT_UPLOAD`):** Enqueues upload of `attachmentId` (`priority: HIGH`). When online, transitions to `UPLOADING` with progress updates → invokes authenticated Cloudinary upload → stores `remoteUrl` and `cloudinaryPublicId` (`UPLOADED`).
6. **Commit attachment metadata:** Writes Firestore `attachments/{attachmentId}` metadata and calls `AttachmentQueue.markMetadataSynced(attachmentId)` (`METADATA_SYNCED`).
7. **Queue Stage 2 (`OPS.MEMORY_CREATE` / `OPS.CHECKIN_SUBMIT`):** Linked via `dependsOn: uploadOp.opId`, so metadata sync only runs after Stage 1 acknowledges, resolving the final `remoteUrl` without re-uploading if metadata fails transiently and retries.

> **Retention Guarantee:** `localDataUrl` is never purged until both the Cloudinary upload (`remoteUrl`) **and** Firestore metadata commit (`markMetadataSynced`) succeed (`purgeLocalRaw` defaults to `false`).

---

## 2. Attachment Lifecycle States (`ATTACHMENT_STATUS`)

- `LOCAL_SAVED`
- `UPLOADING`
- `UPLOADED`
- `METADATA_SYNCED`
- `FAILED`

---

## 3. Authenticated Server-Signed Uploads & Clean Deletion

- **Signed Uploads (`/api/media/sign`):** Requires a valid Firebase ID token (`Authorization: Bearer <idToken>`) and generates time-bounded HMAC-SHA1 Cloudinary upload signatures on the server using environment credentials (`CLOUDINARY_API_SECRET`), eliminating unauthenticated unsigned preset abuse (`SEC-HIGH-02`).
- **Signed Deletions (`/api/media/destroy` + `destroyCloudinaryMedia`):** Deleting a portrait or memory removes both the Firestore metadata record (via `OPS.MEMORY_DELETE`) and triggers server-authenticated Cloudinary asset destruction (`AttachmentQueue.deleteAttachment`), eliminating CDN orphaned images.
- **Pure Local Fallback:** When Cloudinary environment configuration is intentionally absent in local/offline-only mode, `AttachmentQueue` falls back cleanly without failing the local UX.
