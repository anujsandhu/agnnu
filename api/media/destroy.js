import crypto from 'node:crypto';
import { requireAuthorizedCoupleMember } from '../_lib/security.js';

export function createDestroyHandler({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  return async function handler(req, res) {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const cloudName = String(env.CLOUDINARY_CLOUD_NAME || env.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
    const apiKey = String(env.CLOUDINARY_API_KEY || '').trim();
    const apiSecret = String(env.CLOUDINARY_API_SECRET || '').trim();

    if (!cloudName || !apiKey || !apiSecret) {
      return res.status(503).json({ error: 'Media deletion signing not configured' });
    }

    const member = await requireAuthorizedCoupleMember(req, res, {
      route: 'media-destroy',
      maxRequests: 20,
      windowMs: 60_000,
      env,
      fetchImpl
    });
    if (!member) return undefined;

    const publicId = String(req.body?.publicId || '').trim();
    if (!publicId || !/^[a-zA-Z0-9_/-]{3,180}$/.test(publicId)) {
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

    const upstream = await fetchImpl(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/destroy`,
      {
        method: 'POST',
        body
      }
    );
    const json = await upstream.json().catch(() => ({}));
    return res.status(upstream.ok ? 200 : 502).json({ ok: upstream.ok, result: json.result || 'unknown' });
  };
}

export default createDestroyHandler();
