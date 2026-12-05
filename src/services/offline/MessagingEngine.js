import { collection, doc, limit, orderBy, query } from 'firebase/firestore';
import { getFirestoreDb, onCoupleSnapshot } from '../firestore.js';
import { ConflictResolver } from './ConflictResolver.js';
import { LocalDatabase } from './LocalDatabase.js';
import { createEntityId, OPS } from './OperationRegistry.js';
import { SyncEngine } from './SyncEngine.js';

export const DELIVERY_STATUS = Object.freeze({
  LOCAL_PENDING: 'LOCAL_PENDING',
  SENDING: 'SENDING',
  SERVER_ACCEPTED: 'SERVER_ACCEPTED',
  DELIVERED: 'DELIVERED',
  READ: 'READ',
  FAILED: 'FAILED'
});

/**
 * Phase 5 WhatsApp-Style Messaging Repository & Real-Time Engine.
 * Supports offline compose, edit, soft delete, reply-to, immutable messageId deduplication,
 * separate delivery/read receipts, unread counts, and paginated local history queries.
 */
class MessagingEngineService {
  async listMessages(conversationId = 'main', { pageSize = 50, beforeTs = null } = {}) {
    const rows = await LocalDatabase.query('messages', {
      where: { conversationId }
    });
    let filtered = beforeTs ? rows.filter((m) => (m.clientCreatedAt || 0) < beforeTs) : rows;
    filtered.sort((a, b) => (a.serverCreatedAt || a.clientCreatedAt || 0) - (b.serverCreatedAt || b.clientCreatedAt || 0));
    if (pageSize > 0 && filtered.length > pageSize) {
      filtered = filtered.slice(-pageSize);
    }
    return filtered;
  }

  async getUnreadCount(conversationId = 'main', viewerId = 'anuj') {
    const rows = await LocalDatabase.query('messages', { where: { conversationId } });
    return rows.filter(
      (m) =>
        m.senderId !== viewerId &&
        !m.deletedAt &&
        m.deliveryStatus !== DELIVERY_STATUS.READ
    ).length;
  }

  async sendMessage({
    conversationId = 'main',
    senderId,
    text = '',
    messageType = 'text',
    attachmentIds = [],
    attachmentUrls = [],
    dependsOnAttachmentOpId = null,
    replyToMessageId = null,
    replyPreview = null
  }) {
    const cleanText = String(text || '').trim();
    if (!cleanText && (!attachmentIds || attachmentIds.length === 0) && (!attachmentUrls || attachmentUrls.length === 0)) {
      throw new Error('Cannot send empty message');
    }
    const now = Date.now();
    const messageId = createEntityId('msg');
    const message = {
      messageId,
      conversationId,
      senderId,
      messageType: (attachmentIds.length > 0 || attachmentUrls.length > 0) && messageType === 'text' ? 'image' : messageType,
      text: cleanText,
      attachmentIds,
      attachmentUrls,
      clientCreatedAt: now,
      serverCreatedAt: null,
      editedAt: null,
      deletedAt: null,
      reactions: {},
      deliveryStatus: DELIVERY_STATUS.LOCAL_PENDING,
      replyToMessageId: replyToMessageId || null,
      replyPreview: replyPreview ? String(replyPreview).slice(0, 120) : null,
      syncStatus: 'LOCAL_PENDING'
    };

    await SyncEngine.executeLocalFirst(
      {
        type: OPS.MESSAGE_SEND,
        entityType: 'message',
        entityId: messageId,
        payload: message,
        dependsOn: dependsOnAttachmentOpId || null
      },
      null,
      [
        { table: 'messages', record: message },
        { table: 'conversations', record: {
          conversationId,
          lastMessageId: messageId,
          lastMessagePreview: cleanText || '📷 Photo',
          lastMessageAt: now,
          updatedAt: now
        } }
      ]
    );

    return message;
  }

  async reactToMessage({ conversationId = 'main', messageId, reactorId, emoji }) {
    if (!messageId || !reactorId) return null;
    const existing = await LocalDatabase.get('messages', messageId);
    const prevReactions = existing?.reactions || {};
    const nextEmoji = prevReactions[reactorId] === emoji ? '' : (emoji || '');
    const nextReactions = { ...prevReactions, [reactorId]: nextEmoji };

    await SyncEngine.executeLocalFirst(
      {
        type: OPS.MESSAGE_REACT,
        entityType: 'message',
        entityId: `${messageId}_react_${reactorId}`,
        payload: { conversationId, messageId, reactorId, emoji: nextEmoji }
      },
      async () => {
        if (existing) {
          await LocalDatabase.put('messages', {
            ...existing,
            reactions: nextReactions,
            syncStatus: 'LOCAL_PENDING'
          });
        }
      }
    );
    return nextReactions;
  }

  async editMessage({ conversationId = 'main', messageId, senderId, nextText }) {
    const clean = String(nextText || '').trim();
    if (!clean) throw new Error('Edited text cannot be empty');
    const existing = await LocalDatabase.get('messages', messageId);
    if (!existing) throw new Error('Message not found');
    if (existing.senderId !== senderId) throw new Error('Only sender can edit message');

    const editedAt = Date.now();
    const updated = {
      ...existing,
      text: clean,
      editedAt,
      syncStatus: 'LOCAL_PENDING'
    };

    await SyncEngine.executeLocalFirst(
      {
        type: OPS.MESSAGE_EDIT,
        entityType: 'message',
        entityId: messageId,
        payload: { conversationId, messageId, text: clean, editedAt }
      },
      () => LocalDatabase.put('messages', updated)
    );
    return updated;
  }

  async deleteMessage({ conversationId = 'main', messageId, requesterId }) {
    const existing = await LocalDatabase.get('messages', messageId);
    if (!existing) return null;
    if (existing.senderId !== requesterId) throw new Error('Only sender can delete message');

    const deletedAt = Date.now();
    const tombstone = {
      ...existing,
      text: '',
      deletedAt,
      syncStatus: 'LOCAL_PENDING'
    };

    await SyncEngine.executeLocalFirst(
      {
        type: OPS.MESSAGE_DELETE,
        entityType: 'message',
        entityId: messageId,
        payload: { conversationId, messageId, deletedAt }
      },
      () => LocalDatabase.put('messages', tombstone)
    );
    return tombstone;
  }

  /**
   * Authenticates and queues separate partner delivery/read receipt updates.
   */
  async acknowledgeReceipt({ conversationId = 'main', messageId, recipientId, status = DELIVERY_STATUS.DELIVERED }) {
    if (status !== DELIVERY_STATUS.DELIVERED && status !== DELIVERY_STATUS.READ) {
      throw new Error('Receipt status must be DELIVERED or READ');
    }
    const existing = await LocalDatabase.get('messages', messageId);
    if (!existing || existing.senderId === recipientId) return null;

    const rank = { LOCAL_PENDING: 0, SENDING: 1, SERVER_ACCEPTED: 2, DELIVERED: 3, READ: 4 };
    if ((rank[existing.deliveryStatus] || 0) >= (rank[status] || 0)) {
      return existing;
    }

    if (existing.legacyWhisper) {
      const updated = { ...existing, deliveryStatus: status };
      await LocalDatabase.put('messages', updated);
      return updated;
    }

    const updatedAt = Date.now();
    const receiptId = `${messageId}_${recipientId}`;
    const receipt = {
      receiptId,
      messageId,
      conversationId,
      recipientId,
      status,
      updatedAt
    };

    await SyncEngine.executeLocalFirst(
      {
        type: OPS.MESSAGE_RECEIPT,
        entityType: 'deliveryReceipt',
        entityId: receiptId,
        payload: receipt
      },
      async () => {
        await LocalDatabase.put('deliveryReceipts', receipt);
        await LocalDatabase.put('messages', {
          ...existing,
          deliveryStatus: status
        });
      }
    );
    return receipt;
  }

  async markConversationRead(conversationId = 'main', recipientId) {
    const rows = await LocalDatabase.query('messages', { where: { conversationId } });
    const unread = rows.filter(
      (m) => m.senderId !== recipientId && m.deliveryStatus !== DELIVERY_STATUS.READ
    );
    if (unread.length === 0) return 0;
    await Promise.all(
      unread.map((msg) =>
        this.acknowledgeReceipt({
          conversationId,
          messageId: msg.messageId,
          recipientId,
          status: DELIVERY_STATUS.READ
        }).catch(() => {})
      )
    );
    return unread.length;
  }

  /**
   * Reconciles incoming Firestore message snapshots cleanly using immutable IDs & ConflictResolver,
   * automatically emitting DELIVERED receipts for newly arrived partner messages.
   */
  subscribeRemoteConversation(conversationId = 'main', viewerId, onUpdate) {
    const db = getFirestoreDb();
    if (!db) return () => {};

    const q = query(
      collection(doc(db, 'conversations', conversationId), 'messages'),
      orderBy('clientCreatedAt', 'desc'),
      limit(150)
    );

    let cancelled = false;
    let applying = Promise.resolve();
    const stop = onCoupleSnapshot(
      q,
      (snap) => {
        const changes = snap.docChanges({ includeMetadataChanges: true })
          .filter(({ type, doc }) => type !== 'removed' && !doc.metadata.hasPendingWrites);
        if (!changes.length) return;
        applying = applying.then(async () => {
          for (const { doc: d } of changes) {
            if (cancelled) return;
            const raw = d.data();
            const remoteMsg = {
              ...raw,
              messageId: raw.messageId || d.id,
              serverCreatedAt:
                typeof raw.serverCreatedAt?.toMillis === 'function'
                  ? raw.serverCreatedAt.toMillis()
                  : raw.serverCreatedAt || null,
              syncStatus: 'SYNCED'
            };
            const localMsg = await LocalDatabase.get('messages', remoteMsg.messageId);
            const { resolved } = ConflictResolver.resolveMessage(localMsg, remoteMsg);
            await LocalDatabase.put('messages', resolved);
            if (resolved.senderId !== viewerId && resolved.deliveryStatus === DELIVERY_STATUS.SERVER_ACCEPTED) {
              await this.acknowledgeReceipt({
                conversationId,
                messageId: resolved.messageId,
                recipientId: viewerId,
                status: DELIVERY_STATUS.DELIVERED
              }).catch(() => {});
            }
          }
          if (!cancelled) onUpdate?.();
        }).catch(() => {});
      },
      () => {}
    );
    return () => {
      cancelled = true;
      stop();
    };
  }
}

export const MessagingEngine = new MessagingEngineService();
