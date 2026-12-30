// Service Worker da loja. O build substitui __VERSION__ e __PRECACHE__ (vite.config.js).
//
// O que NUNCA vai para o cache:
//   * o painel (/admin/) e qualquer página fora da inicial;
//   * outros domínios (Supabase, WhatsApp);
//   * requisições que não sejam GET ou que levem credencial;
//   * respostas marcadas como no-store ou private.
const PREFIX = 'acai-do-morada:';
const CORE = `${PREFIX}core:__VERSION__`;
const MEDIA = `${PREFIX}media:v1`;
const PRECACHE = __PRECACHE__;
const MEDIA_LIMIT = 60;

const scope = new URL(self.registration.scope);
const home = new URL('index.html', scope).href;
const coreUrls = new Set(PRECACHE.map(path => new URL(path, scope).href));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CORE);
    await cache.addAll([...coreUrls].map(url => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // github.io é compartilhado com outros sites da conta: só mexe nos próprios caches.
    for (const name of await caches.keys()) {
      if (name.startsWith(PREFIX) && name !== CORE && name !== MEDIA) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

function canStore(response) {
  return response.ok && response.type === 'basic' && !/no-store|private/i.test(response.headers.get('Cache-Control') ?? '');
}

async function homePage(request) {
  const cache = await caches.open(CORE);
  try {
    const response = await fetch(request, { signal: AbortSignal.timeout(5000) });
    if (response.status < 500) return response;
  } catch { /* sem conexão ou lenta demais: usa a cópia salva */ }
  return (await cache.match(home)) ?? Response.error();
}

async function coreFile(request) {
  return (await (await caches.open(CORE)).match(request.url)) ?? fetch(request);
}

async function mediaFile(event) {
  const cache = await caches.open(MEDIA);
  const saved = await cache.match(event.request);
  const update = fetch(event.request).then(async response => {
    if (canStore(response)) {
      await cache.put(event.request, response.clone());
      const keys = await cache.keys();
      await Promise.all(keys.slice(0, Math.max(0, keys.length - MEDIA_LIMIT)).map(key => cache.delete(key)));
    }
    return response;
  });
  if (!saved) return update;
  event.waitUntil(update.catch(() => {}));
  return saved;
}

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  if (request.headers.has('Authorization') || request.headers.has('apikey') || request.headers.has('Range')) return;
  const path = url.pathname.slice(scope.pathname.length);
  if (/^admin(\/|$)/.test(path)) return;

  if (request.mode === 'navigate') {
    if (path === '' || path === 'index.html') event.respondWith(homePage(request));
  } else if (coreUrls.has(url.href)) {
    event.respondWith(coreFile(request));
  } else if (/^images\/[^/]+\.(webp|png|jpg)$/.test(path) && !url.search) {
    event.respondWith(mediaFile(event));
  }
});
