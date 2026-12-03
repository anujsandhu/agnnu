import crypto from 'node:crypto';
import { requireAuthorizedCoupleMember } from '../_lib/security.js';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;

export function createSignHandler({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  return async function handler(req, res) {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const cloudName = String(env.CLOUDINARY_CLOUD_NAME || env.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
    const apiKey = String(env.CLOUDINARY_API_KEY || '').trim();
    const apiSecret = String(env.CLOUDINARY_API_SECRET || '').trim();
    const folder = String(env.VITE_CLOUDINARY_FOLDER || 'anvesha-portraits').trim();

    if (!cloudName || !apiKey || !apiSecret) {
      return res.status(503).json({ error: 'Signed media service not configured on server' });
    }

    const member = await requireAuthorizedCoupleMember(req, res, {
      route: 'media-sign',
      maxRequests: 30,
      windowMs: 60_000,
      env,
      fetchImpl
    });
    if (!member) return undefined;

    const { mimeType = '', bytes = 0, publicId = '' } = req.body || {};
    if (!ALLOWED_MIME_TYPES.has(String(mimeType).toLowerCase())) {
      return res.status(400).json({ error: 'Unsupported media format' });
    }
    const byteSize = Number(bytes);
    if (!Number.isFinite(byteSize) || byteSize <= 0 || byteSize > MAX_UPLOAD_BYTES) {
      return res.status(413).json({ error: 'Media exceeds 12MB limit or has invalid size' });
    }

    const safePublicId = String(publicId || '')
      .replace(/[^a-zA-Z0-9_/-]/g, '')
      .slice(0, 120);
    const timestamp = Math.floor(Date.now() / 1000);
    const params = {
      folder,
      timestamp,
      ...(safePublicId ? { public_id: safePublicId } : {})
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
      uid: member.uid,
      role: member.role
    });
  };
}

export default createSignHandler();
