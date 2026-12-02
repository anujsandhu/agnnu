import crypto from 'node:crypto';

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

  if (!cloudName || !apiKey || !apiSecret) {
    return res.status(503).json({ error: 'Media deletion signing not configured' });
  }

  const uid = await verifyFirebaseToken(req.headers?.authorization, firebaseApiKey);
  if (!uid) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  const publicId = String(req.body?.publicId || '').trim();
  if (!publicId || publicId.length > 180) {
    return res.status(400).json({ error: 'Valid publicId required' });
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const signature = crypto
    .createHash('sha256')
    .update(`public_id=${publicId}&timestamp=${timestamp}${apiSecret}`)
    .digest('hex');

  const body = new URLSearchParams({
    public_id: publicId,
    api_key: apiKey,
    timestamp: String(timestamp),
    signature
  });

  const upstream = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/destroy`,
    {
      method: 'POST',
      body
    }
  );
  const json = await upstream.json().catch(() => ({}));
  return res.status(upstream.ok ? 200 : 502).json({ ok: upstream.ok, result: json.result || 'unknown' });
}
