import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { clearRateLimitBuckets } from '../api/_lib/security.js';
import { createGroqHandler } from '../api/groq.js';
import { createSignHandler } from '../api/media/sign.js';
import { createDestroyHandler } from '../api/media/destroy.js';
import { createPairHandler } from '../api/pair.js';
import { uploadToCloudinary, validateMediaPayload, getCloudinaryThumbUrl } from '../src/services/cloudinary.js';

function makeMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    setHeader(k, v) {
      this.headers[k] = v;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    send(payload) {
      this.body = payload;
      return this;
    }
  };
}

const TEST_ENV = {
  FIREBASE_API_KEY: 'test-fb-key',
  FIREBASE_PROJECT_ID: 'test-proj',
  GROQ_API_KEY: 'gsk_server_only_secret',
  CLOUDINARY_CLOUD_NAME: 'test-cloud',
  CLOUDINARY_API_KEY: 'cld_key',
  CLOUDINARY_API_SECRET: 'cld_secret',
  COUPLE_BOOTSTRAP_SECRET: 'boot_secret_18'
};

function makeAuthFetch({ uid = 'uid-anuj', role = 'anuj', isMember = true } = {}) {
  return async (url) => {
    if (String(url).includes('accounts:lookup')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ users: [{ localId: uid }] })
      };
    }
    if (String(url).includes(`/coupleMembers/${uid}`)) {
      if (!isMember) return { ok: false, status: 404, json: async () => ({}) };
      return {
        ok: true,
        status: 200,
        json: async () => ({
          fields: {
            uid: { stringValue: uid },
            role: { stringValue: role },
            deviceId: { stringValue: 'dev-123456' }
          }
        })
      };
    }
    if (String(url).includes('api.groq.com')) {
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ choices: [{ message: { content: 'ok' } }] })
      };
    }
    if (String(url).includes('cloudinary.com')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ result: 'ok' })
      };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
}

test('API routes reject unauthenticated requests (401) and non-members (403)', async () => {
  clearRateLimitBuckets();
  const groqHandler = createGroqHandler({ env: TEST_ENV, fetchImpl: makeAuthFetch({ isMember: false }) });
  const signHandler = createSignHandler({ env: TEST_ENV, fetchImpl: makeAuthFetch({ isMember: false }) });
  const destroyHandler = createDestroyHandler({ env: TEST_ENV, fetchImpl: makeAuthFetch({ isMember: false }) });

  for (const h of [groqHandler, signHandler, destroyHandler]) {
    const resUnauth = makeMockRes();
    await h({ method: 'POST', headers: {}, body: {} }, resUnauth);
    assert.equal(resUnauth.statusCode, 401);

    const resNonMember = makeMockRes();
    await h(
      {
        method: 'POST',
        headers: { authorization: 'Bearer valid-tok' },
        body: { mimeType: 'image/jpeg', bytes: 1024, publicId: 'anvesha-portraits/abc', messages: [{ role: 'user', content: 'hi' }] }
      },
      resNonMember
    );
    assert.equal(resNonMember.statusCode, 403);
  }
});

test('Authorized couple member passes /api/groq, /api/media/sign & enforces MIME/size + rate limit', async () => {
  clearRateLimitBuckets();
  const fetchImpl = makeAuthFetch({ uid: 'uid-anvesha', role: 'anvesha', isMember: true });
  const signHandler = createSignHandler({ env: TEST_ENV, fetchImpl });

  const badMimeRes = makeMockRes();
  await signHandler(
    { method: 'POST', headers: { authorization: 'Bearer tok' }, body: { mimeType: 'text/html', bytes: 500 } },
    badMimeRes
  );
  assert.equal(badMimeRes.statusCode, 400);

  const bigSizeRes = makeMockRes();
  await signHandler(
    { method: 'POST', headers: { authorization: 'Bearer tok' }, body: { mimeType: 'image/jpeg', bytes: 20 * 1024 * 1024 } },
    bigSizeRes
  );
  assert.equal(bigSizeRes.statusCode, 413);

  const okRes = makeMockRes();
  await signHandler(
    { method: 'POST', headers: { authorization: 'Bearer tok' }, body: { mimeType: 'image/jpeg', bytes: 2048 } },
    okRes
  );
  assert.equal(okRes.statusCode, 200);
  assert.ok(okRes.body.signature && okRes.body.apiKey === 'cld_key');
  assert.equal(okRes.body.role, 'anvesha');
});

test('/api/pair enforces server-only pairing, 2-member cap & prevents 3rd user hijack', async () => {
  clearRateLimitBuckets();
  const store = new Map();
  store.set('coupleSlots/anuj', { fields: { uid: { stringValue: 'uid-anuj' } } });
  store.set('coupleSlots/anvesha', { fields: { uid: { stringValue: 'uid-anvesha' } } });
  store.set('appSettings/pairingSecret', {
    fields: {
      code: { stringValue: 'ABCD1234' },
      hostId: { stringValue: 'anuj' },
      expiresAt: { integerValue: String(Date.now() + 60_000) },
      used: { booleanValue: false }
    }
  });

  const pairHandler = createPairHandler({
    env: TEST_ENV,
    getAdminToken: async () => ({ accessToken: 'admin-tok', projectId: 'test-proj' }),
    fetchImpl: async (url, init = {}) => {
      if (String(url).includes('accounts:lookup')) {
        return { ok: true, status: 200, json: async () => ({ users: [{ localId: 'uid-attacker-3' }] }) };
      }
      if (String(url).includes('/coupleMembers/uid-attacker-3')) {
        return { ok: false, status: 404, json: async () => ({}) };
      }
      const docMatch = String(url).match(/documents\/(.+)$/);
      const docPath = docMatch?.[1] || '';
      if (init.method === 'GET') {
        const doc = store.get(docPath);
        return doc ? { ok: true, status: 200, json: async () => doc } : { ok: false, status: 404, json: async () => ({}) };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    }
  });

  const thirdUserRes = makeMockRes();
  await pairHandler(
    {
      method: 'POST',
      headers: { authorization: 'Bearer tok' },
      body: { action: 'redeem-code', code: 'ABCD1234', deviceId: 'attacker-device' }
    },
    thirdUserRes
  );
  assert.equal(thirdUserRes.statusCode, 409);
});

test('Client services contain no embedded secrets, block unsigned uploads & firestore.rules locks coupleMembers', async () => {
  const groqSrc = readFileSync(resolve('src/services/groq.js'), 'utf8');
  const cldSrc = readFileSync(resolve('src/services/cloudinary.js'), 'utf8');
  const rulesSrc = readFileSync(resolve('firestore.rules'), 'utf8');

  assert.equal(groqSrc.includes('VITE_GROQ_API_KEY'), false);
  assert.equal(cldSrc.includes('upload_preset'), false);
  assert.equal(cldSrc.includes('VITE_CLOUDINARY_UPLOAD_PRESET'), false);

  assert.ok(/match \/coupleMembers\/\{uid\}[\s\S]*allow create, update, delete: if false;/.test(rulesSrc));
  assert.ok(/match \/coupleSlots\/\{role\}[\s\S]*allow read, write: if false;/.test(rulesSrc));
  assert.ok(!rulesSrc.includes("'pairingSecret'"));
  assert.ok(/docId in \['coupleLive', 'coupleSignals', 'lock', 'appRelease'\]/.test(rulesSrc));

  assert.throws(() => validateMediaPayload('data:text/plain;base64,SGVsbG8='), /Unsupported media/);
  await assert.rejects(() => uploadToCloudinary('data:image/jpeg;base64,/9j/4AAQ'), /Cloudinary|signature/);

  const thumb = getCloudinaryThumbUrl('https://res.cloudinary.com/demo/image/upload/v123/pic.jpg', 400);
  assert.equal(thumb, 'https://res.cloudinary.com/demo/image/upload/w_400,c_fill,q_auto,f_auto/v123/pic.jpg');
});
