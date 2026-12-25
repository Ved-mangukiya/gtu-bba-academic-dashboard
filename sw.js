const CACHE_NAME = 'gtu-bba-os-v3';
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
  if (e.request.method !== 'GET' || e.request.url.includes('firebaseio.com')) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(e.request, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
