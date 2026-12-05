export const OPS = Object.freeze({
  MESSAGE_SEND: 'MESSAGE_SEND',
  CONNECTION_NOTE: 'CONNECTION_NOTE',
  MESSAGE_EDIT: 'MESSAGE_EDIT',
  MESSAGE_DELETE: 'MESSAGE_DELETE',
  MESSAGE_REACT: 'MESSAGE_REACT',
  MESSAGE_RECEIPT: 'MESSAGE_RECEIPT',
  CHAT_SETTINGS_UPDATE: 'CHAT_SETTINGS_UPDATE',
  ATTACHMENT_UPLOAD: 'ATTACHMENT_UPLOAD',
  ATTACHMENT_DELETE: 'ATTACHMENT_DELETE',
  LOVE_NOTE_CREATE: 'LOVE_NOTE_CREATE',
  LOVE_NOTE_UPDATE: 'LOVE_NOTE_UPDATE',
  LOVE_NOTE_DELETE: 'LOVE_NOTE_DELETE',
  BUCKET_CREATE: 'BUCKET_CREATE',
  BUCKET_UPDATE: 'BUCKET_UPDATE',
  BUCKET_DELETE: 'BUCKET_DELETE',
  CHECKIN_SUBMIT: 'CHECKIN_SUBMIT',
  DAILY_ANSWER_SAVE: 'DAILY_ANSWER_SAVE',
  MOOD_UPDATE: 'MOOD_UPDATE',
  LOCATION_UPDATE: 'LOCATION_UPDATE',
  MEMORY_CREATE: 'MEMORY_CREATE',
  MEMORY_DELETE: 'MEMORY_DELETE',
  SPECIAL_DATE_CREATE: 'SPECIAL_DATE_CREATE',
  SPECIAL_DATE_DELETE: 'SPECIAL_DATE_DELETE',
  STUDY_PROGRESS_SYNC: 'STUDY_PROGRESS_SYNC'
});

export const PRIORITY = Object.freeze({
  CRITICAL: 0,
  HIGH: 1,
  NORMAL: 2,
  LOW: 3
});

export const OP_PRIORITY = Object.freeze({
  [OPS.MESSAGE_SEND]: PRIORITY.CRITICAL,
  [OPS.CONNECTION_NOTE]: PRIORITY.HIGH,
  [OPS.MESSAGE_RECEIPT]: PRIORITY.HIGH,
  [OPS.MESSAGE_EDIT]: PRIORITY.HIGH,
  [OPS.MESSAGE_DELETE]: PRIORITY.HIGH,
  [OPS.MESSAGE_REACT]: PRIORITY.HIGH,
  [OPS.CHAT_SETTINGS_UPDATE]: PRIORITY.HIGH,
  [OPS.ATTACHMENT_UPLOAD]: PRIORITY.HIGH,
  [OPS.CHECKIN_SUBMIT]: PRIORITY.HIGH,
  [OPS.DAILY_ANSWER_SAVE]: PRIORITY.HIGH,
  [OPS.MOOD_UPDATE]: PRIORITY.HIGH,
  [OPS.LOVE_NOTE_CREATE]: PRIORITY.NORMAL,
  [OPS.LOVE_NOTE_UPDATE]: PRIORITY.NORMAL,
  [OPS.LOVE_NOTE_DELETE]: PRIORITY.NORMAL,
  [OPS.BUCKET_CREATE]: PRIORITY.NORMAL,
  [OPS.BUCKET_UPDATE]: PRIORITY.NORMAL,
  [OPS.BUCKET_DELETE]: PRIORITY.NORMAL,
  [OPS.MEMORY_CREATE]: PRIORITY.NORMAL,
  [OPS.MEMORY_DELETE]: PRIORITY.NORMAL,
  [OPS.SPECIAL_DATE_CREATE]: PRIORITY.NORMAL,
  [OPS.SPECIAL_DATE_DELETE]: PRIORITY.NORMAL,
  [OPS.ATTACHMENT_DELETE]: PRIORITY.LOW,
  [OPS.LOCATION_UPDATE]: PRIORITY.LOW,
  [OPS.STUDY_PROGRESS_SYNC]: PRIORITY.LOW
});

export const COALESCIBLE_OPS = new Set([
  OPS.MOOD_UPDATE,
  OPS.LOCATION_UPDATE,
  OPS.CHAT_SETTINGS_UPDATE,
  OPS.STUDY_PROGRESS_SYNC
]);

function secureRandomHex(bytesLen = 8) {
  if (globalThis.crypto?.getRandomValues) {
    const buf = new Uint8Array(bytesLen);
    globalThis.crypto.getRandomValues(buf);
    return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(36)}-${(++fallbackCounter).toString(36)}`;
}

let fallbackCounter = 0;

export function createOperationId() {
  if (globalThis.crypto?.randomUUID) {
    return `op-${globalThis.crypto.randomUUID()}`;
  }
  return `op-${Date.now().toString(36)}-${secureRandomHex(6)}`;
}

export function createEntityId(prefix = 'id') {
  if (globalThis.crypto?.randomUUID) {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${secureRandomHex(5)}`;
}

export function validateOperationSpec({ type, entityType, entityId, payload }) {
  if (!type || !OPS[type]) {
    throw new Error(`Unsupported operation type: ${type}`);
  }
  if (!entityType || typeof entityType !== 'string') {
    throw new Error('Operation entityType is required');
  }
  if (!entityId || typeof entityId !== 'string') {
    throw new Error('Operation entityId is required');
  }
  if (payload === undefined || payload === null || typeof payload !== 'object') {
    throw new Error('Operation payload object is required');
  }
  return true;
}
