// Rete prima, copia locale se manca la connessione: gli aggiornamenti arrivano subito.
const CACHE = 's-tuner-2';
const FILES = ['./', 'index.html', 'style.css', 'icon.svg', 'manifest.webmanifest',
  ...['app', 'audio', 'music', 'particles', 'pitch', 'roll', 'settings', 'skins', 'tuner'].map((n) => `js/${n}.js`)];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
