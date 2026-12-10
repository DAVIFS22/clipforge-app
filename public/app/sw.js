// ClipForge Web — service worker: the interface works offline; each build has its own cache (version below).
const VERSION = '2026.12.10-8f4966';
const CACHE = 'clipforge-web-' + VERSION;
const SHELL = ["./","engine.js?v=2026.12.10-8f4966","whisper-worker.js","manifest.webmanifest","fonts/InterVariable.woff2","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png"];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))));
  // first install: take over right away; updates wait for the page ("Atualizar agora")
  if (!self.registration.active) self.skipWaiting();
});
self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('clipforge-web-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || !url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  // the page: network first (new versions arrive on the next launch), cache when offline
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const r = await fetch(req);
        if (r.ok && url.pathname.replace(/\/$/, '') === new URL(self.registration.scope).pathname.replace(/\/$/, '')) (await caches.open(CACHE)).put('./', r.clone());
        return r;
      } catch {
        const c = await caches.open(CACHE);
        return (await c.match(req, { ignoreSearch: true })) || (await c.match('./')) || Response.error();
      }
    })());
    return;
  }
  // versioned files: cache first
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(req);
    if (hit) return hit;
    const r = await fetch(req);
    if (r.ok && r.type === 'basic') c.put(req, r.clone());
    return r;
  })());
});
