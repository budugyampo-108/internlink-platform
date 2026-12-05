// Service Worker for Student Internship Portal (PWA)
// Security rule: NEVER cache /api/*, auth endpoints, or confidential documents.
//
// IMPORTANT: Next.js development builds use *stable* chunk URLs (e.g.
// /_next/static/chunks/app/company/page.js) whose contents change on every edit.
// A cache-first strategy would serve stale JS and break hydration with
// "Cannot read properties of undefined (reading 'call')". So static assets are
// network-first: we always prefer the fresh file and only fall back to the cache
// when the network is unavailable.
const SHELL_CACHE = 'internship-portal-shell-v2';
const SHELL_ASSETS = [
  '/',
  '/offline',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_ASSETS)).catch(() => undefined),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== SHELL_CACHE).map((k) => caches.delete(k))),
    ),
  );
  self.clients.claim();
});

// Allow the page to trigger an immediate activation of a waiting worker.
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Strictly bypass API routes, document downloads, and auth flows
  if (url.pathname.startsWith('/api/')) return;

  // Navigation requests: network-first, fall back to cached /offline page
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          // Keep the offline shell fresh whenever the home page loads.
          if (res.ok && url.pathname === '/') {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put('/', copy)).catch(() => undefined);
          }
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(SHELL_CACHE);
          return (await cache.match('/offline')) || new Response('Offline — reconnect to access the portal.', { status: 503 });
        }),
    );
    return;
  }

  // Static Next.js build assets & icons: network-first, cache as offline fallback.
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/') || url.pathname === '/manifest.webmanifest') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(req, copy)).catch(() => undefined);
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || Response.error())),
    );
  }
});
