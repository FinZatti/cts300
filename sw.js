// Copia offline della pagina. Con la rete si usa sempre la versione più recente;
// senza rete, o se non risponde entro 3 secondi, si apre l'ultima salvata.
const CACHE = 'cts300-offline-v1';
const PAGE = new URL('./', self.location).href;

async function update() {
  const response = await fetch(PAGE, { cache: 'no-cache' });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  await (await caches.open(CACHE)).put(PAGE, response.clone());
  return response;
}

self.addEventListener('install', event => event.waitUntil(update().then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  const page = url.origin + url.pathname.replace(/index\.html$/, '');
  if (event.request.mode !== 'navigate' || page !== PAGE) return;
  const fresh = update();
  event.waitUntil(fresh.catch(() => {}));
  event.respondWith((async () => {
    const saved = await (await caches.open(CACHE)).match(PAGE);
    if (!saved) return fresh;
    const timeout = new Promise(resolve => setTimeout(resolve, 3000, saved));
    return Promise.race([fresh.catch(() => saved), timeout]);
  })());
});
