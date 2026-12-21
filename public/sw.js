// Outer Picks offline shell service worker.
// Static shell & hashed Expo bundles are cached for fast game-day loads; live data & API requests stay network-only
// so scores, schedules, and leaderboard picks are never served stale from the SW cache.
const CACHE = 'outer-picks-shell-v1';
const SHELL = ['./', './index.html', './manifest.json'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Never cache cross-origin APIs (ESPN, Sleeper) or live data endpoints (/.herenow/data)
  if (url.origin !== self.location.origin || url.pathname.includes('/.herenow/')) return;

  // Navigation requests: network-first with cached shell fallback for offline opens
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('./index.html').then((r) => r || caches.match('./')))
    );
    return;
  }

  // Hashed Expo static assets: cache-first, populate on miss
  if (url.pathname.includes('/_expo/static/') || url.pathname.endsWith('/manifest.json')) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      }))
    );
  }
});
