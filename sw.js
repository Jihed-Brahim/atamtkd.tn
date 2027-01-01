/* ATAM offline cache. Raise VERSION to wipe old copies. */
const VERSION = 'atam-v1';
const CORE = ['./', 'config.js'];
const LIBS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION)
    .then(c => Promise.allSettled(CORE.map(u => c.add(u))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('atam-') && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function save(req, res) {
  if (res.ok || res.type === 'opaque') {
    const cache = await caches.open(VERSION);
    await cache.put(req, res.clone());
    const keys = await cache.keys();
    if (keys.length > 80) await cache.delete(keys[CORE.length]);
  }
  return res;
}

/* Pages and config: newest version first, saved copy when offline */
const networkFirst = req => fetch(req)
  .then(res => save(req, res).catch(() => res))
  .catch(async () => (await caches.match(req)) || (req.mode === 'navigate' && await caches.match('./')) || Response.error());

/* Images, fonts, libraries: saved copy first */
const cacheFirst = async req => (await caches.match(req)) ||
  fetch(req).then(res => save(req, res).catch(() => res));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  const own = url.origin === location.origin;
  if (req.mode === 'navigate' || (own && /\.(html|js|css)$/.test(url.pathname))) e.respondWith(networkFirst(req));
  else if (LIBS.includes(url.hostname) || (own && req.destination === 'image') ||
           url.pathname.includes('/storage/v1/object/public/')) e.respondWith(cacheFirst(req));
  /* everything else, including the database and sign-in, goes straight to the network */
});
