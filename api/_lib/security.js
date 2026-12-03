import crypto from 'node:crypto';

const rateBuckets = new Map();
const MAX_BUCKET_ENTRIES = 500;

export function clearRateLimitBuckets() {
  rateBuckets.clear();
}

export function timingSafeEqualStr(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Fixed-window sliding limiter per UID/route to protect serverless quotas.
 */
export function checkRateLimit(key, { maxRequests = 30, windowMs = 60_000, now = Date.now() } = {}) {
  if (rateBuckets.size > MAX_BUCKET_ENTRIES) {
    for (const [k, rec] of rateBuckets.entries()) {
      if (now > rec.resetAt) rateBuckets.delete(k);
    }
  }
  const existing = rateBuckets.get(key);
  if (!existing || now > existing.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: maxRequests - 1, retryAfterSec: 0 };
  }
  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000))
    };
  }
  existing.count += 1;
  return { allowed: true, remaining: Math.max(0, maxRequests - existing.count), retryAfterSec: 0 };
}

export function extractBearerToken(authHeader) {
  const match = String(authHeader || '').match(/^Bearer\s+([A-Za-z0-9._-]+)$/i);
  return match ? match[1].trim() : null;
}

export async function verifyFirebaseIdToken(authHeader, apiKey, fetchImpl = globalThis.fetch) {
  const idToken = extractBearerToken(authHeader);
  if (!idToken || !apiKey || typeof fetchImpl !== 'function') return null;

  const res = await fetchImpl(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken })
    }
  ).catch(() => null);

  if (!res || !res.ok) return null;
  const data = await res.json().catch(() => null);
  const user = data?.users?.[0];
  if (!user?.localId) return null;
  return {
    uid: user.localId,
    idToken,
    email: user.email || null
  };
}

export function readFirestoreStringField(fields, name) {
  return fields?.[name]?.stringValue || '';
}

export async function verifyCoupleMembership(
  uid,
  bearerToken,
  { projectId, apiKey, fetchImpl = globalThis.fetch } = {}
) {
  if (!uid || !bearerToken || !projectId || typeof fetchImpl !== 'function') {
    return { isMember: false, role: null, deviceId: null };
  }
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/coupleMembers/${encodeURIComponent(uid)}`;
  const headers = { Authorization: `Bearer ${bearerToken}` };
  if (apiKey) headers['X-Goog-Api-Key'] = apiKey;

  const res = await fetchImpl(url, { method: 'GET', headers }).catch(() => null);
  if (!res || !res.ok) {
    return { isMember: false, role: null, deviceId: null };
  }
  const docJson = await res.json().catch(() => null);
  const fields = docJson?.fields;
  if (!fields) return { isMember: false, role: null, deviceId: null };

  const role = readFirestoreStringField(fields, 'role');
  const docUid = readFirestoreStringField(fields, 'uid');
  const deviceId = readFirestoreStringField(fields, 'deviceId');
  const validRole = role === 'anuj' || role === 'anvesha';
  const uidMatch = !docUid || docUid === uid;

  return {
    isMember: Boolean(validRole && uidMatch),
    role: validRole ? role : null,
    deviceId: deviceId || null
  };
}

/**
 * Enforces Firebase ID Token verification, couple membership check, and per-UID rate limits.
 */
export async function requireAuthorizedCoupleMember(
  req,
  res,
  {
    route = 'api',
    maxRequests = 30,
    windowMs = 60_000,
    env = process.env,
    fetchImpl = globalThis.fetch
  } = {}
) {
  const firebaseApiKey = String(env.FIREBASE_API_KEY || env.VITE_FIREBASE_API_KEY || '').trim();
  const projectId = String(env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID || '').trim();

  if (!firebaseApiKey || !projectId) {
    res.status(503).json({ error: 'Firebase verification not configured on server' });
    return null;
  }

  const verified = await verifyFirebaseIdToken(req.headers?.authorization, firebaseApiKey, fetchImpl);
  if (!verified?.uid) {
    res.status(401).json({ error: 'Authentication required' });
    return null;
  }

  const limit = checkRateLimit(`${route}:${verified.uid}`, { maxRequests, windowMs });
  if (!limit.allowed) {
    res.setHeader?.('Retry-After', String(limit.retryAfterSec));
    res.status(429).json({ error: 'Rate limit exceeded' });
    return null;
  }

  const membership = await verifyCoupleMembership(verified.uid, verified.idToken, {
    projectId,
    apiKey: firebaseApiKey,
    fetchImpl
  });

  if (!membership.isMember) {
    res.status(403).json({ error: 'Forbidden: non-couple member access denied' });
    return null;
  }

  return {
    uid: verified.uid,
    idToken: verified.idToken,
    role: membership.role,
    deviceId: membership.deviceId,
    projectId,
    firebaseApiKey
  };
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

/**
 * Mints a short-lived Google OAuth2 access token from Service Account credentials
 * so server-only endpoints (/api/pair) can write locked Firestore collections without SDK bloat.
 */
export async function getGoogleAdminAccessToken({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  let clientEmail = String(env.FIREBASE_CLIENT_EMAIL || '').trim();
  let privateKey = String(env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();
  let projectId = String(env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID || '').trim();

  if ((!clientEmail || !privateKey) && env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    try {
      const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON);
      clientEmail = clientEmail || String(sa.client_email || '').trim();
      privateKey = privateKey || String(sa.private_key || '').replace(/\\n/g, '\n').trim();
      projectId = projectId || String(sa.project_id || '').trim();
    } catch {
      return null;
    }
  }

  if (!clientEmail || !privateKey || !projectId || typeof fetchImpl !== 'function') {
    return null;
  }

  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: clientEmail,
      scope: 'https://www.googleapis.com/auth/datastore',
      aud: 'https://oauth2.googleapis.com/token',
      exp: now + 300,
      iat: now
    })
  );
  const unsigned = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  const signature = signer.sign(privateKey, 'base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  const jwt = `${unsigned}.${signature}`;

  const tokenRes = await fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt
    }).toString()
  }).catch(() => null);

  if (!tokenRes || !tokenRes.ok) return null;
  const json = await tokenRes.json().catch(() => null);
  if (!json?.access_token) return null;
  return { accessToken: json.access_token, projectId };
}
