// Network first, so updates arrive straight away; the saved copy is for a gym with no signal.
const CACHE = 'joshgym-2';
const FILES = ['./', 'styles.css', 'manifest.webmanifest', 'icon.svg', 'icon.png', 'js/vendor/zxing.min.js',
  ...['app', 'calc', 'store', 'foods', 'charts', 'state', 'ui', 'picker', 'lookup', 'rest', 'views/today', 'views/meals', 'views/workouts', 'views/progress', 'views/profile'].map(f => `js/${f}.js`)];
const FONTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('joshgym-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const { host, origin } = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const keep = r => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); } return r; };
  if (FONTS.includes(host)) e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(keep)));
  else if (origin === location.origin) {
    e.respondWith(fetch(e.request).then(keep).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
  }
});
