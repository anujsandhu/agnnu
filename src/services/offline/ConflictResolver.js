import { LocalDatabase } from './LocalDatabase.js';

const CONFLICT_LOG_KEY = 'conflict_audit_log';
const MAX_AUDIT_ENTRIES = 100;

async function recordConflictAudit(entry) {
  const existing = (await LocalDatabase.get('syncMetadata', CONFLICT_LOG_KEY)) || {
    key: CONFLICT_LOG_KEY,
    entries: []
  };
  const nextEntries = [
    { ...entry, recordedAt: Date.now() },
    ...(Array.isArray(existing.entries) ? existing.entries : [])
  ].slice(0, MAX_AUDIT_ENTRIES);

  await LocalDatabase.put('syncMetadata', {
    key: CONFLICT_LOG_KEY,
    entries: nextEntries,
    updatedAt: Date.now()
  });
}

export async function getConflictAuditLog() {
  const doc = await LocalDatabase.get('syncMetadata', CONFLICT_LOG_KEY);
  return Array.isArray(doc?.entries) ? doc.entries : [];
}

/**
 * Per-feature deterministic conflict resolution policies (never blind universal LWW).
 */
export const ConflictResolver = {
  /**
   * Messages: immutable messageId; never overwrite another message; preserve edits/tombstones cleanly.
   */
  resolveMessage(localMsg, remoteMsg) {
    if (!localMsg) return { resolved: remoteMsg, conflict: false };
    if (!remoteMsg) return { resolved: localMsg, conflict: false };
    if (localMsg.messageId !== remoteMsg.messageId) {
      throw new Error('Cannot merge distinct immutable message IDs');
    }

    const deletedAt =
      localMsg.deletedAt || remoteMsg.deletedAt
        ? Math.max(localMsg.deletedAt || 0, remoteMsg.deletedAt || 0)
        : null;

    const localEditedAt = localMsg.editedAt || 0;
    const remoteEditedAt = remoteMsg.editedAt || 0;
    const winner = remoteEditedAt >= localEditedAt ? remoteMsg : localMsg;

    const statusRank = {
      LOCAL_PENDING: 0,
      SENDING: 1,
      FAILED: 1,
      SERVER_ACCEPTED: 2,
      DELIVERED: 3,
      READ: 4
    };
    const bestStatus =
      (statusRank[remoteMsg.deliveryStatus] || 0) >= (statusRank[localMsg.deliveryStatus] || 0)
        ? remoteMsg.deliveryStatus
        : localMsg.deliveryStatus;

    return {
      conflict: Boolean(localEditedAt && remoteEditedAt && localMsg.text !== remoteMsg.text),
      resolved: {
        ...localMsg,
        ...winner,
        deletedAt,
        deliveryStatus: bestStatus,
        serverCreatedAt: remoteMsg.serverCreatedAt || localMsg.serverCreatedAt || null
      }
    };
  },

  /**
   * Love notes: optimistic version counter + conflict audit branch if edited concurrently offline.
   */
  async resolveLoveNote(localNote, remoteNote) {
    if (!localNote) return { resolved: remoteNote, conflict: false };
    if (!remoteNote) return { resolved: localNote, conflict: false };

    const deletedAt = localNote.deletedAt || remoteNote.deletedAt || null;
    if (deletedAt) {
      return {
        resolved: { ...remoteNote, ...localNote, deletedAt },
        conflict: false
      };
    }

    const localVer = Number(localNote.version || 1);
    const remoteVer = Number(remoteNote.version || 1);
    const bodyDiffers = localNote.body !== remoteNote.body || localNote.title !== remoteNote.title;

    if (localVer === remoteVer && bodyDiffers) {
      // Genuine concurrent offline edit: keep higher timestamp winner + preserve conflict branch + audit
      const localTs = localNote.updatedAt || localNote.createdAt || 0;
      const remoteTs = remoteNote.updatedAt || remoteNote.createdAt || 0;
      const primary = remoteTs >= localTs ? remoteNote : localNote;
      const rival = primary === remoteNote ? localNote : remoteNote;

      await recordConflictAudit({
        entityType: 'loveNote',
        entityId: localNote.id,
        reason: 'CONCURRENT_SAME_VERSION_EDIT',
        winnerAuthor: primary.author,
        rivalBodyPreview: String(rival.body || '').slice(0, 140)
      });

      return {
        conflict: true,
        resolved: {
          ...primary,
          version: Math.max(localVer, remoteVer) + 1,
          conflictDetected: true,
          conflictBranch: {
            body: rival.body,
            title: rival.title || '',
            author: rival.author,
            updatedAt: rival.updatedAt || rival.createdAt || Date.now()
          }
        }
      };
    }

    const winner = remoteVer > localVer ? remoteNote : localNote;
    return { resolved: winner, conflict: false };
  },

  /**
   * Bucket lists: field-level timestamp merge + tombstones prevent deleted resurrection.
   */
  async resolveBucketItem(localItem, remoteItem) {
    if (!localItem) return { resolved: remoteItem, conflict: false };
    if (!remoteItem) return { resolved: localItem, conflict: false };

    const deletedAt =
      localItem.deletedAt || remoteItem.deletedAt
        ? Math.max(localItem.deletedAt || 0, remoteItem.deletedAt || 0)
        : null;

    if (deletedAt) {
      return {
        conflict: false,
        resolved: { ...remoteItem, ...localItem, deletedAt }
      };
    }

    const pickField = (field, tsKey) => {
      const lTs = localItem[tsKey] || localItem.updatedAt || localItem.createdAt || 0;
      const rTs = remoteItem[tsKey] || remoteItem.updatedAt || remoteItem.createdAt || 0;
      return rTs >= lTs ? { val: remoteItem[field], ts: rTs } : { val: localItem[field], ts: lTs };
    };

    const titleRes = pickField('title', 'titleUpdatedAt');
    const doneRes = pickField('done', 'doneUpdatedAt');
    const catRes = pickField('category', 'categoryUpdatedAt');

    const conflict = localItem.title !== remoteItem.title && localItem.done !== remoteItem.done;
    if (conflict) {
      await recordConflictAudit({
        entityType: 'bucketList',
        entityId: localItem.id,
        reason: 'FIELD_LEVEL_MERGE',
        mergedFields: ['title', 'done', 'category']
      });
    }

    return {
      conflict,
      resolved: {
        ...remoteItem,
        ...localItem,
        title: titleRes.val,
        titleUpdatedAt: titleRes.ts,
        done: doneRes.val,
        doneUpdatedAt: doneRes.ts,
        category: catRes.val || 'dream',
        categoryUpdatedAt: catRes.ts,
        updatedAt: Math.max(titleRes.ts, doneRes.ts, catRes.ts)
      }
    };
  },

  /**
   * Moods: latest valid update wins.
   */
  resolveMood(localMood, remoteMood) {
    if (!localMood) return { resolved: remoteMood, conflict: false };
    if (!remoteMood) return { resolved: localMood, conflict: false };
    const winner = (remoteMood.updatedAt || 0) >= (localMood.updatedAt || 0) ? remoteMood : localMood;
    return { resolved: winner, conflict: false };
  },

  /**
   * Check-ins: unique composite identity (${dateKey}_${slot}_${who}); prevent duplicate overwrite.
   */
  resolveCheckin(localEntry, remoteEntry) {
    if (!localEntry) return { resolved: remoteEntry, conflict: false };
    if (!remoteEntry) return { resolved: localEntry, conflict: false };
    if (localEntry.imageUrl && remoteEntry.imageUrl && localEntry.imageUrl !== remoteEntry.imageUrl) {
      const winner = (remoteEntry.at || 0) >= (localEntry.at || 0) ? remoteEntry : localEntry;
      return { resolved: winner, conflict: true };
    }
    return { resolved: remoteEntry.imageUrl ? remoteEntry : localEntry, conflict: false };
  }
};
