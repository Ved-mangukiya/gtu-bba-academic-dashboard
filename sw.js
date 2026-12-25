const CACHE_NAME = 'gtu-bba-os-v4';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './css/variables.css',
  './css/pdf-tracker.css',
  './css/attendance.css',
  './css/native-overhaul.css',
  './js/data.js',
  './js/cloud.js',
  './js/pdf-meta.js',
  './js/pdf-tracker.js',
  './js/marks-hub.js',
  './js/calculator.js',
  './js/attendance.js',
  './js/native-bridge.js',
  './js/app.js',
  './faviconBBA_PDF.png',
  './manifest.json'
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS).catch(() => {})));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.hostname.includes('firebaseio.com') || (url.hostname.includes('googleapis.com') && !url.hostname.includes('fonts.'))) return;

  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          if (res && res.ok) caches.open(CACHE_NAME).then((c) => c.put('./index.html', res.clone())).catch(() => {});
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((cached) => {
      const net = fetch(e.request)
        .then((res) => {
          if (res && res.ok && (res.type === 'basic' || url.hostname.includes('gstatic.com'))) {
            caches.open(CACHE_NAME).then((c) => c.put(e.request, res.clone())).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      return cached || net;
    })
  );
});
