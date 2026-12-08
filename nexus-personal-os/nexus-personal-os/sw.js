/**
 * Nexus Personal OS — Service Worker (Auto-Updating Network-First PWA)
 * - Fetches fresh files from network when online and updates cache automatically.
 * - Falls back to local cache when offline so the app always works.
 * - Bypasses external API calls (e.g., Google Gemini).
 */
const CACHE_NAME = 'nexus-personal-os-cache-v5';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './assets/blackhole-hero.jpg',
  './js/cosmic-bg.js',
  './js/storage.js',
  './js/audio.js',
  './js/module1.js',
  './js/module2.js',
  './js/module3.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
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
        keys.map((key) => (key !== CACHE_NAME ? caches.delete(key) : Promise.resolve()))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Only handle same-origin requests; let external APIs (e.g., Gemini) go straight to network
  if (url.origin !== self.location.origin) return;

  // Network-First strategy: always gets latest updates when online, uses cache when offline
  event.respondWith(
    fetch(req)
      .then((networkRes) => {
        if (networkRes && networkRes.status === 200 && networkRes.type === 'basic') {
          const copy = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return networkRes;
      })
      .catch(() => caches.match(req))
  );
});
