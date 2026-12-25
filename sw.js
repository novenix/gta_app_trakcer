const CACHE_NAME = 'gta-vi-dossier-v12';

const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/icon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './src/styles/tokens.css',
  './src/styles/app.css',
  './src/config.js',
  './src/github-api.js',
  './src/csv-parser.js',
  './src/state.js',
  './src/text-enhancers.js',
  './src/briefing-renderer.js',
  './src/ui-render.js',
  './src/ui-modals.js',
  './src/todo-view.js',
  './src/main.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL_ASSETS)),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      ),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Nunca cachear llamadas a la API de GitHub ni peticiones de otros orígenes.
  if (url.origin !== self.location.origin || url.hostname === 'api.github.com') {
    return;
  }

  // Network-First para assets locales: cambios y deploys se ven al instante y offline usa caché.
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request)),
  );
});
