// Mes DVD — fonctionnement hors ligne. Réseau d'abord (mises à jour immédiates), copie locale si hors ligne.
const VERSION = 'mes-dvd-v6';
const FICHIERS = ['./', 'index.html', 'store.js', 'catalogue.js', 'manifest.webmanifest', 'icon2-192.png', 'icon2-512.png', 'marcellus.woff2', 'jost-400.woff2', 'jost-500.woff2', 'jost-600.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FICHIERS.map(f => new Request(f, {cache: 'reload'}))))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('mes-dvd-') && n !== VERSION).map(n => caches.delete(n))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(new URL('./', self.registration.scope).pathname)) return; // Google, Drive, Ma Cave et Mon négoce : jamais touchés
  const req = e.request.mode === 'navigate' ? new Request(e.request.url, {cache: 'no-cache'}) : new Request(e.request, {cache: 'no-cache'});
  e.respondWith(fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(VERSION).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match('index.html'))));
});
