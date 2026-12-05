// Run against local Auth and Firestore emulators configured with the repository's rules.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { deleteApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import { collection, connectFirestoreEmulator, disableNetwork, doc, enableNetwork, getDocFromServer, getDocsFromServer, getFirestore, limit, orderBy, query, setDoc, terminate } from 'firebase/firestore';

const projectId = 'demo-agnnu-sync';
const firestorePort = Number(process.env.AGNNU_TEST_FIRESTORE_PORT || 8180);
const authPort = Number(process.env.AGNNU_TEST_AUTH_PORT || 9199);
const firebaseConfig = { projectId, apiKey: 'demo-key', appId: '1:1:web:agnnu-sync' };
Object.assign(process.env, {
  VITE_FIREBASE_PROJECT_ID: projectId,
  VITE_FIREBASE_API_KEY: firebaseConfig.apiKey,
  VITE_FIREBASE_APP_ID: firebaseConfig.appId,
  VITE_FIREBASE_AUTH_EMULATOR_HOST: `127.0.0.1:${authPort}`,
  VITE_FIRESTORE_EMULATOR_HOST: `127.0.0.1:${firestorePort}`
});
const server = await createServer({ configFile: false, envDir: false, server: { middlewareMode: true, ws: false } });
let partnerApp;
let partnerDb;
let appDb;
let unsubscribe;
let syncEngine;
let stopDenied;
const timeout = setTimeout(() => {
  console.error('Cloud emulator integration timed out');
  process.exit(1);
}, 45_000);

async function seedMember(uid, role) {
  const base = `http://127.0.0.1:${firestorePort}/v1/projects/${projectId}/databases/(default)/documents`;
  const response = await fetch(`${base}/coupleMembers/${uid}`, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { role: { stringValue: role } } })
  });
  assert.equal(response.ok, true, await response.text());
}

async function waitFor(read) {
  for (let step = 0; step < 80; step++) {
    const result = read();
    if (result) return result;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw Error('Expected application snapshot never arrived');
}

try {
  const cloud = await server.ssrLoadModule('/src/services/firestore.js');
  const auth = await server.ssrLoadModule('/src/services/auth.js');
  const offline = await server.ssrLoadModule('/src/services/offline/index.js');
  const time = await server.ssrLoadModule('/src/utils/istTime.js');
  assert.equal(cloud.getFirebaseProjectId(), projectId);

  const user = await auth.ensureFirebaseAuth({ force: true });
  assert.equal(user.authenticated, true, user.error);
  appDb = cloud.getFirestoreDb();
  assert.equal((await cloud.verifyCoupleAccess({ force: true })).status, 'blocked');
  await seedMember(user.uid, 'anuj');
  assert.equal((await cloud.verifyCoupleAccess({ force: true })).role, 'anuj');

  partnerApp = initializeApp(firebaseConfig, `partner-${Date.now()}`);
  const partnerAuth = getAuth(partnerApp);
  connectAuthEmulator(partnerAuth, `http://127.0.0.1:${authPort}`, { disableWarnings: true });
  const partner = await signInAnonymously(partnerAuth);
  await seedMember(partner.user.uid, 'anvesha');
  partnerDb = getFirestore(partnerApp);
  connectFirestoreEmulator(partnerDb, '127.0.0.1', firestorePort);

  let current;
  unsubscribe = cloud.subscribeCoupleState((snapshot) => { current = snapshot; });
  // A rejected feature listener must not tear down other real-time subscriptions.
  let denied;
  let denialCount = 0;
  stopDenied = cloud.onCoupleSnapshot(doc(appDb, 'coupleSlots', 'anuj'),
    () => {}, error => { if (error.code) { denied = error.code; denialCount++; } });
  await waitFor(() => denied);
  assert.equal(denied, 'permission-denied');
  assert.equal(cloud.getCoupleAccess().status, 'ready', 'one denied listener disconnected the whole app');
  const dateKey = time.getIstDateKey();
  const weatherPush = await cloud.sendAiFlirtNotification({
    from: 'anuj', title: 'Weather care', body: 'Grab an umbrella.', triggerReason: 'weather_care'
  });
  const weatherRemote = await getDocFromServer(doc(partnerDb, 'appSettings', 'coupleSignals'));
  assert.equal(weatherRemote.data().lastAiPush.id, weatherPush.id);
  assert.equal(weatherRemote.data().lastAiPush.triggerReason, 'weather_care');
  await cloud.saveDailyAnswer(dateKey, 'anuj', 'A walk together', 'What made you smile?');
  await setDoc(doc(partnerDb, 'dailyAnswers', dateKey), { anvesha: 'Our call' }, { merge: true });
  assert.equal((await getDocFromServer(doc(appDb, 'dailyAnswers', dateKey))).data().anvesha, 'Our call');
  const queryRef = query(collection(appDb, 'dailyAnswers'), orderBy('dayKey', 'desc'), limit(2));
  const docs = await getDocsFromServer(queryRef);
  assert.ok(docs.docs.some((entry) => entry.id === dateKey));
  const answers = await waitFor(() => current?.dailyAnswers?.[dateKey]?.anvesha && current.dailyAnswers[dateKey])
    .catch((error) => { throw new Error(`${error.message}: ${JSON.stringify(current?.dailyAnswers)}`); });
  assert.deepEqual(answers, { anuj: 'A walk together', anvesha: 'Our call' });
  assert.equal(current.dailyMomentHistory[dateKey].question, 'What made you smile?');

  const ping = await cloud.sendCouplePing('anuj', 'Take care 🤍', { target: 'connection' });
  const signalRef = doc(partnerDb, 'appSettings', 'coupleSignals');
  assert.equal((await getDocFromServer(signalRef)).data().connectionMessages.anuj.id, ping.id);
  await setDoc(signalRef, {
    connectionMessages: { anvesha: { from: 'anvesha', kind: 'You too 🤍', at: Date.now() } }
  }, { merge: true });
  await waitFor(() => current?.connectionMessages?.anvesha?.kind === 'You too 🤍');
  assert.equal(current.connectionMessages.anuj.kind, 'Take care 🤍');

  const { NetworkMonitor, CONNECTION_STATE, MessagingEngine, CheckinsRepo, SyncQueue } = offline;
  syncEngine = offline.SyncEngine;
  await disableNetwork(appDb);
  NetworkMonitor.setState(CONNECTION_STATE.OFFLINE);
  const message = await MessagingEngine.sendMessage({ conversationId: 'main', senderId: 'anuj', text: 'Queued offline' });
  await CheckinsRepo.submit({
    dateKey, slot: 'morning', who: 'anuj', remoteUrl: 'https://example.com/emulator-checkin.jpg'
  });
  const previousDay = time.getIstDateKey(Date.now() - 86_400_000);
  const answerKey = `${previousDay}:anuj`;
  await syncEngine.executeLocalFirst({
    type: offline.OPS.DAILY_ANSWER_SAVE,
    entityType: 'dailyAnswer',
    entityId: answerKey,
    opId: `daily-answer:${answerKey}`,
    payload: { dayKey: previousDay, who: 'anuj', answer: 'Saved offline', question: 'How was your day?' }
  });
  assert.equal((await offline.LocalDatabase.get('syncQueue', `daily-answer:${answerKey}`)).payload.answer, 'Saved offline');
  assert.equal((await SyncQueue.getPendingSummary()).activeCount, 3);
  assert.equal((await syncEngine.drainQueue()).deferred, true);
  await enableNetwork(appDb);
  NetworkMonitor.setState(CONNECTION_STATE.ONLINE);
  assert.equal((await syncEngine.drainQueue()).synced, 3);
  assert.equal((await SyncQueue.getPendingSummary()).activeCount, 0);
  assert.equal((await getDocFromServer(doc(partnerDb, 'conversations', 'main', 'messages', message.messageId))).data().text, 'Queued offline');
  assert.equal((await getDocFromServer(doc(partnerDb, 'dailyCheckins', dateKey))).data().morning.anuj.imageUrl,
    'https://example.com/emulator-checkin.jpg');
  const syncedAnswer = (await getDocFromServer(doc(partnerDb, 'dailyAnswers', previousDay))).data();
  assert.equal(syncedAnswer.anuj, 'Saved offline');
  const confirmed = await offline.LocalDatabase.get('localPreferences', 'daily-confirmed:' + answerKey);
  assert.equal(confirmed.answer, syncedAnswer.anuj);
  assert.equal(await offline.LocalDatabase.get('syncQueue', 'daily-answer:' + answerKey), null);
  assert.equal(syncedAnswer.question, 'How was your day?');
  await syncEngine.executeLocalFirst({
    type: offline.OPS.MESSAGE_RECEIPT, entityType: 'deliveryReceipt', entityId: 'legacy-whisper_anuj',
    payload: { messageId: 'legacy-whisper', recipientId: 'anuj', status: 'READ' }
  });
  await syncEngine.drainQueue();
  assert.equal((await SyncQueue.getPendingSummary()).activeCount, 0);
  assert.equal((await getDocFromServer(doc(partnerDb, 'deliveryReceipts', 'legacy-whisper_anuj'))).exists(), false);
  assert.equal((await SyncQueue.getPendingSummary()).total, 0);
  const partnerMessage = doc(partnerDb, 'conversations', 'main', 'messages', 'partner-receipt-test');
  await setDoc(partnerMessage, {
    messageId: partnerMessage.id, senderId: 'anvesha', senderUid: partner.user.uid,
    clientCreatedAt: Date.now(), deliveryStatus: 'SERVER_ACCEPTED', text: 'Receipt test'
  });
  await syncEngine.executeLocalFirst({
    type: offline.OPS.MESSAGE_RECEIPT, entityType: 'deliveryReceipt', entityId: 'partner-receipt-test_anuj',
    payload: { messageId: partnerMessage.id, recipientId: 'anuj', status: 'READ' }
  });
  await syncEngine.drainQueue();
  assert.equal((await getDocFromServer(partnerMessage)).data().deliveryStatus, 'READ');
  assert.equal((await getDocFromServer(doc(partnerDb, 'deliveryReceipts', 'partner-receipt-test_anuj'))).data().status, 'READ');
  const plan = await cloud.addBucketItem('Emulator plan', 'anuj');
  const note = await cloud.addLoveNote('Emulator letter', 'anuj');
  const occasion = await cloud.addSpecialDate({ title: 'Emulator anniversary', month: 12, day: 5 });
  await cloud.saveFirestorePortrait({ id: 'test-portrait', label: 'Test portrait', uploadedBy: 'anuj',
    imageUrl: 'https://example.com/emulator-portrait.jpg' });
  for (const [path, id, field, expected] of [
    ['bucketList', plan.id, 'title', 'Emulator plan'],
    ['loveNotes', note.id, 'body', 'Emulator letter'],
    ['specialDates', occasion.id, 'title', 'Emulator anniversary'],
    ['portraits', 'test-portrait', 'label', 'Test portrait']
  ]) {
    assert.equal((await getDocFromServer(doc(partnerDb, path, id))).data()[field], expected);
  }
  await cloud.savePartnerStudySubjects('anuj', ['History']);
  await cloud.saveSongOfTheDay('anuj', { url: 'https://music.youtube.com/watch?v=abcdefghijk', title: 'Test song' });
  const signals = (await getDocFromServer(signalRef)).data();
  assert.deepEqual(signals.studyProgress.anuj.subjects, ['History']);
  assert.equal(signals.songsByPartner.anuj.title, 'Test song');
  await cloud.updatePartnerMood('anuj', 'Test mood');
  await cloud.updatePartnerLocation('anuj', { lat: 10, lng: 20, updatedAt: Date.now() });
  await cloud.updatePartnerPresence('anuj', { updatedAt: Date.now() });
  await cloud.updatePartnerDeviceStatus('anuj', { batteryPercent: 47, updatedAt: Date.now() });
  const alarm = await cloud.sendCoupleAlarm({ from: 'anuj', message: 'Integration test' });
  const telemetry = (await getDocFromServer(signalRef)).data();
  assert.equal(telemetry.moods.anuj, 'Test mood');
  assert.equal(telemetry.locations.anuj.lat, 10);
  assert.ok(telemetry.presence.anuj.updatedAt);
  assert.equal(telemetry.deviceStatus.anuj.batteryPercent, 47);
  assert.equal(telemetry.activeAlarm.id, alarm.id);
  await cloud.clearCoupleAlarm();
  assert.equal((await getDocFromServer(signalRef)).data().activeAlarm, null);
  await waitFor(() => denialCount >= 2);
  assert.equal(cloud.getCoupleAccess().status, 'ready');
  const noteTime = Date.now() + 1000;
  const connectionNote = { id: 'integration-note-' + noteTime, from: 'anuj', kind: 'Test quick note', at: noteTime, destination: null };
  await offline.SyncQueue.enqueue({ type: offline.OPS.CONNECTION_NOTE, entityType: 'connection', entityId: 'anuj', payload: connectionNote });
  await syncEngine.drainQueue();
  await cloud.commitConnectionNote({ ...connectionNote, id: 'older-note', at: noteTime - 1 });
  await cloud.commitConnectionNote(connectionNote);
  assert.equal((await getDocFromServer(signalRef)).data().connectionMessages.anuj.id, connectionNote.id);

  const event = { id: 'date-replay-' + noteTime, title: 'Repeatable special date', month: 12, day: 5, createdAt: noteTime };
  for (let attempt = 0; attempt < 2; attempt++) {
    await offline.SyncQueue.enqueue({ type: offline.OPS.SPECIAL_DATE_CREATE, entityType: 'specialDate', entityId: event.id, payload: event });
    await syncEngine.drainQueue();
  }
  assert.equal((await getDocFromServer(doc(partnerDb, 'specialDates', event.id))).data().createdAt, noteTime);

  const attachmentId = 'metadata-retry-' + noteTime;
  const attachment = { attachmentId, mimeType: 'unsupported/test', ownerId: 'anuj', bytes: 500,
    remoteUrl: 'https://example.com/already-uploaded', uploadStatus: 'UPLOADED' };
  await offline.LocalDatabase.put('attachments', attachment);
  const upload = await offline.SyncQueue.enqueue({ type: offline.OPS.ATTACHMENT_UPLOAD, entityType: 'attachment',
    entityId: attachmentId, payload: { attachmentId } });
  await syncEngine.drainQueue();
  assert.equal((await offline.LocalDatabase.get('syncQueue', upload.opId)).status, 'RETRY_WAIT');
  assert.equal((await offline.LocalDatabase.get('attachments', attachmentId)).uploadStatus, 'UPLOADED');
  await offline.LocalDatabase.put('attachments', { ...attachment, mimeType: 'image/jpeg' });
  await offline.LocalDatabase.put('syncQueue', { ...upload, nextRetryAt: 0 });
  await syncEngine.drainQueue();
  assert.equal(await offline.LocalDatabase.get('syncQueue', upload.opId), null);
  assert.equal((await getDocFromServer(doc(partnerDb, 'attachments', attachmentId))).data().remoteUrl, attachment.remoteUrl);
  const revoked = await fetch(`http://127.0.0.1:${firestorePort}/v1/projects/${projectId}/databases/(default)/documents/coupleMembers/${user.uid}`, {
    method: 'DELETE', headers: { Authorization: 'Bearer owner' }
  });
  assert.ok(revoked.ok);
  assert.equal((await cloud.verifyCoupleAccess({ force: true })).status, 'blocked');
  console.log('PASS: membership recovery, live partner answers and pings, offline queue reconnect, remote message and photo visibility');
} finally {
  clearTimeout(timeout);
  stopDenied?.();
  unsubscribe?.();
  syncEngine?.stop();
  if (appDb) await terminate(appDb);
  if (partnerDb) await terminate(partnerDb);
  if (partnerApp) await deleteApp(partnerApp);
  await server.close();
}
