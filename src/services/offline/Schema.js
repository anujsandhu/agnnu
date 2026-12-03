export const OFFLINE_DB_NAME = 'agnnu_v5_offline';
export const OFFLINE_DB_VERSION = 3;

/**
 * Schema definitions for Dexie v1 -> v2 migrations and Android SQLite DDL mapping.
 * Every table has explicit primary key + indexed query fields.
 */
export const V1_STORES = {
  messages: 'messageId, conversationId, [conversationId+clientCreatedAt], senderId, deliveryStatus, syncStatus',
  conversations: 'conversationId, updatedAt, lastMessageAt',
  memories: 'id, createdAt, uploadedBy, syncStatus',
  checkins: 'id, dateKey, [dateKey+slot], who, syncStatus',
  moods: 'partnerId, updatedAt, syncStatus',
  bucketLists: 'id, done, category, createdAt, syncStatus',
  loveNotes: 'id, author, createdAt, version, syncStatus',
  attachments: 'attachmentId, messageId, entityId, uploadStatus, sha256, createdAt',
  syncQueue: 'opId, status, priority, nextRetryAt, entityType, createdAt',
  syncMetadata: 'key',
  deliveryReceipts: 'receiptId, messageId, conversationId, recipientId, status, updatedAt',
  localPreferences: 'key'
};

export const V2_STORES = {
  ...V1_STORES,
  messages: 'messageId, conversationId, [conversationId+clientCreatedAt], senderId, deliveryStatus, syncStatus, editedAt, deletedAt',
  memories: 'id, createdAt, uploadedBy, syncStatus, attachmentId, deletedAt',
  bucketLists: 'id, done, category, createdAt, deletedAt, syncStatus',
  loveNotes: 'id, author, createdAt, version, deletedAt, syncStatus',
  attachments: 'attachmentId, messageId, entityType, entityId, uploadStatus, sha256, createdAt',
  syncQueue: 'opId, status, priority, nextRetryAt, entityType, entityId, createdAt',
  syncMetadata: 'key, updatedAt',
  localPreferences: 'key, updatedAt'
};

export const V3_STORES = {
  ...V2_STORES,
  studyData: 'key, role, updatedAt'
};

export const TABLE_NAMES = Object.freeze(Object.keys(V3_STORES));

export const TABLE_PRIMARY_KEYS = Object.freeze({
  messages: 'messageId',
  conversations: 'conversationId',
  memories: 'id',
  checkins: 'id',
  moods: 'partnerId',
  bucketLists: 'id',
  loveNotes: 'id',
  attachments: 'attachmentId',
  syncQueue: 'opId',
  syncMetadata: 'key',
  deliveryReceipts: 'receiptId',
  localPreferences: 'key',
  studyData: 'key'
});

export const MIGRATION_HISTORY = Object.freeze([
  { version: 1, description: 'Initial V5 offline-first 12-table repository schema' },
  { version: 2, description: 'Add tombstone (deletedAt), attachmentId, and entityId compound indexes' },
  { version: 3, description: 'Add studyData structured store for offline Study Hub workspace & streak logs' }
]);
