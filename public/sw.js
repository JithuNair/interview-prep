// Measure Lab service worker: caches the Python runtime and packages (versioned, immutable
// URLs) and the app's hashed assets, so the second visit loads Python from disk.
const RUNTIME_CACHE = 'ml-pyodide-v314.0.8';
const ASSET_CACHE = 'ml-assets-v1';
const DATA_CACHE = 'ml-data-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => ![RUNTIME_CACHE, ASSET_CACHE, DATA_CACHE].includes(k)).map((k) => caches.delete(k))),
    ).then(() => self.clients.claim()),
  );
});

async function cacheFirst(cacheName, request) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

async function networkFirst(cacheName, request) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(request, res.clone());
    return res;
  } catch (e) {
    const hit = await cache.match(request);
    if (hit) return hit;
    throw e;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.hostname === 'cdn.jsdelivr.net' && url.pathname.startsWith('/pyodide/')) {
    event.respondWith(cacheFirst(RUNTIME_CACHE, request));
  } else if (url.origin === self.location.origin && url.pathname.includes('/assets/')) {
    event.respondWith(cacheFirst(ASSET_CACHE, request));
  } else if (url.origin === self.location.origin && (url.pathname.includes('/data/') || url.pathname.includes('/content/'))) {
    event.respondWith(networkFirst(DATA_CACHE, request));
  }
});
