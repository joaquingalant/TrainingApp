// Con conexión sirve siempre la última versión publicada.
// Sin conexión, o si la red tarda más de 3 s, usa la copia guardada.
const CACHE = 'trainingapp-v2';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/styles.css',
  'js/app.js', 'js/store.js', 'js/dates.js', 'js/exercises.js', 'data/plan.json',
  'fonts/archivo.woff2', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable.png'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      // Otras webs tuyas en github.io comparten este almacén: solo se tocan las de esta app.
      .then(ks => Promise.all(ks.filter(k => k.startsWith('trainingapp-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;

  const fromNet = fetch(request.url, { cache: 'no-cache' }).then(async res => {
    if (res.ok) (await caches.open(CACHE)).put(request.url, res.clone());
    return res;
  });
  e.waitUntil(fromNet.catch(() => {}));

  e.respondWith((async () => {
    const slow = new Promise(r => setTimeout(r, 3000, null));
    const res = await Promise.race([fromNet.catch(() => null), slow]);
    if (res && res.ok) return res;
    const saved = await (await caches.open(CACHE)).match(request.url, { ignoreSearch: true });
    return saved || res || fromNet;
  })());
});
