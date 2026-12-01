// Funciona sem sinal: guarda o app e as imagens já abertas (cache primeiro para o que é do próprio app,
// rede primeiro para o resto). Mapas de fundo e previsão continuam precisando de internet.
const CACHE = 'agroai-v2'
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', './index.html']))) })
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  const r = e.request
  if (r.method !== 'GET') return
  const proprio = new URL(r.url).origin === self.location.origin
  // a página vem da rede primeiro, senão uma versão nova publicada nunca chega a quem já abriu o app
  const guarda = res => { if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(k => k.put(r, cp)) } return res }
  if (proprio && r.mode === 'navigate') { e.respondWith(fetch(r).then(guarda).catch(() => caches.match(r).then(c => c || caches.match('./index.html')))); return }
  e.respondWith(proprio
    ? caches.match(r).then(c => c || fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(k => k.put(r, cp)) } return res }))
    : fetch(r).then(res => { if (res.ok && /arcgisonline|elevation-tiles/.test(r.url)) { const cp = res.clone(); caches.open(CACHE).then(k => k.put(r, cp)) } return res }).catch(() => caches.match(r)))
})
