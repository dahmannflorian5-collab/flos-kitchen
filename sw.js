// Offline nutzbar: zuerst Netz, sonst der zuletzt gespeicherte Stand. Fremde Adressen werden nie gespeichert.
const CACHE = 'flos-kitchen-v1';
const BILDER = ['skyr','porridge','ruehrei','pancakes','reispfanne','wraps','nudelsalat','pasta','lachs','curry','blech','risotto','kohl','gulasch'];
const SHELL = ['./', 'index.html', 'style.css', 'config.js', 'supabase.js', 'data.js', 'store.js', 'food.js', 'app.js', 'zxing.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'fonts/bricolage.woff2', 'fonts/figtree.woff2', ...BILDER.map(b => 'img/' + b + '.jpg')];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('flos-kitchen-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (/\.(png|jpg|woff2)$|\/(supabase|zxing)\.js$/.test(u.pathname)) { e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { if (res.ok) { const k = res.clone(); caches.open(CACHE).then(c => c.put(r, k)); } return res; }))); return; }
  e.respondWith(fetch(r, { cache: 'no-cache' }).then(res => {
    if (res.ok) { const k = res.clone(); caches.open(CACHE).then(c => c.put(r, k)); }
    return res;
  }).catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || caches.match('index.html'))));
});
