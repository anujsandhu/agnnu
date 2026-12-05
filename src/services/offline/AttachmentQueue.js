import { destroyCloudinaryMedia, isCloudinaryConfigured, uploadToCloudinary, validateMediaPayload } from '../cloudinary.js';
import { LocalDatabase } from './LocalDatabase.js';
import { createEntityId } from './OperationRegistry.js';

export const ATTACHMENT_STATUS = Object.freeze({
  LOCAL_SAVED: 'LOCAL_SAVED',
  UPLOADING: 'UPLOADING',
  UPLOADED: 'UPLOADED',
  METADATA_SYNCED: 'METADATA_SYNCED',
  FAILED: 'FAILED'
});

async function computeSha256(textOrBytes) {
  try {
    if (!globalThis.crypto?.subtle) return null;
    const bytes =
      typeof textOrBytes === 'string' ? new TextEncoder().encode(textOrBytes) : textOrBytes;
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return null;
  }
}

async function createThumbnailDataUrl(sourceDataUrl, maxDim = 160) {
  if (typeof document === 'undefined' || !sourceDataUrl?.startsWith?.('data:')) {
    return sourceDataUrl || '';
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.65));
      } catch {
        resolve(sourceDataUrl);
      }
    };
    img.onerror = () => resolve(sourceDataUrl);
    img.src = sourceDataUrl;
  });
}

/**
 * Phase 7 Offline Media Engine:
 * 1. Persist compressed media & thumbnail locally before any upload attempt.
 * 2. Display immediately via localUrl / localDataUrl.
 * 3. Deduplicate uploads by SHA-256 digest.
 * 4. Retain local copy until both Cloudinary upload & Firestore metadata commit succeed.
 */
class AttachmentQueueService {
  constructor() {
    this.uploadHandler = uploadToCloudinary;
    this.destroyHandler = destroyCloudinaryMedia;
  }

  setHandlers({ upload, destroy } = {}) {
    if (upload) this.uploadHandler = upload;
    if (destroy) this.destroyHandler = destroy;
  }

  async saveLocalAttachment({
    localDataUrl,
    entityType,
    entityId,
    messageId = null,
    ownerId = 'anuj',
    attachmentId = createEntityId('att')
  }) {
    const { mimeType, bytes } = validateMediaPayload(localDataUrl);
    const sha256 = await computeSha256(localDataUrl);
    const thumbnailUrl = await createThumbnailDataUrl(localDataUrl);

    if (sha256) {
      const duplicates = await LocalDatabase.query('attachments', { where: { sha256 } });
      const alreadyUploaded = duplicates.find((d) => d.remoteUrl);
      if (alreadyUploaded) {
        const cloned = {
          attachmentId,
          entityType,
          entityId,
          messageId,
          ownerId,
          mimeType,
          bytes,
          sha256,
          localDataUrl,
          thumbnailUrl: alreadyUploaded.thumbnailUrl || thumbnailUrl,
          remoteUrl: alreadyUploaded.remoteUrl,
          cloudinaryPublicId: alreadyUploaded.cloudinaryPublicId || null,
          uploadStatus: ATTACHMENT_STATUS.UPLOADED,
          progress: 1,
          localRetained: true,
          createdAt: Date.now(),
          updatedAt: Date.now()
        };
        await LocalDatabase.put('attachments', cloned);
        return cloned;
      }
    }

    const record = {
      attachmentId,
      entityType,
      entityId,
      messageId,
      ownerId,
      mimeType,
      bytes,
      sha256,
      localDataUrl,
      thumbnailUrl,
      remoteUrl: null,
      cloudinaryPublicId: null,
      uploadStatus: ATTACHMENT_STATUS.LOCAL_SAVED,
      progress: 0,
      localRetained: true,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    await LocalDatabase.put('attachments', record);
    return record;
  }

  async uploadAttachment(attachmentId, onProgress = null) {
    const record = await LocalDatabase.get('attachments', attachmentId);
    if (!record) return null;
    if (record.remoteUrl && [ATTACHMENT_STATUS.UPLOADED, ATTACHMENT_STATUS.METADATA_SYNCED].includes(record.uploadStatus)) {
      return record;
    }

    if (record.sha256 && !record.remoteUrl) {
      const sameHash = await LocalDatabase.query('attachments', { where: { sha256: record.sha256 } });
      const reused = sameHash.find((item) => item.remoteUrl);
      if (reused) {
        const updated = {
          ...record,
          remoteUrl: reused.remoteUrl,
          cloudinaryPublicId: reused.cloudinaryPublicId || null,
          uploadStatus: ATTACHMENT_STATUS.UPLOADED,
          progress: 1,
          updatedAt: Date.now()
        };
        await LocalDatabase.put('attachments', updated);
        return updated;
      }
    }

    await LocalDatabase.put('attachments', {
      ...record,
      uploadStatus: ATTACHMENT_STATUS.UPLOADING,
      progress: 0.15,
      updatedAt: Date.now()
    });

    if (!isCloudinaryConfigured() && this.uploadHandler === uploadToCloudinary) {
      // Pure local/Firestore inline compressed image fallback when Cloudinary isn't configured
      const updated = {
        ...record,
        remoteUrl: record.localDataUrl,
        uploadStatus: ATTACHMENT_STATUS.UPLOADED,
        progress: 1,
        updatedAt: Date.now()
      };
      await LocalDatabase.put('attachments', updated);
      return updated;
    }

    const res = await this.uploadHandler(record.localDataUrl, {
      publicId: record.attachmentId,
      onProgress: async (p) => {
        onProgress?.(p);
        const cur = await LocalDatabase.get('attachments', attachmentId);
        if (cur) {
          await LocalDatabase.put('attachments', {
            ...cur,
            uploadStatus: ATTACHMENT_STATUS.UPLOADING,
            progress: p,
            updatedAt: Date.now()
          });
        }
      }
    });

    const completed = {
      ...record,
      remoteUrl: res.secureUrl,
      cloudinaryPublicId: res.publicId || null,
      uploadStatus: ATTACHMENT_STATUS.UPLOADED,
      progress: 1,
      updatedAt: Date.now()
    };
    await LocalDatabase.put('attachments', completed);
    return completed;
  }

  async markMetadataSynced(attachmentId, { purgeLocalRaw = false } = {}) {
    const cur = await LocalDatabase.get('attachments', attachmentId);
    if (!cur) return null;
    const next = {
      ...cur,
      uploadStatus: ATTACHMENT_STATUS.METADATA_SYNCED,
      progress: 1,
      // Never delete local original until remote URL & Firestore metadata commit are both verified
      localDataUrl: purgeLocalRaw && cur.remoteUrl ? null : cur.localDataUrl,
      localRetained: !(purgeLocalRaw && cur.remoteUrl),
      updatedAt: Date.now()
    };
    await LocalDatabase.put('attachments', next);
    return next;
  }

  async deleteAttachment(attachmentId) {
    const cur = await LocalDatabase.get('attachments', attachmentId);
    if (cur?.cloudinaryPublicId) {
      await this.destroyHandler(cur.cloudinaryPublicId).catch(() => {});
    }
    await LocalDatabase.delete('attachments', attachmentId);
  }
}

export const AttachmentQueue = new AttachmentQueueService();
