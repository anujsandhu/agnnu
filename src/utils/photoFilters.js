/**
 * Snapchat-inspired beauty & aesthetic photo filters rendered cleanly in Canvas 2D
 * for both live camera preview and crisp high-resolution exports.
 */
export const BEAUTY_FILTERS = [
  {
    id: 'natural',
    label: 'Original',
    swatch: 'linear-gradient(135deg, #f3ece9, #d5c7c2)',
    cssFilter: 'none',
    skinSmooth: 0,
    warmTint: '',
    glowAlpha: 0
  },
  {
    id: 'soft_skin',
    label: 'Soft Skin',
    swatch: 'linear-gradient(135deg, #ffe7e0, #f5b9c0)',
    cssFilter: 'brightness(1.05) contrast(0.97) saturate(1.06)',
    skinSmooth: 0.34,
    warmTint: 'rgba(255, 224, 214, 0.08)',
    glowAlpha: 0.07
  },
  {
    id: 'glow',
    label: 'Snap Glow',
    swatch: 'linear-gradient(135deg, #fff1dc, #f6b2be)',
    cssFilter: 'brightness(1.08) contrast(1.02) saturate(1.12)',
    skinSmooth: 0.3,
    warmTint: 'rgba(255, 234, 212, 0.1)',
    glowAlpha: 0.12
  },
  {
    id: 'peach',
    label: 'Peach Blush',
    swatch: 'linear-gradient(135deg, #ffd2bc, #f0899d)',
    cssFilter: 'brightness(1.05) contrast(1.01) saturate(1.16) sepia(0.08)',
    skinSmooth: 0.26,
    warmTint: 'rgba(255, 166, 148, 0.13)',
    glowAlpha: 0.08
  },
  {
    id: 'golden',
    label: 'Golden Hour',
    swatch: 'linear-gradient(135deg, #ffe39b, #ea8b5f)',
    cssFilter: 'brightness(1.06) contrast(1.04) saturate(1.18) sepia(0.16)',
    skinSmooth: 0.18,
    warmTint: 'rgba(255, 198, 110, 0.14)',
    glowAlpha: 0.09
  },
  {
    id: 'rosy',
    label: 'Rosy Silk',
    swatch: 'linear-gradient(135deg, #ffd6e8, #c77293)',
    cssFilter: 'brightness(1.04) contrast(1.02) saturate(1.12) hue-rotate(-6deg)',
    skinSmooth: 0.28,
    warmTint: 'rgba(232, 140, 174, 0.11)',
    glowAlpha: 0.08
  },
  {
    id: 'airy',
    label: 'Airy Matte',
    swatch: 'linear-gradient(135deg, #ffffff, #cfc9cf)',
    cssFilter: 'brightness(1.09) contrast(0.92) saturate(0.95)',
    skinSmooth: 0.22,
    warmTint: 'rgba(245, 240, 248, 0.08)',
    glowAlpha: 0.06
  },
  {
    id: 'mono',
    label: 'Noir Crisp',
    swatch: 'linear-gradient(135deg, #d8d4d6, #2b262a)',
    cssFilter: 'grayscale(1) contrast(1.14) brightness(1.03)',
    skinSmooth: 0.14,
    warmTint: '',
    glowAlpha: 0.04
  }
];

export const BEAUTY_INTENSITIES = [
  { id: 'off', label: 'Off', factor: 0 },
  { id: 'soft', label: 'Soft', factor: 0.65 },
  { id: 'beauty', label: 'Glow', factor: 1 },
  { id: 'studio', label: 'Max', factor: 1.35 }
];

export function getBeautyFilterById(filterId = 'natural') {
  return BEAUTY_FILTERS.find((f) => f.id === filterId) || BEAUTY_FILTERS[0];
}

export function getBeautyPreviewStyle(filterId = 'natural', beautyFactor = 1) {
  const preset = getBeautyFilterById(filterId);
  const f = Math.max(0, Number(beautyFactor) || 0);
  const parts = [];
  if (preset.cssFilter && preset.cssFilter !== 'none') {
    parts.push(preset.cssFilter);
  }
  // Extra mild clean luminance lift when user boosts Beauty level on Original
  if (filterId === 'natural' && f > 0.1) {
    parts.push(`brightness(${(1 + 0.03 * Math.min(f, 1.35)).toFixed(3)}) saturate(${(1 + 0.04 * Math.min(f, 1.35)).toFixed(3)})`);
  }
  return {
    filter: parts.length ? parts.join(' ') : 'none',
    tintColor: preset.warmTint || '',
    softnessOpacity: Number(Math.min(0.32, ((preset.skinSmooth || (filterId === 'natural' ? 0.12 : 0)) * f * 0.45)).toFixed(3))
  };
}

/**
 * Renders any image/video source onto an offscreen canvas with the selected Snapchat beauty filter
 * and skin-smoothing glow baked cleanly at high resolution (up to maxDim, JPEG 0.96).
 */
export async function renderStyledPhotoFile(
  source,
  {
    sourceWidth = 0,
    sourceHeight = 0,
    mirror = false,
    filterId = 'natural',
    beautyFactor = 1,
    maxDim = 2560,
    quality = 0.96,
    fileName = `agnnu-${Date.now()}.jpg`
  } = {}
) {
  const iw = sourceWidth || source?.videoWidth || source?.naturalWidth || source?.width || 1920;
  const ih = sourceHeight || source?.videoHeight || source?.naturalHeight || source?.height || 1440;
  const scale = Math.min(1, maxDim / Math.max(iw, ih));
  const w = Math.max(1, Math.round(iw * scale));
  const h = Math.max(1, Math.round(ih * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  const preset = getBeautyFilterById(filterId);
  const effectiveBeauty = Math.max(0, Number(beautyFactor) || 0);
  const smoothStrength = Math.min(
    0.46,
    (preset.skinSmooth > 0 ? preset.skinSmooth : filterId === 'natural' ? 0.14 : 0) * effectiveBeauty
  );
  const previewSpec = getBeautyPreviewStyle(filterId, beautyFactor);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (mirror) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  if (previewSpec.filter && previewSpec.filter !== 'none' && 'filter' in ctx) {
    ctx.filter = previewSpec.filter;
  }
  ctx.drawImage(source, 0, 0, w, h);
  ctx.restore();

  // Snapchat-style creamy skin smoothing pass: blend subtle blurred midtone radiance back over crisp frame
  if (smoothStrength > 0.02 && 'filter' in ctx) {
    const softCanvas = document.createElement('canvas');
    softCanvas.width = Math.max(1, Math.round(w * 0.5));
    softCanvas.height = Math.max(1, Math.round(h * 0.5));
    const sctx = softCanvas.getContext('2d');
    if (sctx) {
      const blurPx = Math.max(3, Math.round(Math.min(w, h) * 0.0045));
      sctx.filter = `blur(${blurPx}px)`;
      sctx.drawImage(canvas, 0, 0, softCanvas.width, softCanvas.height);

      ctx.save();
      ctx.globalAlpha = smoothStrength;
      ctx.globalCompositeOperation = 'soft-light';
      ctx.drawImage(softCanvas, 0, 0, w, h);
      ctx.globalAlpha = smoothStrength * 0.48;
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(softCanvas, 0, 0, w, h);
      ctx.restore();
    }
  }

  // Luminous soft glow highlight pass
  const glowAlpha = (preset.glowAlpha || 0) * Math.min(1.3, Math.max(0.4, effectiveBeauty));
  if (glowAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = glowAlpha;
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = '#fff5ee';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Warm peach / rosy / golden editorial tint
  if (preset.warmTint) {
    ctx.save();
    ctx.fillStyle = preset.warmTint;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  let blob = await new Promise((resolve) => {
    if (canvas.toBlob) {
      canvas.toBlob((b) => resolve(b), 'image/jpeg', quality);
    } else {
      resolve(null);
    }
  });
  if (!blob) {
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const res = await fetch(dataUrl);
    blob = await res.blob();
  }

  const cleanName = fileName.replace(/\.[^.]+$/, '') + '.jpg';
  const file = new File([blob], cleanName, { type: 'image/jpeg' });
  return {
    file,
    width: w,
    height: h,
    bytes: blob.size,
    filterId: preset.id,
    filterLabel: preset.id === 'natural' && effectiveBeauty === 0 ? '' : preset.label
  };
}

/**
 * Combines live beauty filter presets with manual image adjustment sliders into a CSS filter string.
 */
export function buildEditCssFilter({
  filterId = 'natural',
  beautyFactor = 0.65,
  brightness = 100,
  contrast = 100,
  saturate = 100,
  warmth = 0
} = {}) {
  const parts = [];
  const beautySpec = getBeautyPreviewStyle(filterId, beautyFactor);
  if (beautySpec.filter && beautySpec.filter !== 'none') {
    parts.push(beautySpec.filter);
  }
  const b = Math.max(50, Math.min(160, Number(brightness) || 100));
  const c = Math.max(60, Math.min(160, Number(contrast) || 100));
  const s = Math.max(0, Math.min(180, Number(saturate) || 100));
  const w = Math.max(0, Math.min(60, Number(warmth) || 0));
  if (b !== 100) parts.push(`brightness(${(b / 100).toFixed(3)})`);
  if (c !== 100) parts.push(`contrast(${(c / 100).toFixed(3)})`);
  if (s !== 100) parts.push(`saturate(${(s / 100).toFixed(3)})`);
  if (w > 0) parts.push(`sepia(${(w / 100).toFixed(3)})`);
  return parts.length ? parts.join(' ') : 'none';
}

async function loadImageSourceForCanvas(imageUrl) {
  if (!imageUrl) throw new Error('Image URL missing');
  const isSameOrigin =
    imageUrl.startsWith('data:') ||
    imageUrl.startsWith('blob:') ||
    imageUrl.startsWith('/') ||
    (typeof location !== 'undefined' && imageUrl.startsWith(location.origin));
  if (isSameOrigin) {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Unable to decode local image'));
      img.src = imageUrl;
    });
  }
  const res = await fetch(imageUrl, { mode: 'cors' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Unable to decode remote image'));
      img.src = objUrl;
    });
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

/**
 * Renders an edited image (rotation, flip, brightness/contrast/saturation/warmth, and beauty filter)
 * onto a high-resolution offscreen canvas and returns a JPEG File ready for upload or download.
 */
export async function renderEditedImageFile(
  imageUrl,
  {
    rotationDeg = 0,
    flipH = false,
    brightness = 100,
    contrast = 100,
    saturate = 100,
    warmth = 0,
    filterId = 'natural',
    beautyFactor = 0.65,
    maxDim = 2560,
    quality = 0.96,
    fileName = `agnnu-edit-${Date.now()}.jpg`
  } = {}
) {
  const img = await loadImageSourceForCanvas(imageUrl);
  const srcW = img.naturalWidth || img.width || 1920;
  const srcH = img.naturalHeight || img.height || 1440;
  const normRot = ((Math.round(Number(rotationDeg) || 0) % 360) + 360) % 360;
  const rotatedSwap = normRot === 90 || normRot === 270;

  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const drawW = Math.max(1, Math.round(srcW * scale));
  const drawH = Math.max(1, Math.round(srcH * scale));
  const outW = rotatedSwap ? drawH : drawW;
  const outH = rotatedSwap ? drawW : drawH;

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  const cssFilter = buildEditCssFilter({
    filterId,
    beautyFactor,
    brightness,
    contrast,
    saturate,
    warmth
  });

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(outW / 2, outH / 2);
  if (normRot) ctx.rotate((normRot * Math.PI) / 180);
  if (flipH) ctx.scale(-1, 1);
  if (cssFilter !== 'none' && 'filter' in ctx) {
    ctx.filter = cssFilter;
  }
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  const preset = getBeautyFilterById(filterId);
  if (preset.warmTint) {
    ctx.save();
    ctx.fillStyle = preset.warmTint;
    ctx.fillRect(0, 0, outW, outH);
    ctx.restore();
  }

  let blob = await new Promise((resolve) => {
    if (canvas.toBlob) canvas.toBlob((b) => resolve(b), 'image/jpeg', quality);
    else resolve(null);
  });
  if (!blob) {
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const r = await fetch(dataUrl);
    blob = await r.blob();
  }

  const cleanName = fileName.replace(/\.[^.]+$/, '') + '.jpg';
  const file = new File([blob], cleanName, { type: 'image/jpeg' });
  return {
    file,
    width: outW,
    height: outH,
    bytes: blob.size,
    filterLabel: preset.id === 'natural' ? '' : preset.label
  };
}
