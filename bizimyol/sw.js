// Bizim Yol: sayfanın kabuğu internet yokken de açılsın. Önce ağ denenir (yeni sürüm hemen gelir), olmazsa saklanan verilir.
const AD = 'bizimyol-kabuk-3';
const KABUK = ['./', 'index.html', 'stil.css', 'app.js', 'kopru.js', 'depo.js', 'harita.js', 'medya.js', 'harita-acik.json', 'harita-koyu.json', 'overpass.ttf', 'simge.svg', 'simge-180.png', 'simge-192.png', 'simge-512.png', 'simge-maske-512.png', 'manifest.webmanifest'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(AD).then(c => c.addAll(KABUK)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(l => Promise.all(l.filter(a => a.startsWith('bizimyol-') && a !== AD).map(a => caches.delete(a)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(new URL('./', location.href).pathname)) return;
  // Sunucuya her seferinde sorulur (değişmediyse kısa bir "aynı" yanıtı gelir): yeni sürüm tarayıcının ara belleğinde beklemez
  e.respondWith(fetch(e.request.url, {cache: 'no-cache', credentials: 'same-origin'}).then(y => {
    if (y.ok) {
      const k = y.clone();
      caches.open(AD).then(c => c.put(e.request, k));
    }
    return y;
  }).catch(() => caches.match(e.request, {ignoreSearch: true}).then(y => y || caches.match('index.html'))));
});
