/* Uslub Al-Umran · offline shell. Pages and code: network first (always fresh), cache as fallback.
   API calls are never cached. */
const CACHE = 'usl-v2';
const SHELL = ['./', 'index.html', 'assets/style.css', 'assets/app.css', 'assets/config.js', 'assets/i18n.js', 'assets/core.js', 'assets/pdf.js', 'assets/app.js', 'assets/brand/mark.svg', 'assets/brand/icon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('usl-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(async () => {
    const hit = await caches.match(e.request, { ignoreSearch: true });
    // only a page falls back to the app page: handing HTML to a stylesheet or script request would break the screen
    return hit || (e.request.mode === 'navigate' && await caches.match('index.html')) || Response.error();
  }));
});
