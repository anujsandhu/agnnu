import { recordImageCacheEvent } from './monitoring.js';

const DB_NAME = 'living_portrait_cache_v1';
const DB_VERSION = 2;
const STORE_NAME = 'portraits';
const MEDIA_STORE_NAME = 'mediaBlobs';
const MAX_CACHED_MEDIA = 60;
const MAX_MEMORY_BLOB_URLS = 48;
const LS_FALLBACK_KEY = 'living_portrait_cache_fallback_v1';

const blobUrlCache = new Map();
const inflightMediaCache = new Map();
const inflightMediaReads = new Map();

function setCachedBlobUrl(url, blob) {
  if (!url || !blob) return null;
  const entry = { blob, url: URL.createObjectURL(blob) };
  const prev = blobUrlCache.get(url);
  if (prev) {
    try {
      URL.revokeObjectURL?.(prev.url);
    } catch {
      // Ignore revoke error
    }
    blobUrlCache.delete(url);
  }
  while (blobUrlCache.size >= MAX_MEMORY_BLOB_URLS) {
    const oldestKey = blobUrlCache.keys().next().value;
    const oldestVal = blobUrlCache.get(oldestKey);
    blobUrlCache.delete(oldestKey);
    if (oldestVal) {
      try {
        URL.revokeObjectURL?.(oldestVal.url);
      } catch {
        // Ignore
      }
    }
  }
  blobUrlCache.set(url, entry);
  return entry;
}

export function revokeCachedMediaUrl(url) {
  const existing = blobUrlCache.get(url);
  if (!existing) return;
  blobUrlCache.delete(url);
  try {
    URL.revokeObjectURL?.(existing.url);
  } catch {
    // Ignore
  }
}

export function clearBlobUrlCache() {
  for (const val of blobUrlCache.values()) {
    try {
      URL.revokeObjectURL?.(val.url);
    } catch {
      // Ignore
    }
  }
  blobUrlCache.clear();
}

export function getBlobUrlCacheSize() {
  return blobUrlCache.size;
}

function isRemoteHttpUrl(url) {
  return typeof url === 'string' && /^https?:\/\//i.test(url);
}

let cachedDbPromise = null;

function openCacheDb() {
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.reject(new Error('IndexedDB unavailable'));
  }
  if (cachedDbPromise) return cachedDbPromise;
  cachedDbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(MEDIA_STORE_NAME)) {
        db.createObjectStore(MEDIA_STORE_NAME, { keyPath: 'url' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        try { db.close(); } catch {}
        cachedDbPromise = null;
      };
      db.onclose = () => {
        cachedDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      cachedDbPromise = null;
      reject(req.error);
    };
  });
  return cachedDbPromise;
}

async function readCachedMedia(url) {
  if (blobUrlCache.has(url)) {
    const entry = blobUrlCache.get(url);
    blobUrlCache.delete(url);
    blobUrlCache.set(url, entry);
    recordImageCacheEvent({ hit: true });
    return entry;
  }
  if (inflightMediaReads.has(url)) return inflightMediaReads.get(url);

  const read = (async () => {
    try {
      const db = await openCacheDb();
      const record = await new Promise((resolve, reject) => {
        const tx = db.transaction(MEDIA_STORE_NAME, 'readonly');
        const req = tx.objectStore(MEDIA_STORE_NAME).get(url);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
      if (record?.blob) {
        recordImageCacheEvent({ hit: true });
        return blobUrlCache.get(url) || setCachedBlobUrl(url, record.blob);
      }
    } catch {
      // Use the original photo when IndexedDB is unavailable.
    }
    recordImageCacheEvent({ hit: false });
    return null;
  })().finally(() => { inflightMediaReads.delete(url); });
  inflightMediaReads.set(url, read);
  return read;
}

export async function acquireCachedMediaUrl(src) {
  if (!isRemoteHttpUrl(src)) return null;
  const entry = await readCachedMedia(src);
  if (!entry) return null;
  // Each mounted consumer owns its URL. Cache eviction cannot invalidate a displayed image.
  const url = URL.createObjectURL(entry.blob);
  return { url, release: () => URL.revokeObjectURL(url) };
}

export async function cacheRemoteMedia(url, { signal = null } = {}) {
  if (!isRemoteHttpUrl(url)) return url || null;
  if (signal?.aborted) return null;
  if (blobUrlCache.has(url)) {
    recordImageCacheEvent({ hit: true });
    return blobUrlCache.get(url).url;
  }
  if (inflightMediaCache.has(url)) return inflightMediaCache.get(url);

  const task = (async () => {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const existing = await readCachedMedia(url);
    if (existing) return existing.url;
    if (signal?.aborted || (typeof navigator !== 'undefined' && navigator.onLine === false)) return null;

    try {
      const res = await fetch(url, { mode: 'cors', ...(signal ? { signal } : {}) });
      if (!res.ok) return null;
      const blob = await res.blob();
      if (!blob || !blob.size || blob.size > 12 * 1024 * 1024) return null;

      const db = await openCacheDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
        const store = tx.objectStore(MEDIA_STORE_NAME);
        store.put({ url, blob, cachedAt: Date.now() });

        const allReq = store.getAllKeys();
        allReq.onsuccess = () => {
          const keys = allReq.result || [];
          if (keys.length > MAX_CACHED_MEDIA) {
            const getAllReq = store.getAll();
            getAllReq.onsuccess = () => {
              const sorted = (getAllReq.result || []).sort((a, b) => (a.cachedAt || 0) - (b.cachedAt || 0));
              const excess = sorted.length - MAX_CACHED_MEDIA;
              for (let i = 0; i < excess; i++) {
                store.delete(sorted[i].url);
              }
            };
          }
        };

        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      }).catch(() => {});

      const entry = setCachedBlobUrl(url, blob);
      recordImageCacheEvent({
        hit: false,
        durationMs: (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0
      });
      return entry?.url || null;
    } catch {
      return null;
    }
  })().finally(() => { inflightMediaCache.delete(url); });

  inflightMediaCache.set(url, task);
  return task;
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const run = async () => {
      const cached = await acquireCachedMediaUrl(src);
      const resolvedSrc = cached?.url || src;

      const img = new Image();
      if (isRemoteHttpUrl(resolvedSrc)) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => {
        cached?.release();
        if (isRemoteHttpUrl(src) && !blobUrlCache.has(src)) {
          cacheRemoteMedia(src).catch(() => {});
        }
        resolve(img);
      };
      img.onerror = (err) => {
        cached?.release();
        if (resolvedSrc !== src) {
          // Retry original URL if object URL failed
          const fallbackImg = new Image();
          if (isRemoteHttpUrl(src)) fallbackImg.crossOrigin = 'anonymous';
          fallbackImg.onload = () => resolve(fallbackImg);
          fallbackImg.onerror = reject;
          fallbackImg.src = src;
          return;
        }
        reject(err);
      };
      img.src = resolvedSrc;
    };

    run().catch(reject);
  });
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export async function compressImageForCache(
  file,
  { maxDim = 2048, quality = 0.93, preserveOriginalMaxBytes = 8 * 1024 * 1024 } = {}
) {
  // Preserve already-crisp supported uploads (<= maxDim & <= preserveOriginalMaxBytes) without lossy re-encode
  const mime = String(file?.type || '').toLowerCase();
  const supportedDirect = mime === 'image/jpeg' || mime === 'image/png' || mime === 'image/webp';
  if (supportedDirect && file?.size > 0 && file.size <= preserveOriginalMaxBytes && typeof createImageBitmap === 'function') {
    try {
      const probeBitmap = await createImageBitmap(file);
      const iw = probeBitmap.width;
      const ih = probeBitmap.height;
      probeBitmap.close?.();
      if (Math.max(iw, ih) <= maxDim) {
        const directUrl = await readFileAsDataUrl(file);
        const directImg = await loadImage(directUrl);
        return { src: directUrl, img: directImg, width: iw, height: ih, bytes: file.size };
      }
    } catch {
      // Fall through to resize/compress path
    }
  }

  // Prefer zero-copy createImageBitmap + OffscreenCanvas where supported
  if (typeof createImageBitmap === 'function' && typeof OffscreenCanvas !== 'undefined') {
    try {
      const bitmap = await createImageBitmap(file);
      const iw = bitmap.width;
      const ih = bitmap.height;
      const scale = Math.min(1, maxDim / Math.max(iw, ih));
      const cw = Math.max(1, Math.round(iw * scale));
      const ch = Math.max(1, Math.round(ih * scale));
      const off = new OffscreenCanvas(cw, ch);
      const octx = off.getContext('2d');
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = 'high';
      octx.drawImage(bitmap, 0, 0, cw, ch);
      bitmap.close?.();
      const outBlob = await off.convertToBlob({ type: 'image/jpeg', quality });
      const compressedUrl = await readFileAsDataUrl(outBlob);
      const compressedImg = await loadImage(compressedUrl);
      return { src: compressedUrl, img: compressedImg, width: cw, height: ch, bytes: outBlob.size };
    } catch {
      // Fallback to DOM canvas below
    }
  }

  const rawUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawUrl);
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const scale = Math.min(1, maxDim / Math.max(iw, ih));
  if (scale >= 1 && rawUrl.length < 2_400_000) {
    return { src: rawUrl, img, width: iw, height: ih, bytes: file?.size || Math.floor(rawUrl.length * 0.75) };
  }
  const cw = Math.max(1, Math.round(iw * scale));
  const ch = Math.max(1, Math.round(ih * scale));
  const off = document.createElement('canvas');
  off.width = cw;
  off.height = ch;
  const octx = off.getContext('2d');
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(img, 0, 0, cw, ch);
  const compressedUrl = off.toDataURL('image/jpeg', quality);
  const compressedImg = await loadImage(compressedUrl);
  return { src: compressedUrl, img: compressedImg, width: cw, height: ch, bytes: Math.floor(compressedUrl.length * 0.75) };
}

export async function loadCachedPortraits() {
  try {
    const db = await openCacheDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result || []).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)));
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      return JSON.parse(localStorage.getItem(LS_FALLBACK_KEY) || '[]');
    } catch {
      return [];
    }
  }
}

export async function savePortraitToCache(record) {
  try {
    const db = await openCacheDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      const list = JSON.parse(localStorage.getItem(LS_FALLBACK_KEY) || '[]');
      list.push(record);
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(list));
    } catch {
      // Ignore quota errors
    }
  }
}

export async function deletePortraitFromCache(id) {
  try {
    const db = await openCacheDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      const list = JSON.parse(localStorage.getItem(LS_FALLBACK_KEY) || '[]').filter((p) => p.id !== id);
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(list));
    } catch {
      // Ignore storage errors
    }
  }
}
