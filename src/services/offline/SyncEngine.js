import { doc, runTransaction, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';

function stripUndefined(value) {
  if (Array.isArray(value)) return value.map(stripUndefined);
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) out[k] = stripUndefined(v);
    }
    return out;
  }
  return value;
}
import {
  addSpecialDate,
  clearWhisperChat,
  commitConnectionNote,
  deleteBucketItem,
  deleteFirestorePortrait,
  deleteLoveNote,
  deleteSpecialDate,
  getFirestoreDb,
  saveFirestorePortrait,
  saveDailyAnswer,
  savePartnerStudyProgress,
  saveSecretWhisper,
  saveWhisperReaction,
  submitDailyCheckin,
  updateChatRetentionDays,
  updatePartnerLocation,
  updatePartnerMood,
  verifyCoupleAccess
} from '../firestore.js';
import { recordSyncTelemetry } from '../../utils/monitoring.js';
import { AttachmentQueue } from './AttachmentQueue.js';
import { ConflictResolver } from './ConflictResolver.js';
import { LocalDatabase } from './LocalDatabase.js';
import { NetworkMonitor } from './NetworkMonitor.js';
import { OPS } from './OperationRegistry.js';
import { evaluateFailure } from './RetryManager.js';
import { SyncQueue } from './SyncQueue.js';
import { SyncStatusManager } from './SyncStatusManager.js';

/**
 * Synchronizes queued offline operations cleanly against Firestore & Cloudinary
 * with single-flight locking, dependency ordering, transactions, and backoff recovery.
 */
function withQueueLock(work) {
  const locks = typeof navigator !== 'undefined' && navigator.locks;
  return locks ? locks.request('agnnu-outbox-drain', work) : work();
}

class SyncEngineService {
  constructor() {
    this.draining = false;
    this.drainAgain = false;
    this.activeDrainPromise = null;
    this.drainEpoch = 0;
    this.started = false;
    this.retryTimer = null;
    this.sweepTimer = null;
    this.unsubNet = null;
    this.customExecutors = new Map();
    this.onNativePendingChange = null;
  }

  setNativePendingHook(fn) {
    this.onNativePendingChange = fn;
  }

  /**
   * Allows tests or specialized transports to inject deterministic operation executors.
   */
  registerExecutor(opType, fn) {
    this.customExecutors.set(opType, fn);
  }

  clearExecutors() {
    this.customExecutors.clear();
  }

  async start() {
    if (this.started) return;
    const epoch = this.drainEpoch;
    this.started = true;
    await LocalDatabase.getAdapter();
    if (epoch !== this.drainEpoch) return;
    await withQueueLock(() => SyncQueue.recoverInterrupted());
    if (epoch !== this.drainEpoch) return;
    // Permanent failures stay available for explicit retry across restarts.
    if (epoch !== this.drainEpoch) return;

    this.unsubNet = NetworkMonitor.subscribe((snap) => {
      SyncStatusManager.refresh();
      if (snap.online) {
        this.drainQueue();
      }
    });

    await SyncStatusManager.refresh();
    if (epoch !== this.drainEpoch) return;
    if (NetworkMonitor.getSnapshot().online) {
      this.drainQueue();
    }

    if (typeof setInterval !== 'undefined' && !this.sweepTimer) {
      this.sweepTimer = setInterval(async () => {
        if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
        const summary = await SyncQueue.getPendingSummary().catch(() => ({ activeCount: 0 }));
        if (summary.activeCount > 0 && NetworkMonitor.getSnapshot().online) {
          this.drainQueue();
        }
      }, 20_000);
      this.sweepTimer?.unref?.();
    }
  }

  stop() {
    this.started = false;
    this.drainEpoch += 1;
    this.draining = false;
    this.drainAgain = false;
    this.activeDrainPromise = null;
    this.unsubNet?.();
    this.unsubNet = null;
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
  }

  /**
   * Standard offline-first write pipeline:
   * 1. Apply local change immediately via applyLocal()
   * 2. Persist operation to SyncQueue
   * 3. Update status & drain immediately if online
   */
  async executeLocalFirst(opSpec, applyLocal = null, records = []) {
    if (applyLocal) {
      await applyLocal();
    }
    const op = await SyncQueue.enqueue(opSpec, records);
    await SyncStatusManager.refresh();
    this.notifyNativeQueueCount();

    if (NetworkMonitor.getSnapshot().online) {
      this.drainQueue();
    }
    return op;
  }

  async notifyNativeQueueCount() {
    if (!this.onNativePendingChange) return;
    try {
      const summary = await SyncQueue.getPendingSummary();
      this.onNativePendingChange(summary.activeCount);
    } catch {
      // Ignore native hook errors
    }
  }

  async _executeDefaultOp(op, access) {
    const custom = this.customExecutors.get(op.type);
    if (custom) {
      return custom(op);
    }

    const db = getFirestoreDb();
    if (!db) {
      // Firebase unconfigured (local-only mode): keep locally and wait until configured
      const err = new Error('Cloud sync unconfigured');
      err.permanent = false;
      throw err;
    }

    const p = op.payload || {};

    switch (op.type) {
      case OPS.CONNECTION_NOTE: {
        if (access?.role && p.from !== access.role) {
          throw Object.assign(new Error('This note belongs to the other paired profile.'), { code: 'failed-precondition' });
        }
        await commitConnectionNote(p);
        return true;
      }
      case OPS.ATTACHMENT_UPLOAD: {
        const uploaded = await AttachmentQueue.uploadAttachment(p.attachmentId);
        if (!uploaded?.remoteUrl) {
          throw new Error('Attachment upload returned empty URL');
        }
        await setDoc(
          doc(db, 'attachments', uploaded.attachmentId),
          stripUndefined({
            attachmentId: uploaded.attachmentId,
            ownerId: uploaded.ownerId || 'anuj',
            mimeType: uploaded.mimeType,
            bytes: uploaded.bytes || 0,
            sha256: uploaded.sha256 || null,
            remoteUrl: uploaded.remoteUrl,
            thumbnailUrl: uploaded.thumbnailUrl || null,
            cloudinaryPublicId: uploaded.cloudinaryPublicId || null,
            updatedAt: Date.now()
          }),
          { merge: true }
        );
        await AttachmentQueue.markMetadataSynced(uploaded.attachmentId);
        return uploaded;
      }

      case OPS.ATTACHMENT_DELETE: {
        await AttachmentQueue.deleteAttachment(p.attachmentId);
        return true;
      }

      case OPS.MESSAGE_SEND: {
        let attachmentUrls = Array.isArray(p.attachmentUrls) ? [...p.attachmentUrls] : [];
        if (Array.isArray(p.attachmentIds) && p.attachmentIds.length > 0 && attachmentUrls.length === 0) {
          for (const attId of p.attachmentIds) {
            const att = await LocalDatabase.get('attachments', attId);
            if (att?.remoteUrl) attachmentUrls.push(att.remoteUrl);
          }
        }
        const uid = access?.uid || null;
        if (access?.role && p.senderId !== access.role) {
          throw Object.assign(new Error('This message belongs to the other paired profile.'), { code: 'failed-precondition' });
        }
        const convId = p.conversationId || 'main';
        const msgRef = doc(db, 'conversations', convId, 'messages', p.messageId);
        const convRef = doc(db, 'conversations', convId);
        const now = Date.now();
        const serverPayload = {
          messageId: p.messageId,
          conversationId: convId,
          senderId: p.senderId,
          senderUid: uid,
          messageType: p.messageType || (attachmentUrls.length > 0 ? 'image' : 'text'),
          text: p.text || '',
          attachmentIds: p.attachmentIds || [],
          attachmentUrls,
          clientCreatedAt: p.clientCreatedAt,
          serverCreatedAt: serverTimestamp(),
          editedAt: p.editedAt || null,
          deletedAt: p.deletedAt || null,
          deliveryStatus: 'SERVER_ACCEPTED',
          replyToMessageId: p.replyToMessageId || null,
          replyPreview: p.replyPreview || null,
          updatedAt: now
        };

        const created = await runTransaction(db, async (transaction) => {
          const existing = await transaction.get(msgRef);
          if (existing.exists()) {
            if ((uid && existing.data().senderUid !== uid) || existing.data().senderId !== p.senderId) {
              throw Object.assign(new Error('The existing message belongs to another sender.'), { code: 'failed-precondition' });
            }
            return false;
          }
          transaction.set(msgRef, stripUndefined(serverPayload));
          transaction.set(convRef, {
            conversationId: convId,
            lastMessageId: p.messageId,
            lastMessagePreview: String(p.text || (attachmentUrls.length > 0 ? '📷 Photo' : 'Whisper')).slice(0, 120),
            lastMessageAt: now,
            updatedAt: now
          }, { merge: true });
          return true;
        });

        if (created && !p.deletedAt && (p.text || attachmentUrls.length > 0)) {
          saveSecretWhisper(p.senderId, p.text, [], {
            id: p.messageId,
            attachmentUrls,
            replyToMessageId: p.replyToMessageId || null,
            replyPreview: p.replyPreview || null
          }).catch(() => {});
        }
        const localCur = await LocalDatabase.get('messages', p.messageId);
        if (localCur && (localCur.deliveryStatus === 'LOCAL_PENDING' || attachmentUrls.length > (localCur.attachmentUrls?.length || 0))) {
          await LocalDatabase.put('messages', {
            ...localCur,
            ...(attachmentUrls.length > 0 ? { attachmentUrls } : {}),
            deliveryStatus: localCur.deliveryStatus === 'LOCAL_PENDING' ? 'SERVER_ACCEPTED' : localCur.deliveryStatus,
            syncStatus: 'SYNCED'
          });
        }
        return true;
      }

      case OPS.MESSAGE_EDIT: {
        const msgRef = doc(db, 'conversations', p.conversationId || 'main', 'messages', p.messageId);
        await updateDoc(msgRef, {
          text: p.text,
          editedAt: p.editedAt || Date.now(),
          updatedAt: Date.now()
        });
        return true;
      }

      case OPS.MESSAGE_DELETE: {
        const msgRef = doc(db, 'conversations', p.conversationId || 'main', 'messages', p.messageId);
        await setDoc(
          msgRef,
          {
            messageId: p.messageId,
            deletedAt: p.deletedAt || Date.now(),
            text: '',
            updatedAt: Date.now()
          },
          { merge: true }
        );
        return true;
      }

      case OPS.MESSAGE_REACT: {
        const msgRef = doc(db, 'conversations', p.conversationId || 'main', 'messages', p.messageId);
        await setDoc(msgRef, {
          reactions: { [p.reactorId]: p.emoji || '' },
          updatedAt: Date.now()
        }, { merge: true });
        saveWhisperReaction(p.messageId, p.emoji || '', p.reactorId).catch(() => {});
        return true;
      }

      case OPS.CHAT_SETTINGS_UPDATE: {
        if (p.kind === 'retention') {
          await updateChatRetentionDays(p.days, p.who || 'anuj');
          return true;
        }
        if (p.kind === 'clear') {
          await clearWhisperChat(p.who || 'anuj');
          return true;
        }
        return true;
      }

      case OPS.MESSAGE_RECEIPT: {
        const uid = access?.uid || null;
        if (access?.role && p.recipientId !== access.role) {
          throw Object.assign(new Error('This receipt belongs to the other paired profile.'), { code: 'failed-precondition' });
        }
        const receiptId = p.receiptId || `${p.messageId}_${p.recipientId}`;
        const msgRef = doc(db, 'conversations', p.conversationId || 'main', 'messages', p.messageId);
        const patch = {
          deliveryStatus: p.status,
          updatedAt: Date.now(),
          ...(p.status === 'DELIVERED' ? { deliveredAt: p.updatedAt || Date.now() } : {}),
          ...(p.status === 'READ' ? { readAt: p.updatedAt || Date.now() } : {})
        };
        await runTransaction(db, async (transaction) => {
          const message = await transaction.get(msgRef);
          // Imported Whisper history can have no corresponding cloud message.
          // A successful server read confirms there is nothing to acknowledge.
          if (!message.exists()) return;
          if (message.data().deliveryStatus === 'READ' && p.status === 'DELIVERED') return;
          transaction.set(
            doc(db, 'deliveryReceipts', receiptId),
            {
              receiptId,
              messageId: p.messageId,
              conversationId: p.conversationId || 'main',
              recipientId: p.recipientId,
              recipientUid: uid,
              status: p.status,
              updatedAt: p.updatedAt || Date.now()
            },
            { merge: true }
          );
          transaction.update(msgRef, patch);
        });
        return true;
      }

      case OPS.MOOD_UPDATE: {
        await updatePartnerMood(p.partnerId, p.mood);
        const cur = await LocalDatabase.get('moods', p.partnerId);
        if (cur) await LocalDatabase.put('moods', { ...cur, syncStatus: 'SYNCED' });
        return true;
      }

      case OPS.LOCATION_UPDATE: {
        await updatePartnerLocation(p.who, p.locationPayload);
        return true;
      }

      case OPS.LOVE_NOTE_CREATE:
      case OPS.LOVE_NOTE_UPDATE: {
        const noteRef = doc(db, 'loveNotes', p.id);
        const localNote = await LocalDatabase.get('loveNotes', p.id);
        let mergedNote = null;
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(noteRef);
          if (!snap.exists()) {
            mergedNote = stripUndefined({
              id: p.id,
              author: p.author,
              title: p.title || '',
              body: p.body,
              version: p.version || 1,
              createdAt: p.createdAt || Date.now(),
              updatedAt: Date.now(),
              deletedAt: null
            });
            tx.set(noteRef, mergedNote);
          } else {
            const remoteNote = { id: snap.id, ...snap.data() };
            const { resolved } = await ConflictResolver.resolveLoveNote(localNote || p, remoteNote);
            mergedNote = stripUndefined(resolved);
            tx.set(noteRef, mergedNote, { merge: true });
          }
        });
        if (mergedNote) {
          await LocalDatabase.put('loveNotes', { ...mergedNote, syncStatus: 'SYNCED' });
        }
        return true;
      }

      case OPS.LOVE_NOTE_DELETE: {
        await deleteLoveNote(p.id);
        return true;
      }

      case OPS.BUCKET_CREATE:
      case OPS.BUCKET_UPDATE: {
        const bRef = doc(db, 'bucketList', p.id);
        const localItem = await LocalDatabase.get('bucketLists', p.id);
        let mergedBucket = null;
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(bRef);
          if (!snap.exists()) {
            mergedBucket = stripUndefined(p);
            tx.set(bRef, mergedBucket);
          } else {
            const remoteItem = { id: snap.id, ...snap.data() };
            const { resolved } = await ConflictResolver.resolveBucketItem(localItem || p, remoteItem);
            mergedBucket = stripUndefined(resolved);
            tx.set(bRef, mergedBucket, { merge: true });
          }
        });
        if (mergedBucket) {
          await LocalDatabase.put('bucketLists', { ...mergedBucket, syncStatus: 'SYNCED' });
        }
        return true;
      }

      case OPS.BUCKET_DELETE: {
        await deleteBucketItem(p.id);
        return true;
      }

      case OPS.DAILY_ANSWER_SAVE: {
        if (access?.role && p.who !== access.role) {
          throw Object.assign(new Error('This daily answer belongs to the other paired profile.'), { code: 'failed-precondition' });
        }
        const result = await saveDailyAnswer(p.dayKey, p.who, p.answer, p.question);
        await LocalDatabase.put('localPreferences', {
          key: 'daily-confirmed:' + p.dayKey + ':' + p.who, answer: result.answer || p.answer, question: p.question
        });
        return true;
      }

      case OPS.CHECKIN_SUBMIT: {
        let imageUrl = p.imageUrl;
        let cloudinaryPublicId = p.cloudinaryPublicId || null;
        if (p.attachmentId) {
          const att = await LocalDatabase.get('attachments', p.attachmentId);
          if (att?.remoteUrl) {
            imageUrl = att.remoteUrl;
            cloudinaryPublicId = att.cloudinaryPublicId || null;
          }
        }
        await submitDailyCheckin({
          dateKey: p.dateKey,
          slot: p.slot,
          who: p.who,
          imageUrl,
          note: p.note || ''
        });
        const localCheckin = await LocalDatabase.get('checkins', p.id);
        if (localCheckin) {
          await LocalDatabase.put('checkins', {
            ...localCheckin,
            imageUrl,
            cloudinaryPublicId,
            syncStatus: 'SYNCED'
          });
        }
        return true;
      }

      case OPS.MEMORY_CREATE: {
        let imageUrl = p.imageUrl;
        let cloudinaryPublicId = p.cloudinaryPublicId || null;
        if (p.attachmentId) {
          const att = await LocalDatabase.get('attachments', p.attachmentId);
          if (att?.remoteUrl) {
            imageUrl = att.remoteUrl;
            cloudinaryPublicId = att.cloudinaryPublicId || null;
          }
        }
        await saveFirestorePortrait({
          id: p.id,
          label: p.label,
          caption: p.caption || '',
          uploadedBy: p.uploadedBy,
          liked: Boolean(p.liked),
          imageUrl,
          cloudinaryPublicId,
          createdAt: p.createdAt || Date.now(),
          focal: p.focal
        });
        const localMem = await LocalDatabase.get('memories', p.id);
        if (localMem) {
          await LocalDatabase.put('memories', {
            ...localMem,
            src: imageUrl,
            cloudinaryPublicId,
            syncStatus: 'SYNCED'
          });
        }
        return true;
      }

      case OPS.MEMORY_DELETE: {
        await deleteFirestorePortrait(p.id);
        if (p.attachmentId) {
          await AttachmentQueue.deleteAttachment(p.attachmentId);
        }
        return true;
      }

      case OPS.SPECIAL_DATE_CREATE: {
        await addSpecialDate(p);
        return true;
      }

      case OPS.SPECIAL_DATE_DELETE: {
        await deleteSpecialDate(p.id);
        return true;
      }

      case OPS.STUDY_PROGRESS_SYNC: {
        await savePartnerStudyProgress(p.role || 'anuj', p.summary || {});
        return true;
      }

      default:
        throw new Error(`No sync executor registered for ${op.type}`);
    }
  }

  async drainQueue({ forceVerify = false } = {}) {
    if (this.activeDrainPromise) {
      this.drainAgain = true;
      return this.activeDrainPromise;
    }
    const myEpoch = this.drainEpoch;
    this.activeDrainPromise = withQueueLock(() => this._drainLoop({ forceVerify, myEpoch })).finally(() => {
      if (myEpoch === this.drainEpoch) {
        this.activeDrainPromise = null;
      }
    });
    return this.activeDrainPromise;
  }

  async _drainLoop({ forceVerify = false, myEpoch } = {}) {
    let totalSynced = 0;
    let passVerify = forceVerify;
    let deferred = false;
    do {
      this.drainAgain = false;
      const res = await this._runSingleDrain({ forceVerify: passVerify, myEpoch });
      totalSynced += res?.synced || 0;
      deferred = Boolean(res?.deferred);
      passVerify = false;
      if (myEpoch !== this.drainEpoch) break;
    } while (this.drainAgain);
    return { synced: totalSynced, ...(deferred ? { deferred } : {}) };
  }

  async _runSingleDrain({ forceVerify = false, myEpoch } = {}) {
    if (myEpoch !== this.drainEpoch) {
      return { synced: 0 };
    }

    if (forceVerify) {
      const ok = await NetworkMonitor.verifyConnectivity();
      if (!ok) {
        await SyncStatusManager.refresh();
        return { synced: 0, deferred: true };
      }
    } else if (!NetworkMonitor.getSnapshot().online) {
      await SyncStatusManager.refresh();
      return { synced: 0, deferred: true };
    }

    const access = this.customExecutors.size ? null : await verifyCoupleAccess();
    if (myEpoch !== this.drainEpoch || (access && access.status !== 'ready')) {
      await SyncStatusManager.refresh();
      return { synced: 0, deferred: true };
    }
    if (access?.role === 'anuj' || access?.role === 'anvesha') {
      await SyncQueue.purgeIncompatibleRoleOperations(access.role);
    }

    this.draining = true;
    SyncStatusManager.setDraining(true);
    let syncedCount = 0;


    const executeOneOp = async (op) => {
      const opT0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      op = await SyncQueue.markInFlight(op.opId);
      if (!op || myEpoch !== this.drainEpoch) return;
      try {
        await this._executeDefaultOp(op, access);
        await SyncQueue.acknowledge(op.opId);
        syncedCount += 1;
        recordSyncTelemetry({
          durationMs: (typeof performance !== 'undefined' ? performance.now() : Date.now()) - opT0,
          feature: op.type, attempts: op.attempts, queueMs: Math.max(0, op.updatedAt - op.createdAt),
          success: true
        });
      } catch (err) {
        recordSyncTelemetry({
          durationMs: (typeof performance !== 'undefined' ? performance.now() : Date.now()) - opT0,
          feature: op.type, attempts: op.attempts, queueMs: Math.max(0, op.updatedAt - op.createdAt),
          success: false
        });
        const outcome = evaluateFailure(err, op.attempts || 0);
        if (outcome.fatal) {
          await SyncQueue.markFailed(op.opId, outcome);
          await SyncStatusManager.refresh({ lastError: outcome.errorMessage });
        } else {
          await SyncQueue.markRetry(op.opId, outcome);

        }
      }
    };

    try {
      while (myEpoch === this.drainEpoch && NetworkMonitor.getSnapshot().online) {
        const batch = await SyncQueue.peekReadyBatch(Date.now(), 8);
        if (batch.length === 0) break;

        // Preserve strict FIFO ordering for MESSAGE_SEND; run independent ops concurrently (up to 4)
        const orderedSends = batch.filter((op) => op.type === OPS.MESSAGE_SEND);
        const parallelOps = batch.filter((op) => op.type !== OPS.MESSAGE_SEND);

        for (const op of orderedSends) {
          if (!NetworkMonitor.getSnapshot().online) break;
          await executeOneOp(op);
        }

        const seenEntities = new Set();
        const wave = [];
        for (const op of parallelOps) {
          if (seenEntities.has(op.entityId)) continue;
          seenEntities.add(op.entityId);
          wave.push(op);
          if (wave.length >= 4) break;
        }
        if (wave.length > 0 && NetworkMonitor.getSnapshot().online) {
          await Promise.all(wave.map(executeOneOp));
        }
      }

      if (syncedCount > 0) {
        await LocalDatabase.put('syncMetadata', {
          key: 'last_successful_sync',
          at: Date.now(),
          updatedAt: Date.now()
        });
      }
    } finally {
      if (myEpoch === this.drainEpoch) {
        this.draining = false;
        SyncStatusManager.setDraining(false);
        await SyncStatusManager.refresh(syncedCount > 0 ? { lastSyncAt: Date.now(), lastError: '' } : {});
        this.notifyNativeQueueCount();

        const waiting = await LocalDatabase.query('syncQueue', { where: { status: 'RETRY_WAIT' } });
        if (myEpoch === this.drainEpoch) {
          clearTimeout(this.retryTimer);
          this.retryTimer = null;
          const next = waiting.reduce((min, row) => row.nextRetryAt > Date.now() ? Math.min(min, row.nextRetryAt) : min, Infinity);
          if (Number.isFinite(next)) {
            this.retryTimer = setTimeout(() => {
              this.retryTimer = null;
              this.drainQueue();
            }, Math.max(1, next - Date.now()));
            this.retryTimer.unref?.();
          }
        }
      }
    }

    return { synced: syncedCount };
  }

  async manualRetry({ forceVerify = true } = {}) {
    if (!this.customExecutors.size && (await verifyCoupleAccess({ force: forceVerify })).status !== 'ready') {
      await SyncStatusManager.refresh();
      return { synced: 0, deferred: true };
    }
    if (forceVerify && !(await NetworkMonitor.verifyConnectivity())) return { synced: 0, deferred: true };
    await SyncQueue.retryFailedOperations();
    return this.drainQueue();
  }

  async dismissFailed() {
    await SyncQueue.clearFailedOperations();
    await SyncStatusManager.refresh({ lastError: '' });
    this.notifyNativeQueueCount();
  }
}

export const SyncEngine = new SyncEngineService();
