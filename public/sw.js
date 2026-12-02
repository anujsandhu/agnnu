const CACHE_NAME = 'iloveyou-app-v5';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function fetchAndCache(request) {
  const res = await fetch(request);
  if (res && res.ok) {
    const copy = res.clone();
    caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
  }
  return res;
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept update manifest, service worker script, or Vite dev/HMR endpoints
  if (
    url.pathname === '/version.json' ||
    url.pathname === '/sw.js' ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.startsWith('/@')
  ) {
    return;
  }

  // Immutable hashed Vite bundles (/assets/*) & static media: Cache-First for instant startup
  const isImmutableAsset = url.pathname.startsWith('/assets/');
  const isStaticMedia = /\.(jpeg|jpg|png|webp|svg|woff2)$/i.test(url.pathname);
  if (isImmutableAsset || isStaticMedia) {
    event.respondWith(
      caches.match(event.request).then((cached) => cached || fetchAndCache(event.request))
    );
    return;
  }

  // Navigation / HTML shell: Network-First so new web builds take effect immediately
  // (falls back to cached shell when offline).
  if (event.request.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html') {
    event.respondWith(
      fetchAndCache(event.request).catch(async () => {
        const cached = await caches.match(event.request);
        return cached || caches.match('/index.html');
      })
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkPromise = fetchAndCache(event.request).catch(() => cached);
      return cached || networkPromise;
    })
  );
});
