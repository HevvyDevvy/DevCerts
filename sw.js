// DevCerts service worker
// Strategy: cache-first for everything, including the two third-party CDN
// crypto libraries (forge, openpgp). Those are fetched once on first visit,
// cached, and served from cache on every visit after — including offline.
// This matters more here than on a typical PWA: the whole pitch of this tool
// is that private keys never leave the device, and that's a weaker claim if
// it silently re-fetches a script from a third-party CDN on every load.

const CACHE_NAME = 'devcerts-v1';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-512-maskable.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(names.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;

      return fetch(event.request)
        .then((response) => {
          // Only cache successful, cacheable responses (covers same-origin
          // app files and the cross-origin CDN scripts alike; opaque
          // cross-origin responses are still cacheable, just unreadable —
          // that's fine, we only need to replay them, not inspect them).
          if (response && (response.status === 200 || response.type === 'opaque')) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => {
          // Offline and not cached yet — nothing sensible to fall back to
          // for a CDN library, so just let the failure surface.
          return caches.match('./index.html');
        });
    })
  );
});
