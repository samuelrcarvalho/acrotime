// Só cuida da falta de conexão. Nada do jogo é guardado, para uma versão velha nunca ficar no caminho.

const GUARDADO = 'sem-conexao-2'
const PAGINA = '/sem-conexao'

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(GUARDADO).then((c) => c.add(new Request(PAGINA, { cache: 'reload' }))).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((nomes) => Promise.all(nomes.filter((n) => n !== GUARDADO).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()))
})

self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(async () => (await caches.match(PAGINA)) ?? Response.error()))
})
