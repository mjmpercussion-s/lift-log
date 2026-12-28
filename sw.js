// Lets the app open with no signal. Tries the internet first so updates show up right away.
const C = 'liftlog-v3', FILES = ['./', 'index.html', 'app.js', 'exercises.js', 'manifest.webmanifest', 'icon-192.png', 'fonts/BarlowCondensed-500.woff2', 'fonts/BarlowCondensed-600.woff2', 'fonts/BarlowCondensed-700.woff2', 'fonts/CabinSketch-700.woff2', 'fonts/CoveredByYourGrace.woff2'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('liftlog-') && k !== C).map(k => caches.delete(k)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const cached = () => caches.match(e.request, {ignoreSearch: true}).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : undefined));
  const net = fetch(e.request, {cache: 'no-cache'}).then(r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); } return r; });
  net.catch(() => {});
  // Weak gym signal: stop waiting after 2.5 seconds and use the saved copy
  const slow = new Promise(res => setTimeout(res, 2500)).then(cached).then(r => r || net);
  e.respondWith(Promise.race([net.catch(() => cached().then(r => r || Response.error())), slow]));
});
