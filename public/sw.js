/* Cache only audio; never intercept HTML, API responses, or staff traffic. */
const CACHE_NAME = 'nc-music-audio-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  if (event.request.destination !== 'audio') return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(event.request);
    if (cached) return cached;
    try {
      const response = await fetch(event.request);
      if (response.ok || response.type === 'opaque') await cache.put(event.request, response.clone());
      return response;
    } catch (error) {
      const fallback = await cache.match(event.request.url);
      if (fallback) return fallback;
      throw error;
    }
  })());
});
