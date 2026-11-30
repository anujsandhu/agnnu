const CACHE_NAME = 'iloveyou-app-v1';
const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png',
  './4316140A-7135-4D72-A9FE-65826D973A9C_1_105_c.jpeg',
  './6BC0A6C9-0A2F-4EED-B668-CC75C9598CC9_1_105_c.jpeg',
  './9FA1FFF1-75A8-406F-BD5C-2A57695A122A_1_105_c.jpeg',
  './E3C859BE-38D0-4CAA-8F1E-9C3F960698A3_1_105_c.jpeg',
  './F6CD9F51-7338-4FD8-9527-DC07C913098D_1_105_c.jpeg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Network-first for HTML/JS/CSS so Vercel updates arrive immediately; cache fallback for offline
  const isCode = /\.(html|js|css|webmanifest)$/i.test(url.pathname) || url.pathname === '/';
  if (isCode) {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          return res;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // Cache-first for static portrait images & icons
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});
