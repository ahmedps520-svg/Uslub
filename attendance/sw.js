/* Uslub Al-Umran · offline shell. Pages and code: network first (always fresh), cache as fallback.
   API calls are never cached. */
const CACHE = 'usl-4d704c7';
const SHELL = ['./', 'index.html', 'assets/style.css', 'assets/app.css', 'assets/config.js', 'assets/i18n.js', 'assets/core.js', 'assets/pdf.js', 'assets/app.js', 'assets/brand/mark.svg', 'assets/brand/icon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request).then((r) => r || caches.match('index.html'))));
});
