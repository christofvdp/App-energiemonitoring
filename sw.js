/*! Energiedagboek - Copyright (c) 2026 Christof Van de Putte. Alle rechten voorbehouden.
    Kopiëren, wijzigen, verspreiden of commercieel gebruik zonder schriftelijke
    toestemming is verboden. Zie LICENSE. */
// Zorgt dat de app ook zonder internet opent.
// Eerst het netwerk (zodat je altijd de nieuwste versie krijgt), anders de bewaarde kopie.
const PREFIX = 'energiedagboek-v';
const CACHE = PREFIX + '11';
const BESTANDEN = ['./', 'index.html', 'style.css', 'app.js', 'kennis.js', 'interpretatie.js', 'vendor/jspdf-2.5.1.umd.min.js', 'vendor/html2canvas-1.4.1.min.js', 'vendor/xlsx-0.18.5.full.min.js', 'manifest.webmanifest', 'img/achtergrond-blad.jpg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BESTANDEN)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    // 'no-cache': altijd bij de server nagaan of er een nieuwere versie is (GitHub Pages laat browsers anders tot 10 minuten een oude kopie gebruiken)
    fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' })
      .then((r) => { const kopie = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, kopie)); return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});
