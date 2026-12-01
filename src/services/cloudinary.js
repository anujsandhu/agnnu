const CLOUD_NAME = (import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
const UPLOAD_PRESET = (import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || '').trim();
const FOLDER = (import.meta.env.VITE_CLOUDINARY_FOLDER || 'anvesha-portraits').trim();

export function isCloudinaryConfigured() {
  return Boolean(CLOUD_NAME && UPLOAD_PRESET);
}

export function getCloudinaryInfo() {
  return {
    configured: isCloudinaryConfigured(),
    cloudName: CLOUD_NAME,
    preset: UPLOAD_PRESET
  };
}

/**
 * Uploads an image File or compressed Data URL / Blob to Cloudinary using an unsigned upload preset.
 */
export async function uploadToCloudinary(fileOrDataUrl) {
  if (!isCloudinaryConfigured()) {
    throw new Error('Cloudinary is not configured in .env');
  }

  const formData = new FormData();
  formData.append('file', fileOrDataUrl);
  formData.append('upload_preset', UPLOAD_PRESET);
  if (FOLDER) {
    formData.append('folder', FOLDER);
  }

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(CLOUD_NAME)}/image/upload`;
  const res = await fetch(endpoint, {
    method: 'POST',
    body: formData
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Cloudinary upload failed (${res.status}): ${text}`);
  }

  const data = await res.json();
  return {
    secureUrl: data.secure_url,
    publicId: data.public_id,
    width: data.width,
    height: data.height
  };
}
