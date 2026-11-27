const CACHE_NAME = 'stx-basketball-shell-v60';
const APP_SHELL = [
  '/',
  '/style.css',
  '/motion.js',
  '/stats-config.js',
  '/app.js',
  '/manifest.webmanifest',
  '/assets/basketball-full-color.svg',
  '/assets/basketball-gold.svg',
  '/assets/basketball-stacked-gold.svg'
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('stx-basketball-shell-') && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  const cachedResponse = caches.match(request);
  const refresh = fetch(request).then(async response => {
    if (response.ok) (await caches.open(CACHE_NAME)).put(request, response.clone());
    return response;
  });
  event.waitUntil(refresh.catch(() => {}));
  event.respondWith((async () => {
    const cached = await cachedResponse;
    if (cached) {
      return cached;
    }
    try {
      return await refresh;
    } catch {
      if (request.mode === 'navigate') return (await caches.match('/')) || Response.error();
      return Response.error();
    }
  })());
});
