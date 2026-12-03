import { getFirebaseIdToken } from './auth.js';

const CLOUD_NAME = (import.meta.env?.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
const FOLDER = (import.meta.env?.VITE_CLOUDINARY_FOLDER || 'anvesha-portraits').trim();

function resolveApiUrl(envVarValue, defaultPath) {
  const explicit = String(envVarValue || '').trim();
  if (explicit) return explicit;
  const isHttpWeb =
    typeof window !== 'undefined' &&
    Boolean(window.location?.protocol?.startsWith('http')) &&
    !window.Capacitor?.isNativePlatform?.();
  return isHttpWeb ? defaultPath : '';
}

const SIGN_ENDPOINT = resolveApiUrl(import.meta.env?.VITE_MEDIA_SIGN_URL, '/api/media/sign');
const DESTROY_ENDPOINT = resolveApiUrl(import.meta.env?.VITE_MEDIA_DESTROY_URL, '/api/media/destroy');

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_MEDIA_BYTES = 12 * 1024 * 1024;

export function isCloudinaryConfigured() {
  return Boolean(CLOUD_NAME && SIGN_ENDPOINT);
}

export function getCloudinaryInfo() {
  return {
    configured: isCloudinaryConfigured(),
    cloudName: CLOUD_NAME,
    signedEndpoint: SIGN_ENDPOINT
  };
}

/**
 * Generates an optimized Cloudinary grid thumbnail URL while keeping original URLs untouched for fullscreen.
 */
export function getCloudinaryThumbUrl(url, width = 420) {
  const raw = String(url || '').trim();
  if (!raw || !raw.includes('res.cloudinary.com') || !raw.includes('/image/upload/')) {
    return raw;
  }
  const [prefix, suffix] = raw.split('/image/upload/');
  if (!suffix || suffix.startsWith('w_')) return raw;
  return `${prefix}/image/upload/w_${Math.max(120, Math.min(900, Number(width) || 420))},c_fill,q_auto,f_auto/${suffix}`;
}

export function getCloudinarySrcSet(url) {
  const raw = String(url || '').trim();
  if (!raw || !raw.includes('res.cloudinary.com') || !raw.includes('/image/upload/')) {
    return undefined;
  }
  return [360, 560, 840]
    .map((w) => `${getCloudinaryThumbUrl(raw, w)} ${w}w`)
    .join(', ');
}

export function inferMediaMeta(fileOrDataUrl) {
  if (typeof fileOrDataUrl === 'string') {
    const match = fileOrDataUrl.match(/^data:([^;]+);base64,/i);
    const mimeType = (match?.[1] || '').toLowerCase();
    const base64Len = Math.max(0, fileOrDataUrl.length - (match?.[0]?.length || 0));
    const bytes = Math.floor((base64Len * 3) / 4);
    return { mimeType, bytes };
  }
  return {
    mimeType: String(fileOrDataUrl?.type || '').toLowerCase(),
    bytes: Number(fileOrDataUrl?.size || 0)
  };
}

export function validateMediaPayload(fileOrDataUrl) {
  if (!fileOrDataUrl) throw new Error('No media selected');
  const { mimeType, bytes } = inferMediaMeta(fileOrDataUrl);
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new Error(`Unsupported media format: ${mimeType || 'unknown'}`);
  }
  if (!Number.isFinite(bytes) || bytes <= 0 || bytes > MAX_MEDIA_BYTES) {
    throw new Error('Media exceeds 12 MB upload limit or is empty');
  }
  return { mimeType, bytes };
}

async function fetchUploadSignature({ mimeType, bytes, publicId }) {
  if (!SIGN_ENDPOINT) return null;
  const token = await getFirebaseIdToken().catch(() => null);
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
 * Validates and uploads an image to Cloudinary strictly via server-signed SHA-256 credentials.
 * Unsigned uploads are permanently disabled.
 */
export async function uploadToCloudinary(fileOrDataUrl, { publicId = '', onProgress = null } = {}) {
  if (!isCloudinaryConfigured()) {
    throw new Error('Signed Cloudinary upload endpoint is not configured');
  }

  const { mimeType, bytes } = validateMediaPayload(fileOrDataUrl);
  onProgress?.(0.12);

  const signed = await fetchUploadSignature({ mimeType, bytes, publicId });
  if (!signed?.signature) {
    throw new Error('Authenticated server upload signature required');
  }

  const targetCloud = signed.cloudName || CLOUD_NAME;
  const formData = new FormData();
  formData.append('file', fileOrDataUrl);
  formData.append('api_key', signed.apiKey);
  formData.append('timestamp', String(signed.timestamp));
  formData.append('signature', signed.signature);
  formData.append('folder', signed.folder || FOLDER);
  if (publicId) formData.append('public_id', publicId);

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
    signed: true
  };
}

/**
 * Requests authenticated server-signed Cloudinary destruction when deleting media.
 */
export async function destroyCloudinaryMedia(publicId) {
  if (!publicId) return { ok: true, skipped: true };
  if (!DESTROY_ENDPOINT) {
    return { ok: false, reason: 'unconfigured' };
  }
  const token = await getFirebaseIdToken().catch(() => null);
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
