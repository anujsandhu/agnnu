import crypto from 'node:crypto';
import {
  checkRateLimit,
  getGoogleAdminAccessToken,
  readFirestoreStringField,
  timingSafeEqualStr,
  verifyCoupleMembership,
  verifyFirebaseIdToken
} from './_lib/security.js';

const PAIRING_TTL_MS = 15 * 60 * 1000;

function docUrl(projectId, path) {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/${path}`;
}

async function adminGetDoc(projectId, accessToken, path, fetchImpl) {
  const res = await fetchImpl(docUrl(projectId, path), {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` }
  }).catch(() => null);
  if (!res || res.status === 404) return null;
  if (!res.ok) throw new Error(`Firestore read failed (${res.status})`);
  return await res.json();
}

async function adminSetDoc(projectId, accessToken, path, fields, fetchImpl) {
  const res = await fetchImpl(docUrl(projectId, path), {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ fields })
  });
  if (!res.ok) throw new Error(`Firestore write failed (${res.status})`);
  return await res.json();
}

function normalizeCode(raw = '') {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').trim();
}

function makeServerSecretCode() {
  return crypto.randomBytes(4).toString('hex').toUpperCase();
}

export function createPairHandler({
  env = process.env,
  fetchImpl = globalThis.fetch,
  getAdminToken = () => getGoogleAdminAccessToken({ env, fetchImpl })
} = {}) {
  return async function handler(req, res) {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const firebaseApiKey = String(env.FIREBASE_API_KEY || env.VITE_FIREBASE_API_KEY || '').trim();
    const projectId = String(env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID || '').trim();
    if (!firebaseApiKey || !projectId) {
      return res.status(503).json({ error: 'Pairing service Firebase config missing' });
    }

    const verified = await verifyFirebaseIdToken(req.headers?.authorization, firebaseApiKey, fetchImpl);
    if (!verified?.uid) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const rl = checkRateLimit(`pair:${verified.uid}`, { maxRequests: 10, windowMs: 60_000 });
    if (!rl.allowed) {
      res.setHeader?.('Retry-After', String(rl.retryAfterSec));
      return res.status(429).json({ error: 'Too many pairing attempts. Wait a minute.' });
    }

    const admin = await getAdminToken();
    if (!admin?.accessToken) {
      return res.status(503).json({ error: 'Server pairing Admin credentials not configured' });
    }

    const { action, hostId = 'anuj', deviceId = '', code = '', preferredId = null, bootstrapSecret = '' } = req.body || {};
    const cleanDeviceId = String(deviceId || '').trim().slice(0, 80);
    if (cleanDeviceId.length < 5) {
      return res.status(400).json({ error: 'Valid deviceId required' });
    }

    const existingMembership = await verifyCoupleMembership(verified.uid, verified.idToken, {
      projectId,
      apiKey: firebaseApiKey,
      fetchImpl
    });

    if (action === 'create-code') {
      const targetHost = hostId === 'anvesha' ? 'anvesha' : 'anuj';
      const expectedBootstrap = String(env.COUPLE_BOOTSTRAP_SECRET || '').trim();

      if (!existingMembership.isMember) {
        if (!expectedBootstrap || !timingSafeEqualStr(bootstrapSecret, expectedBootstrap)) {
          return res.status(403).json({ error: 'Only an existing couple member or verified bootstrap secret can create a code' });
        }
        const hostSlot = await adminGetDoc(projectId, admin.accessToken, `coupleSlots/${targetHost}`, fetchImpl);
        const existingUid = readFirestoreStringField(hostSlot?.fields, 'uid');
        if (existingUid && existingUid !== verified.uid) {
          return res.status(409).json({ error: 'Host role is already claimed by another member' });
        }
        await adminSetDoc(
          projectId,
          admin.accessToken,
          `coupleMembers/${verified.uid}`,
          {
            uid: { stringValue: verified.uid },
            role: { stringValue: targetHost },
            deviceId: { stringValue: cleanDeviceId },
            updatedAt: { integerValue: String(Date.now()) }
          },
          fetchImpl
        );
        await adminSetDoc(
          projectId,
          admin.accessToken,
          `coupleSlots/${targetHost}`,
          {
            uid: { stringValue: verified.uid },
            deviceId: { stringValue: cleanDeviceId },
            claimedAt: { integerValue: String(Date.now()) }
          },
          fetchImpl
        );
      }

      const now = Date.now();
      const generatedCode = makeServerSecretCode();
      const ownerRole = existingMembership.role || targetHost;
      await adminSetDoc(
        projectId,
        admin.accessToken,
        'appSettings/pairingSecret',
        {
          code: { stringValue: generatedCode },
          hostId: { stringValue: ownerRole },
          hostUid: { stringValue: verified.uid },
          hostDeviceId: { stringValue: cleanDeviceId },
          createdAt: { integerValue: String(now) },
          expiresAt: { integerValue: String(now + PAIRING_TTL_MS) },
          used: { booleanValue: false }
        },
        fetchImpl
      );

      return res.status(200).json({
        ok: true,
        pairing: {
          code: generatedCode,
          hostId: ownerRole,
          hostDeviceId: cleanDeviceId,
          createdAt: now,
          expiresAt: now + PAIRING_TTL_MS,
          used: false
        }
      });
    }

    if (action === 'redeem-code') {
      const cleanCode = normalizeCode(code);
      if (cleanCode.length < 6) {
        return res.status(400).json({ error: 'Invalid pairing code format' });
      }

      const secretDoc = await adminGetDoc(projectId, admin.accessToken, 'appSettings/pairingSecret', fetchImpl);
      const sf = secretDoc?.fields;
      if (!sf) {
        return res.status(404).json({ error: 'No active pairing code found' });
      }

      const storedCode = normalizeCode(readFirestoreStringField(sf, 'code'));
      const used = Boolean(sf.used?.booleanValue);
      const expiresAt = Number(sf.expiresAt?.integerValue || 0);
      const codeHostId = readFirestoreStringField(sf, 'hostId') === 'anvesha' ? 'anvesha' : 'anuj';

      if (used) {
        return res.status(409).json({ error: 'This pairing code has already been used' });
      }
      if (!expiresAt || Date.now() > expiresAt) {
        return res.status(410).json({ error: 'Pairing code expired' });
      }
      if (!timingSafeEqualStr(cleanCode, storedCode)) {
        return res.status(403).json({ error: 'Pairing code does not match' });
      }

      const [anujSlot, anveshaSlot] = await Promise.all([
        adminGetDoc(projectId, admin.accessToken, 'coupleSlots/anuj', fetchImpl),
        adminGetDoc(projectId, admin.accessToken, 'coupleSlots/anvesha', fetchImpl)
      ]);
      const anujUid = readFirestoreStringField(anujSlot?.fields, 'uid');
      const anveshaUid = readFirestoreStringField(anveshaSlot?.fields, 'uid');

      const requestedRole = preferredId === 'anuj' || preferredId === 'anvesha'
        ? preferredId
        : (codeHostId === 'anuj' ? 'anvesha' : 'anuj');

      // Prevent role hijacking and enforce max 2 unique couple UIDs
      if (existingMembership.isMember && existingMembership.role !== requestedRole) {
        return res.status(403).json({ error: 'Cannot change an already-assigned couple role' });
      }
      const targetSlotUid = requestedRole === 'anuj' ? anujUid : anveshaUid;
      if (targetSlotUid && targetSlotUid !== verified.uid) {
        return res.status(409).json({ error: `Role "${requestedRole}" is already occupied` });
      }
      if (anujUid && anveshaUid && verified.uid !== anujUid && verified.uid !== anveshaUid) {
        return res.status(403).json({ error: 'Maximum of 2 couple members already bound' });
      }

      const now = Date.now();
      await Promise.all([
        adminSetDoc(
          projectId,
          admin.accessToken,
          `coupleMembers/${verified.uid}`,
          {
            uid: { stringValue: verified.uid },
            role: { stringValue: requestedRole },
            deviceId: { stringValue: cleanDeviceId },
            updatedAt: { integerValue: String(now) }
          },
          fetchImpl
        ),
        adminSetDoc(
          projectId,
          admin.accessToken,
          `coupleSlots/${requestedRole}`,
          {
            uid: { stringValue: verified.uid },
            deviceId: { stringValue: cleanDeviceId },
            claimedAt: { integerValue: String(now) }
          },
          fetchImpl
        ),
        adminSetDoc(
          projectId,
          admin.accessToken,
          'appSettings/pairingSecret',
          {
            ...sf,
            used: { booleanValue: true },
            partnerId: { stringValue: requestedRole },
            partnerUid: { stringValue: verified.uid },
            pairedAt: { integerValue: String(now) }
          },
          fetchImpl
        )
      ]);

      return res.status(200).json({
        ok: true,
        assignedId: requestedRole,
        uid: verified.uid,
        pairedAt: now
      });
    }

    return res.status(400).json({ error: 'Unsupported pairing action' });
  };
}

export default createPairHandler();
