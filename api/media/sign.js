import crypto from 'node:crypto';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;

async function verifyFirebaseToken(authHeader, apiKey) {
  const token = String(authHeader || '').replace(/^Bearer\s+/i, '').trim();
  if (!token || !apiKey) return null;
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: token })
    }
  );
  if (!res.ok) return null;
  const data = await res.json().catch(() => null);
  return data?.users?.[0]?.localId || null;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || process.env.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
  const apiKey = (process.env.CLOUDINARY_API_KEY || '').trim();
  const apiSecret = (process.env.CLOUDINARY_API_SECRET || '').trim();
  const firebaseApiKey = (process.env.FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY || '').trim();
  const folder = (process.env.VITE_CLOUDINARY_FOLDER || 'anvesha-portraits').trim();

  if (!cloudName || !apiKey || !apiSecret) {
    return res.status(503).json({ error: 'Signed media service not configured on server' });
  }

  const uid = await verifyFirebaseToken(req.headers?.authorization, firebaseApiKey);
  if (!uid) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  const { mimeType = 'image/jpeg', bytes = 0, publicId = '' } = req.body || {};
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return res.status(400).json({ error: 'Unsupported media format' });
  }
  if (Number(bytes) > MAX_UPLOAD_BYTES) {
    return res.status(413).json({ error: 'Media exceeds 12MB limit' });
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const params = {
    folder,
    timestamp,
    ...(publicId ? { public_id: String(publicId).replace(/[^a-zA-Z0-9_/-]/g, '').slice(0, 120) } : {})
  };
  const paramString = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');

  const signature = crypto
    .createHash('sha256')
    .update(`${paramString}${apiSecret}`)
    .digest('hex');

  return res.status(200).json({
    cloudName,
    apiKey,
    folder,
    timestamp,
    signature,
    uid
  });
}
