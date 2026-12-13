// Pauses the browser PWA until Google sign-in and server entitlement checks exist.
const VERSION = '2026.12.13-paused';
const CACHE = 'clipforge-web-' + VERSION;
const SHELL = ['./'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('clipforge-web-') && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== location.origin || !url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) await (await caches.open(CACHE)).put('./', response.clone());
        return response;
      } catch {
        return (await (await caches.open(CACHE)).match('./')) || Response.error();
      }
    })());
    return;
  }

  // Retired engine assets must not be recovered from this service worker's cache.
  event.respondWith(fetch(request, { cache: 'no-store' }));
});
