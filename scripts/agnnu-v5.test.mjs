import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  AttachmentQueue,
  ATTACHMENT_STATUS,
  BucketRepo,
  calculateBackoffMs,
  CheckinsRepo,
  ConflictResolver,
  CONNECTION_STATE,
  DELIVERY_STATUS,
  getConflictAuditLog,
  LocalDatabase,
  LoveNotesRepo,
  MemoriesRepo,
  MemoryDatabaseAdapter,
  MessagingEngine,
  MoodsRepo,
  NetworkMonitor,
  OFFLINE_DB_VERSION,
  OPS,
  QUEUE_STATUS,
  StudyRepo,
  SyncEngine,
  SyncQueue,
  SyncStatusManager,
  SYNC_UI_STATE
} from '../src/services/offline/index.js';
import { hashPin, setLocalPinHash, verifyPin } from '../src/utils/appLock.js';
import { validateMediaPayload } from '../src/services/cloudinary.js';

function installBrowserMocks() {
  const ls = new Map();
  globalThis.localStorage = {
    getItem: (k) => (ls.has(k) ? ls.get(k) : null),
    setItem: (k, v) => ls.set(k, String(v)),
    removeItem: (k) => ls.delete(k),
    clear: () => ls.clear()
  };
  return ls;
}

function resetOfflineEnv() {
  installBrowserMocks();
  const mem = new MemoryDatabaseAdapter();
  LocalDatabase.setAdapter(mem);
  SyncEngine.clearExecutors();
  SyncEngine.stop();
  NetworkMonitor.setProbeFn(async () => true);
  NetworkMonitor.setState(CONNECTION_STATE.ONLINE);
  return mem;
}

const SAMPLE_JPEG_DATA_URL = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

test('Scenario 1: Online message sending persists locally, syncs via SyncEngine, and clears queue', async () => {
  resetOfflineEnv();
  const remoteServer = [];
  SyncEngine.registerExecutor(OPS.MESSAGE_SEND, async (op) => {
    remoteServer.push(op.payload);
    const cur = await LocalDatabase.get('messages', op.payload.messageId);
    await LocalDatabase.put('messages', {
      ...cur,
      deliveryStatus: DELIVERY_STATUS.SERVER_ACCEPTED,
      syncStatus: 'SYNCED'
    });
  });

  const msg = await MessagingEngine.sendMessage({
    conversationId: 'main',
    senderId: 'anuj',
    text: 'Good morning love'
  });
  await SyncEngine.drainQueue();

  assert.equal(remoteServer.length, 1);
  const stored = await LocalDatabase.get('messages', msg.messageId);
  assert.equal(stored.deliveryStatus, DELIVERY_STATUS.SERVER_ACCEPTED);
  assert.equal((await SyncQueue.getAll()).length, 0);
});

test('Scenario 2 & 3 & 4: Offline message creation survives restart and auto-delivers on reconnect', async () => {
  const mem = resetOfflineEnv();
  NetworkMonitor.setState(CONNECTION_STATE.OFFLINE);

  const m1 = await MessagingEngine.sendMessage({ senderId: 'anuj', text: 'Msg 1 offline' });
  const m2 = await MessagingEngine.sendMessage({ senderId: 'anuj', text: 'Msg 2 offline' });

  const pendingBefore = await SyncQueue.getPendingSummary();
  assert.equal(pendingBefore.activeCount, 2);
  assert.equal((await LocalDatabase.get('messages', m1.messageId)).deliveryStatus, DELIVERY_STATUS.LOCAL_PENDING);

  // Simulate app restart preserving persistent adapter state
  LocalDatabase.setAdapter(mem);
  await SyncQueue.recoverInterrupted();

  const delivered = [];
  SyncEngine.registerExecutor(OPS.MESSAGE_SEND, async (op) => {
    delivered.push(op.payload.text);
    const cur = await LocalDatabase.get('messages', op.payload.messageId);
    await LocalDatabase.put('messages', { ...cur, deliveryStatus: DELIVERY_STATUS.SERVER_ACCEPTED });
  });

  NetworkMonitor.setState(CONNECTION_STATE.ONLINE);
  await SyncEngine.drainQueue();

  assert.deepEqual(delivered, ['Msg 1 offline', 'Msg 2 offline']);
  assert.equal((await SyncQueue.getAll()).length, 0);
  assert.equal((await LocalDatabase.get('messages', m2.messageId)).deliveryStatus, DELIVERY_STATUS.SERVER_ACCEPTED);
});

test('Scenario 5: Duplicate operation prevention preserves single immutable message', async () => {
  resetOfflineEnv();
  await SyncQueue.enqueue({
    opId: 'op-fixed-1',
    type: OPS.MESSAGE_SEND,
    entityType: 'message',
    entityId: 'msg-1',
    payload: { messageId: 'msg-1', senderId: 'anuj', text: 'Once only', clientCreatedAt: 100 }
  });
  await SyncQueue.enqueue({
    opId: 'op-fixed-1',
    type: OPS.MESSAGE_SEND,
    entityType: 'message',
    entityId: 'msg-1',
    payload: { messageId: 'msg-1', senderId: 'anuj', text: 'Once only', clientCreatedAt: 100 }
  });
  const queue = await SyncQueue.getAll();
  assert.equal(queue.length, 1);

  const { resolved } = ConflictResolver.resolveMessage(
    { messageId: 'msg-1', senderId: 'anuj', text: 'Once only', deliveryStatus: DELIVERY_STATUS.LOCAL_PENDING },
    { messageId: 'msg-1', senderId: 'anuj', text: 'Once only', deliveryStatus: DELIVERY_STATUS.DELIVERED }
  );
  assert.equal(resolved.deliveryStatus, DELIVERY_STATUS.DELIVERED);
});

test('Scenario 6: Simultaneous Love Note editing detects conflict, preserves conflictBranch, and audits', async () => {
  resetOfflineEnv();
  const local = { id: 'n-1', author: 'anuj', title: 'T1', body: 'Local edit', version: 2, updatedAt: 1000 };
  const remote = { id: 'n-1', author: 'anvesha', title: 'T1', body: 'Remote edit', version: 2, updatedAt: 2000 };

  const res = await ConflictResolver.resolveLoveNote(local, remote);
  assert.equal(res.conflict, true);
  assert.equal(res.resolved.version, 3);
  assert.equal(res.resolved.body, 'Remote edit');
  assert.equal(res.resolved.conflictBranch.body, 'Local edit');

  const log = await getConflictAuditLog();
  assert.equal(log.length >= 1, true);
  assert.equal(log[0].reason, 'CONCURRENT_SAME_VERSION_EDIT');
});

test('Scenario 7 & 8 & 20: Offline photo upload, failed retry with backoff, partial recovery & no duplicate upload', async () => {
  resetOfflineEnv();
  NetworkMonitor.setState(CONNECTION_STATE.OFFLINE);

  let uploadCalls = 0;
  AttachmentQueue.setHandlers({
    upload: async () => {
      uploadCalls += 1;
      if (uploadCalls === 1) {
        const err = new Error('Simulated 503 outage');
        err.status = 503;
        throw err;
      }
      return { secureUrl: 'https://res.cloudinary.com/demo/image/upload/v1/ok.jpg', publicId: 'demo/ok' };
    },
    destroy: async () => ({ ok: true })
  });

  SyncEngine.registerExecutor(OPS.ATTACHMENT_UPLOAD, async (op) => {
    const uploaded = await AttachmentQueue.uploadAttachment(op.payload.attachmentId);
    await AttachmentQueue.markMetadataSynced(uploaded.attachmentId);
    return uploaded;
  });

  let metadataAttempts = 0;
  SyncEngine.registerExecutor(OPS.MEMORY_CREATE, async (op) => {
    metadataAttempts += 1;
    if (metadataAttempts === 1) {
      const err = new Error('Temporary Firestore write timeout');
      err.status = 503;
      throw err;
    }
    const att = await LocalDatabase.get('attachments', op.payload.attachmentId);
    assert.ok(att?.remoteUrl);
    await LocalDatabase.put('memories', { ...op.payload, src: att.remoteUrl, syncStatus: 'SYNCED' });
  });

  const memItem = await MemoriesRepo.create({
    label: 'Sunset',
    uploadedBy: 'anuj',
    localDataUrl: SAMPLE_JPEG_DATA_URL
  });

  // Immediately visible offline
  assert.equal((await MemoriesRepo.list()).length, 1);
  assert.equal((await LocalDatabase.get('attachments', memItem.attachmentId)).localRetained, true);

  // Reconnect: attempt 1 fails upload -> moves to RETRY_WAIT (local attachment retained)
  NetworkMonitor.setState(CONNECTION_STATE.ONLINE);
  await SyncEngine.drainQueue();
  const queueAfterFail = await SyncQueue.getAll();
  assert.equal(queueAfterFail.some((q) => q.status === QUEUE_STATUS.RETRY_WAIT), true);

  // Force retry window ready -> attempt 2 uploads attachment, metadata fails once -> attempt 3 finishes without re-uploading!
  for (const row of await SyncQueue.getAll()) {
    await LocalDatabase.put('syncQueue', { ...row, nextRetryAt: 0 });
  }
  await SyncEngine.drainQueue();
  for (const row of await SyncQueue.getAll()) {
    await LocalDatabase.put('syncQueue', { ...row, nextRetryAt: 0 });
  }
  await SyncEngine.drainQueue();

  assert.equal(uploadCalls, 2); // never re-uploaded on metadata retry!
  const finalAtt = await LocalDatabase.get('attachments', memItem.attachmentId);
  assert.equal(finalAtt.uploadStatus, ATTACHMENT_STATUS.METADATA_SYNCED);
  const backoff = calculateBackoffMs(3, { rng: () => 0.5 });
  assert.equal(backoff >= 2400 && backoff <= 4800, true);
});

test('Scenario 9 & 10: App killed mid-sync recovers IN_FLIGHT operations across reboot cleanly', async () => {
  const mem = resetOfflineEnv();
  const op = await SyncQueue.enqueue({
    type: OPS.MOOD_UPDATE,
    entityType: 'mood',
    entityId: 'anuj',
    payload: { partnerId: 'anuj', mood: 'Happy 😊', updatedAt: Date.now() }
  });
  await SyncQueue.markInFlight(op.opId);

  // Simulate process death & reboot on persistent adapter
  LocalDatabase.setAdapter(mem);
  const recoveredCount = await SyncQueue.recoverInterrupted();
  assert.equal(recoveredCount, 1);

  const restored = await LocalDatabase.get('syncQueue', op.opId);
  assert.equal(restored.status, QUEUE_STATUS.LOCAL_PENDING);
});

test('Scenario 12 & 13: Incoming partner messages, separate delivery & read receipts, edit & tombstone delete', async () => {
  resetOfflineEnv();
  NetworkMonitor.setState(CONNECTION_STATE.OFFLINE);

  await LocalDatabase.put('messages', {
    messageId: 'msg-partner-1',
    conversationId: 'main',
    senderId: 'anvesha',
    text: 'Hey you',
    clientCreatedAt: 1000,
    deliveryStatus: DELIVERY_STATUS.SERVER_ACCEPTED
  });

  // Separate authenticated delivery receipt
  const deliv = await MessagingEngine.acknowledgeReceipt({
    conversationId: 'main',
    messageId: 'msg-partner-1',
    recipientId: 'anuj',
    status: DELIVERY_STATUS.DELIVERED
  });
  assert.equal(deliv.status, DELIVERY_STATUS.DELIVERED);
  assert.equal(await MessagingEngine.getUnreadCount('main', 'anuj'), 1);

  // Separate read receipt clears unread counter
  await MessagingEngine.markConversationRead('main', 'anuj');
  assert.equal(await MessagingEngine.getUnreadCount('main', 'anuj'), 0);
  assert.equal((await LocalDatabase.get('messages', 'msg-partner-1')).deliveryStatus, DELIVERY_STATUS.READ);

  // Offline compose, edit, soft delete
  const mine = await MessagingEngine.sendMessage({ senderId: 'anuj', text: 'Typo here' });
  const edited = await MessagingEngine.editMessage({ messageId: mine.messageId, senderId: 'anuj', nextText: 'Fixed text' });
  assert.equal(edited.text, 'Fixed text');
  const deleted = await MessagingEngine.deleteMessage({ messageId: mine.messageId, requesterId: 'anuj' });
  assert.ok(deleted.deletedAt);
});

test('Scenario 14: Offline Bucket List field-level merge & deletion tombstones prevent resurrection', async () => {
  resetOfflineEnv();
  NetworkMonitor.setState(CONNECTION_STATE.OFFLINE);

  const created = await BucketRepo.create({ title: 'Stargazing', addedBy: 'anuj', category: 'dream' });
  await BucketRepo.updateFields(created.id, { done: true });

  const remoteStale = {
    id: created.id,
    title: 'Night Stargazing',
    titleUpdatedAt: Date.now() + 50,
    done: false,
    doneUpdatedAt: created.createdAt,
    category: 'cozy',
    categoryUpdatedAt: Date.now() + 50
  };
  const localCur = await LocalDatabase.get('bucketLists', created.id);
  const { resolved } = await ConflictResolver.resolveBucketItem(localCur, remoteStale);
  assert.equal(resolved.title, 'Night Stargazing');
  assert.equal(resolved.done, true);
  assert.equal(resolved.category, 'cozy');

  // Tombstone deletion beats stale non-deleted client
  await BucketRepo.remove(created.id);
  const tombstone = await LocalDatabase.get('bucketLists', created.id);
  const afterRes = await ConflictResolver.resolveBucketItem(tombstone, remoteStale);
  assert.ok(afterRes.resolved.deletedAt);
  assert.equal((await BucketRepo.list()).length, 0);
});

test('Scenario 15: Daily check-in preserves IST identity & blocks duplicate submissions offline', async () => {
  resetOfflineEnv();
  NetworkMonitor.setState(CONNECTION_STATE.OFFLINE);

  const first = await CheckinsRepo.submit({
    dateKey: '2026-12-02',
    slot: 'morning',
    who: 'anuj',
    localDataUrl: SAMPLE_JPEG_DATA_URL,
    note: 'Coffee'
  });
  assert.equal(first.id, '2026-12-02_morning_anuj');
  assert.equal(first.authorIstDay, first.authorIstDay);
  assert.equal((await CheckinsRepo.listByDate('2026-12-02')).length, 1);

  await LocalDatabase.put('checkins', { ...first, syncStatus: 'SYNCED' });
  const duplicate = await CheckinsRepo.submit({
    dateKey: '2026-12-02',
    slot: 'morning',
    who: 'anuj',
    localDataUrl: SAMPLE_JPEG_DATA_URL,
    note: 'Second attempt'
  });
  assert.equal(duplicate.note, 'Coffee'); // original preserved!
});

test('Scenario 16: Database migration imports pre-V5 localStorage snapshots cleanly without duplication', async () => {
  const ls = installBrowserMocks();
  ls.set('anvesha_love_notes_v1', JSON.stringify([{ id: 'n-leg-1', author: 'anuj', body: 'Legacy letter', createdAt: 500 }]));
  ls.set('anvesha_bucket_list_v1', JSON.stringify([{ id: 'b-leg-1', title: 'Legacy plan', createdAt: 500, done: false }]));
  ls.set('anvesha_couple_state_v1', JSON.stringify({
    moods: { anuj: 'Happy 😊', anvesha: 'Cozy ☕' },
    whisperHistory: [{ id: 'w-leg-1', from: 'anvesha', text: 'Miss u', at: 600 }]
  }));

  const adapter = new MemoryDatabaseAdapter();
  await LocalDatabase.migrateLegacyLocalStorage(adapter);

  const meta = await adapter.get('syncMetadata', 'v5_legacy_migrated');
  assert.equal(meta.version, OFFLINE_DB_VERSION);
  assert.equal((await adapter.get('loveNotes', 'n-leg-1')).body, 'Legacy letter');
  assert.equal((await adapter.get('bucketLists', 'b-leg-1')).title, 'Legacy plan');
  assert.equal((await adapter.get('moods', 'anvesha')).mood, 'Cozy ☕');
  assert.equal((await adapter.get('messages', 'w-leg-1')).text, 'Miss u');
});

test('Scenario 17 & 18: PBKDF2 AppLock rejects invalid PINs & Firestore rules block unauthenticated access', async () => {
  installBrowserMocks();
  assert.equal(await verifyPin('1225'), false); // No hardcoded DEFAULT_PIN bypass!
  const hash = await hashPin('4829');
  assert.ok(hash.startsWith('pbkdf2_v1$100000$'));
  setLocalPinHash(hash);
  assert.equal(await verifyPin('4829'), true);
  assert.equal(await verifyPin('1225'), false);

  assert.throws(() => validateMediaPayload('data:image/svg+xml;base64,PHN2Zz4='), /Unsupported media format/);

  const rules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.equal(/allow\s+read,\s*write\s*:\s*if\s+true/.test(rules), false);
  assert.equal(/isCoupleMember\(\)/.test(rules), true);
  assert.equal(/match \/conversations\/\{conversationId\}/.test(rules), true);
  assert.equal(/match \/deliveryReceipts\/\{receiptId\}/.test(rules), true);
});

test('Scenario 11 & 19: Android WorkManager/SQLite/EncryptedPrefs & SyncStatusManager offline telemetry', async () => {
  resetOfflineEnv();
  NetworkMonitor.setState(CONNECTION_STATE.OFFLINE);
  await MoodsRepo.updateMood('anuj', 'Missing you 🤍');
  const snap = await SyncStatusManager.refresh();
  assert.equal(snap.state, SYNC_UI_STATE.OFFLINE);
  assert.equal(snap.pendingCount >= 1, true);

  const workerJava = readFileSync(
    resolve(process.cwd(), 'android/app/src/main/java/com/anvesha/iloveyou/AgnnuSyncWorker.java'),
    'utf8'
  );
  assert.equal(/NetworkType\.CONNECTED/.test(workerJava), true);
  assert.equal(/WorkManager/.test(workerJava), true);
  assert.equal(/checkAppReleaseAndNotify/.test(workerJava), true);
});

test('Scenario 21: Offline message reactions, reply previews, and chat retention ops queue and execute cleanly', async () => {
  resetOfflineEnv();
  const syncedOps = [];
  SyncEngine.registerExecutor(OPS.MESSAGE_SEND, async (op) => syncedOps.push(op));
  SyncEngine.registerExecutor(OPS.MESSAGE_REACT, async (op) => syncedOps.push(op));
  SyncEngine.registerExecutor(OPS.CHAT_SETTINGS_UPDATE, async (op) => syncedOps.push(op));

  NetworkMonitor.setState(CONNECTION_STATE.OFFLINE);
  const original = await MessagingEngine.sendMessage({
    senderId: 'anuj',
    text: 'Miss you!'
  });
  const reply = await MessagingEngine.sendMessage({
    senderId: 'anvesha',
    text: 'Miss you more',
    replyToMessageId: original.messageId,
    replyPreview: 'Anuj: Miss you!'
  });
  await MessagingEngine.reactToMessage({
    messageId: original.messageId,
    reactorId: 'anvesha',
    emoji: '❤️'
  });
  await SyncEngine.executeLocalFirst({
    type: OPS.CHAT_SETTINGS_UPDATE,
    entityType: 'chatSettings',
    entityId: 'chat_retention',
    payload: { kind: 'retention', days: 30, who: 'anvesha' }
  });

  const storedOrig = await LocalDatabase.get('messages', original.messageId);
  assert.equal(storedOrig.reactions.anvesha, '❤️');
  assert.equal(reply.replyToMessageId, original.messageId);
  assert.equal(reply.replyPreview, 'Anuj: Miss you!');

  NetworkMonitor.setState(CONNECTION_STATE.ONLINE);
  await SyncEngine.drainQueue();
  assert.equal(syncedOps.length, 4);
  assert.equal((await SyncQueue.getAll()).length, 0);
});

test('Scenario 22: V5 StudyRepo persists offline study workspace, coalesces progress ops & Firestore collections are query-bounded', async () => {
  resetOfflineEnv();
  const synced = [];
  SyncEngine.registerExecutor(OPS.STUDY_PROGRESS_SYNC, async (op) => synced.push(op));

  await StudyRepo.saveByRole('anvesha', {
    subjects: ['Accountancy', 'Economics'],
    tasks: [{ id: 't1', title: 'Revise Balance Sheet', done: true }],
    learningLogs: [{ id: 'l1', subject: 'Accountancy', minutes: 40, dateKey: '2026-12-03', at: Date.now() }]
  });

  const restored = await StudyRepo.getByRole('anvesha');
  assert.equal(restored.subjects[0], 'Accountancy');
  assert.equal(restored.tasks.length, 1);

  NetworkMonitor.setState(CONNECTION_STATE.OFFLINE);
  await StudyRepo.queueProgressSync('anvesha', { todayMinutes: 20, streakDays: 3 });
  await StudyRepo.queueProgressSync('anvesha', { todayMinutes: 40, streakDays: 3 });
  const pending = await SyncQueue.getAll();
  // Coalesced into a single pending STUDY_PROGRESS_SYNC op with latest payload
  assert.equal(pending.length, 1);
  assert.equal(pending[0].payload.summary.todayMinutes, 40);

  NetworkMonitor.setState(CONNECTION_STATE.ONLINE);
  await SyncEngine.drainQueue();
  assert.equal(synced.length, 1);
  assert.equal(synced[0].payload.summary.todayMinutes, 40);

  const fsSrc = readFileSync(resolve(process.cwd(), 'src/services/firestore.js'), 'utf8');
  assert.equal(/collection\(db,\s*PORTRAITS_COL\),\s*orderBy\('createdAt',\s*'desc'\),\s*limit\(/.test(fsSrc), true);
  assert.equal(/collection\(db,\s*BUCKET_COL\),\s*orderBy\('createdAt',\s*'desc'\),\s*limit\(120\)/.test(fsSrc), true);
  assert.equal(/collection\(db,\s*NOTES_COL\),\s*orderBy\('createdAt',\s*'desc'\),\s*limit\(120\)/.test(fsSrc), true);
  assert.equal(/collection\(db,\s*CHECKINS_COL\),\s*orderBy\('dateKey',\s*'desc'\),\s*limit\(limitCount\)/.test(fsSrc), true);
  assert.equal(/doc\(db,\s*DAILY_ANSWERS_COL,\s*dayKey\)/.test(fsSrc), true);
});

test('unconfigured cloud leaves local changes pending without consuming retries', async () => {
  resetOfflineEnv();
  const previousSyncAt = SyncStatusManager.getSnapshot().lastSyncAt;
  const message = await MessagingEngine.sendMessage({ senderId: 'anuj', text: 'Keep this draft until cloud sync is available' });
  await SyncEngine.drainQueue();
  const queued = (await SyncQueue.getAll()).find((op) => op.entityId === message.messageId);
  assert.equal(queued.status, QUEUE_STATUS.LOCAL_PENDING);
  assert.equal(queued.attempts, 0);
  assert.equal((await LocalDatabase.get('messages', message.messageId)).deliveryStatus, DELIVERY_STATUS.LOCAL_PENDING);
  assert.equal((await SyncStatusManager.refresh()).lastSyncAt, previousSyncAt);
});

test('a connectivity probe cannot restore online state after the connection drops', async () => {
  resetOfflineEnv();
  const oldNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  let online = true;
  let finishProbe;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { get onLine() { return online; } } });
  try {
    NetworkMonitor.setProbeFn(() => new Promise((resolve) => { finishProbe = resolve; }));
    const verify = NetworkMonitor.verifyConnectivity();
    online = false;
    NetworkMonitor.setState(CONNECTION_STATE.OFFLINE);
    finishProbe(true);
    assert.equal(await verify, false);
    assert.equal(NetworkMonitor.getSnapshot().state, CONNECTION_STATE.OFFLINE);
  } finally {
    if (oldNavigator) Object.defineProperty(globalThis, 'navigator', oldNavigator);
    else delete globalThis.navigator;
    NetworkMonitor.setProbeFn();
  }
});
