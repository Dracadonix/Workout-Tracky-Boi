// Fresh files when online, the saved copy when offline.
const PREFIX = 'daybook-';
const CACHE = `${PREFIX}6`;
const FILES = [
  './', 'styles.css', 'manifest.webmanifest',
  'js/app.js', 'js/config.js', 'js/model.js', 'js/store.js', 'js/charts.js', 'js/oura.js', 'js/menu.js',
  'fonts/atkinson-400.woff2', 'fonts/atkinson-600.woff2', 'fonts/atkinson-800.woff2',
  'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('.ics')) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = () => cache.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true });
    // On a weak signal, stop waiting after 3 seconds and use the saved copy.
    const abort = new AbortController();
    const timer = setTimeout(async () => { if (await saved()) abort.abort(); }, 3000);
    try {
      const fresh = await fetch(e.request.url, { cache: 'no-cache', signal: abort.signal });
      if (fresh.ok) await cache.put(e.request.mode === 'navigate' ? './' : e.request, fresh.clone());
      return fresh;
    } catch {
      return (await saved()) || Response.error();
    } finally {
      clearTimeout(timer);
    }
  })());
});
