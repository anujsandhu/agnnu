const CACHE_NAME = 'iloveyou-app-v6';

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

function deliverNotification(client, target) {
  const channel = new MessageChannel();
  return new Promise((resolve) => {
    const finish = (delivered) => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(delivered);
    };
    const timer = setTimeout(() => finish(false), 800);
    channel.port1.onmessage = () => finish(true);
    try {
      client.postMessage({ type: 'agnnu:notification-action', target }, [channel.port2]);
    } catch {
      channel.port2.close();
      finish(false);
    }
  });
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = event.notification.data || { target: 'connection' };
  event.waitUntil((async () => {
    const scope = self.registration.scope;
    const openWindows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const appWindow = openWindows.find((client) => client.url.startsWith(scope));
    const url = new URL(scope);
    url.searchParams.set('agnnuNotice', JSON.stringify(target));
    if (!appWindow) {
      await self.clients.openWindow(url.href);
      return;
    }
    await appWindow.focus().catch(() => {});
    if (await deliverNotification(appWindow, target)) return;
    await appWindow.navigate(url.href);
  })());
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
        const cached = await caches.match(event.request) || await caches.match(url.pathname);
        return cached || await caches.match(event.request, { ignoreSearch: true }) || caches.match('/index.html');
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
