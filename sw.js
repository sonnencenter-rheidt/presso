// Offline-Betrieb: liefert nur den leeren Programmcode aus. Kundendaten kommen hier nie vor.
// Bei jeder Änderung an der App die Fassung hochzählen (auch in bogen.js: FASSUNG).
const CACHE = 'presso-1.8.2';
const DATEIEN = ['./', './index.html', './app.css', './app.js', './krypto.js', './kasse.js', './speicher.js', './bogen.js', './pdf.js',
  './logo.svg', './welle.svg', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png', './icon-android-512.png'];

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(DATEIEN.map(d => new Request(d, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('presso-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'uebernehmen') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const suche = e.request.mode === 'navigate' ? './index.html' : e.request;
  e.respondWith(caches.open(CACHE).then(c => c.match(suche, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
