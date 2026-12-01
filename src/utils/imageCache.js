const DB_NAME = 'living_portrait_cache_v1';
const STORE_NAME = 'portraits';
const LS_FALLBACK_KEY = 'living_portrait_cache_fallback_v1';

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (/^https?:\/\//i.test(src)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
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

export async function compressImageForCache(file, { maxDim = 1600, quality = 0.9 } = {}) {
  const rawUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawUrl);
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const scale = Math.min(1, maxDim / Math.max(iw, ih));
  if (scale >= 1 && rawUrl.length < 700_000) {
    return { src: rawUrl, img };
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
  return { src: compressedUrl, img: compressedImg };
}

function openCacheDb() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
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
