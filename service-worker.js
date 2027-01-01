
/* S3 ServiceBook - Service Worker */

const CACHE_NAME = "s3-servicebook-v11";

const APP_FILES = [
  "./",
  "./index.html",
  "./app.js",
  "./backup.js",
  "./plan.js",
  "./history-import.js",
  "./tracking.js",
  "./manifest.json",
  "./icon-512.png.PNG",
  "./apple-touch-icon.png.PNG"
];

// Instalacja i zapis plików aplikacji
self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(APP_FILES);
    })
  );

  self.skipWaiting();
});

// Aktualizacja pamięci podręcznej
self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys
          .filter(key =>
            key.startsWith("s3-servicebook-") &&
            key !== CACHE_NAME
          )
          .map(key => caches.delete(key))
      );
    })
  );

  self.clients.claim();
});

// Obsługa trybu online i offline
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);

  if (url.origin !== self.location.origin) return;

  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request)
        .then(response => {
          if (response.ok) {
            const copy = response.clone();

            caches.open(CACHE_NAME).then(cache => {
              cache.put("./index.html", copy);
            });
          }

          return response;
        })
        .catch(() => caches.match("./index.html"))
    );

    return;
  }

  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;

      return fetch(event.request).then(response => {
        if (response.ok) {
          const copy = response.clone();

          caches.open(CACHE_NAME).then(cache => {
            cache.put(event.request, copy);
          });
        }

        return response;
      });
    })
  );
});
