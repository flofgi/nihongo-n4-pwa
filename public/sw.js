const CACHE_NAME = 'nihongo-n4-v3';
const ASSETS = [
  './',
  './index.html',
  './learn.html',
  './review.html',
  './write.html',
  './library.html',
  './stats.html',
  './settings.html',
  './styles.css',
  './manifest.json',
  './script/common.js',
  './script/home.js',
  './script/learn.js',
  './script/review.js',
  './script/write.js',
  './script/library.js',
  './script/stats.js',
  './script/settings.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Toujours passer par le réseau pour l'API et les requêtes non-GET
  if (event.request.method !== 'GET' || url.pathname.startsWith('/api/')) {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) {
        // Met à jour le cache en arrière-plan
        fetch(event.request)
          .then((res) => {
            if (res && res.ok) {
              caches.open(CACHE_NAME).then((cache) => cache.put(event.request, res.clone()));
            }
          })
          .catch(() => {});
        return cached;
      }

      return fetch(event.request)
        .then((res) => {
          if (res && res.ok && url.origin === self.location.origin) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return res;
        })
        .catch(() => caches.match('./index.html'));
    })
  );
});