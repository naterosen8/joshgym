// Network first, so updates arrive straight away; the saved copy is for a gym with no signal.
const CACHE = 'joshgym-1';
const FILES = ['./', 'styles.css', 'manifest.webmanifest', 'icon.svg', 'icon.png', 'js/app.js', 'js/calc.js', 'js/store.js', 'js/foods.js', 'js/charts.js'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
