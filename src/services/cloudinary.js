import { getFirebaseIdToken } from './auth.js';

const CLOUD_NAME = (import.meta.env?.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
const UPLOAD_PRESET = (import.meta.env?.VITE_CLOUDINARY_UPLOAD_PRESET || '').trim();
const FOLDER = (import.meta.env?.VITE_CLOUDINARY_FOLDER || 'anvesha-portraits').trim();
const SIGN_ENDPOINT = (import.meta.env?.VITE_MEDIA_SIGN_URL || '/api/media/sign').trim();
const DESTROY_ENDPOINT = (import.meta.env?.VITE_MEDIA_DESTROY_URL || '/api/media/destroy').trim();

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_MEDIA_BYTES = 12 * 1024 * 1024;

export function isCloudinaryConfigured() {
  return Boolean(CLOUD_NAME && (UPLOAD_PRESET || SIGN_ENDPOINT));
}

export function getCloudinaryInfo() {
  return {
    configured: isCloudinaryConfigured(),
    cloudName: CLOUD_NAME,
    signedEndpoint: SIGN_ENDPOINT
  };
}

export function inferMediaMeta(fileOrDataUrl) {
  if (typeof fileOrDataUrl === 'string') {
    const match = fileOrDataUrl.match(/^data:([^;]+);base64,/i);
    const mimeType = (match?.[1] || 'image/jpeg').toLowerCase();
    const base64Len = Math.max(0, fileOrDataUrl.length - (match?.[0]?.length || 0));
    const bytes = Math.floor((base64Len * 3) / 4);
    return { mimeType, bytes };
  }
  return {
    mimeType: String(fileOrDataUrl?.type || 'image/jpeg').toLowerCase(),
    bytes: Number(fileOrDataUrl?.size || 0)
  };
}

export function validateMediaPayload(fileOrDataUrl) {
  if (!fileOrDataUrl) throw new Error('No media selected');
  const { mimeType, bytes } = inferMediaMeta(fileOrDataUrl);
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new Error(`Unsupported media format: ${mimeType}`);
  }
  if (bytes > MAX_MEDIA_BYTES) {
    throw new Error('Media exceeds 12 MB upload limit');
  }
  return { mimeType, bytes };
}

async function fetchUploadSignature({ mimeType, bytes, publicId }) {
  if (typeof window === 'undefined' || !window.location?.protocol?.startsWith('http')) {
    return null;
  }
  const token = await getFirebaseIdToken();
  if (!token) return null;

  try {
    const res = await fetch(SIGN_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ mimeType, bytes, publicId })
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.signature || !data?.apiKey || !data?.timestamp) return null;
    return data;
  } catch {
    return null;
  }
}

/**
 * Validates and uploads an image to Cloudinary using authenticated server-signed
 * parameters when available (falling back cleanly to configured preset only on static web/native builds).
 */
export async function uploadToCloudinary(fileOrDataUrl, { publicId = '', onProgress = null } = {}) {
  if (!isCloudinaryConfigured()) {
    throw new Error('Cloudinary is not configured in .env');
  }

  const { mimeType, bytes } = validateMediaPayload(fileOrDataUrl);
  onProgress?.(0.12);

  const signed = await fetchUploadSignature({ mimeType, bytes, publicId });
  const targetCloud = signed?.cloudName || CLOUD_NAME;
  const formData = new FormData();
  formData.append('file', fileOrDataUrl);

  if (signed?.signature) {
    formData.append('api_key', signed.apiKey);
    formData.append('timestamp', String(signed.timestamp));
    formData.append('signature', signed.signature);
    formData.append('folder', signed.folder || FOLDER);
    if (publicId) formData.append('public_id', publicId);
  } else if (UPLOAD_PRESET) {
    formData.append('upload_preset', UPLOAD_PRESET);
    if (FOLDER) formData.append('folder', FOLDER);
  } else {
    throw new Error('Authenticated media signature unavailable');
  }

  onProgress?.(0.35);
  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(targetCloud)}/image/upload`;
  const res = await fetch(endpoint, {
    method: 'POST',
    body: formData
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Cloudinary upload failed (${res.status}): ${text}`);
  }

  const data = await res.json();
  onProgress?.(1);
  return {
    secureUrl: data.secure_url,
    publicId: data.public_id,
    width: data.width,
    height: data.height,
    bytes: data.bytes || bytes,
    signed: Boolean(signed?.signature)
  };
}

/**
 * Requests authenticated server-signed Cloudinary destruction when deleting media.
 */
export async function destroyCloudinaryMedia(publicId) {
  if (!publicId) return { ok: true, skipped: true };
  if (typeof window === 'undefined' || !window.location?.protocol?.startsWith('http')) {
    return { ok: false, skipped: true };
  }
  const token = await getFirebaseIdToken();
  if (!token) return { ok: false, reason: 'unauthenticated' };

  try {
    const res = await fetch(DESTROY_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ publicId })
    });
    if (!res.ok) return { ok: false, status: res.status };
    return await res.json();
  } catch {
    return { ok: false, reason: 'network' };
  }
}
