// Raja Ping Pong's service worker: play without a connection. Network first, so an update (or the
// version button's fresh reload) always comes through when online; the copy kept from the last
// visit is only used when the network fails. Same-site GETs only (never the leaderboard's POSTs).
// Its scope is this folder, but it keeps every file the game's pages load, ../shared/ included.
const CACHE = 'raja-ping-pong-v1';
// The 3D code is loaded on demand, so it isn't in preload.json's list: keep it from the start.
const EXTRA = ['js/scene.js', '../shared/vendor/three.module.min.js', 'icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const urls = new Set(EXTRA.map((u) => new URL(u, self.location).href));
    try {
      // tools/preload.mjs lists every file the page loads (paths from the site's root).
      const list = await (await fetch(new URL('../preload.json', self.location), { cache: 'no-cache' })).json();
      for (const path of list.games?.['raja-ping-pong'] ?? []) urls.add(new URL(`../${path}`, self.location).href);
    } catch { /* offline or moved: the files are kept as they load instead */ }
    await Promise.allSettled([...urls].map((u) => cache.add(u)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('raja-ping-pong-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // The page is kept under its plain address, so ?dari=arked and the like share one copy.
  const key = req.mode === 'navigate' ? `${url.origin}${url.pathname}` : req.url;
  event.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(key, copy)).catch(() => {});
      }
      return res;
    } catch (err) {
      const hit = await caches.match(key);
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const page = await caches.match(new URL('./', self.location).href);
        if (page) return page;
      }
      throw err;
    }
  })());
});
