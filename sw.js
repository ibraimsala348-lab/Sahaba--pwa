
"use strict";

/* =========================================
   SAHABA V3
   Service Worker
   ========================================= */

const CACHE_NAME = "sahaba-v3-cache";

const APP_FILES = [
  "./",
  "./index.html",
  "./style.css",
  "./components.css",
  "./responsive.css",
  "./database.js",
  "./helpers.js",
  "./accounting.js",
  "./inventory.js",
  "./transactions.js",
  "./cash.js",
  "./dashboard.js",
  "./pages.js",
  "./backup.js",
  "./app.js",
  "./manifest.webmanifest",
  "./icon.svg"
];

/* Install */

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) {
        return cache.addAll(APP_FILES);
      })
      .then(function () {
        return self.skipWaiting();
      })
  );
});

/* Activate */

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (cacheNames) {
        return Promise.all(
          cacheNames.map(function (cacheName) {
            if (cacheName !== CACHE_NAME) {
              return caches.delete(cacheName);
            }
          })
        );
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

/* Fetch */

self.addEventListener("fetch", function (event) {
  if (event.request.method !== "GET") {
    return;
  }

  const requestURL = new URL(event.request.url);

  if (requestURL.origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    caches.match(event.request)
      .then(function (cachedResponse) {
        if (cachedResponse) {
          return cachedResponse;
        }

        return fetch(event.request)
          .then(function (response) {
            if (
              response &&
              response.status === 200 &&
              response.type === "basic"
            ) {
              const responseClone = response.clone();

              caches.open(CACHE_NAME)
                .then(function (cache) {
                  cache.put(event.request, responseClone);
                });
            }

            return response;
          });
      })
  );
});
