// Two independent application service instances. Only connects to loopback demo emulators.
import { fork } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const roles = ['anuj', 'anvesha'];
const project = 'demo-agnnu-sync';
const conversationId = process.env.AGNNU_BENCH_CONVERSATION || 'main';
const firestorePort = Number(process.env.AGNNU_TEST_FIRESTORE_PORT || 8254);
const authPort = Number(process.env.AGNNU_TEST_AUTH_PORT || 9273);
const clock = () => performance.timeOrigin + performance.now();

async function client(role) {
  Object.assign(process.env, {
    VITE_FIREBASE_PROJECT_ID: project, VITE_FIREBASE_API_KEY: 'demo-key', VITE_FIREBASE_APP_ID: '1:1:web:test',
    VITE_FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:' + authPort,
    VITE_FIRESTORE_EMULATOR_HOST: '127.0.0.1:' + firestorePort
  });
  const server = await createServer({ configFile: false, envDir: false, server: { middlewareMode: true, ws: false } });
  const auth = await server.ssrLoadModule('/src/services/auth.js');
  const cloud = await server.ssrLoadModule('/src/services/firestore.js');
  const { MessagingEngine, SyncEngine, LocalDatabase, SyncQueue } = await server.ssrLoadModule('/src/services/offline/index.js');
  const user = await auth.ensureFirebaseAuth();
  assert.ok(user.uid);
  const seed = await fetch('http://127.0.0.1:' + firestorePort + '/v1/projects/' + project + '/databases/(default)/documents/coupleMembers/' + user.uid,
    { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { role: { stringValue: role } } }) });
  assert.ok(seed.ok);
  assert.equal((await cloud.verifyCoupleAccess({ force: true })).role, role);
  const stop = MessagingEngine.subscribeRemoteConversation(conversationId, role);
  process.on('message', async ({ cmd, id, seq }) => {
    try {
      if (cmd === 'send') {
        const start = clock();
        const msg = await MessagingEngine.sendMessage({ conversationId, senderId: role, text: 'fixture-' + seq });
        const local = clock();
        await SyncEngine.drainQueue();
        const row = await LocalDatabase.get('messages', msg.messageId);
        assert.equal(row.syncStatus, 'SYNCED');
        process.send({ id: msg.messageId, start, local, ack: clock() });
      } else if (cmd === 'observe') {
        const until = Date.now() + 6000;
        let row;
        do {
          row = await LocalDatabase.get('messages', id);
          if (row) break;
          await new Promise(resolve => setTimeout(resolve, 2));
        } while (Date.now() < until);
        assert.equal(row?.text, 'fixture-' + seq);
        assert.notEqual(row?.senderId, role);
        process.send({ observed: clock() });
      } else {
        await SyncEngine.drainQueue();
        assert.equal((await SyncQueue.getPendingSummary()).total, 0);
        stop();
        await server.close();
        process.send({ done: true });
      }
    } catch (error) { process.send({ error: error.message }); }
  });
  process.send({ ready: true });
}

if (roles.includes(process.argv[2])) {
  await client(process.argv[2]);
} else {
  const children = roles.map(role => fork(new URL(import.meta.url), [role], { env: { ...process.env,
    AGNNU_BENCH_CONVERSATION: conversationId }, stdio: ['ignore', 'inherit', 'inherit', 'ipc'] }));
  const watchdog = setTimeout(() => { for (const child of children) child.kill(); process.exit(1); }, 240000);
  async function request(child, data) {
    const reply = once(child, 'message');
    child.send(data);
    const [result] = await reply;
    if (result.error) throw new Error(result.error);
    return result;
  }
  try {
    await Promise.all(children.map(child => once(child, 'message')));
    const times = { local: [], drain: [], partnerObserved: [] };
    const ids = new Set();
    const start = clock();
    const count = Number(process.env.AGNNU_BENCH_COUNT || 100);
    for (let i = 0; i < count; i++) {
      const msg = await request(children[i % 2], { cmd: 'send', seq: i });
      assert.ok(!ids.has(msg.id)); ids.add(msg.id);
      const partner = await request(children[1 - i % 2], { cmd: 'observe', id: msg.id, seq: i });
      times.local.push(msg.local - msg.start);
      times.drain.push(msg.ack - msg.start);
      times.partnerObserved.push(partner.observed - msg.start);
    }
    await Promise.all(children.map(child => request(child, { cmd: 'finish' })));
    const metrics = Object.fromEntries(Object.entries(times).map(([name, values]) => {
      values.sort((a,b) => a-b);
      return [name, [.5,.95,.99].map(q => Number(values[Math.ceil(q * values.length)-1].toFixed(2)))];
    }));
    console.log(JSON.stringify({ verified: ids.size, seconds: (clock()-start)/1000, ms_p50_p95_p99: metrics }));
  } finally {
    clearTimeout(watchdog);
    for (const child of children) child.kill();
  }
}
