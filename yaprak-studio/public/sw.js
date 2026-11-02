/* Yaprak service worker: makes the site installable and quick on repeat visits and weak connections.
 *  - pages: network first, the last copy when offline (so a new release is picked up at once)
 *  - /assets/* (hashed build files): cache first, they never change under the same name
 *  - pictures, fonts, icons: served from the cache at once and refreshed in the background
 *  - /api and /files (customer data, generated pictures): never touched */
const VERSION = 'v1'
const PAGES = `yaprak-pages-${VERSION}`
const STATIC = `yaprak-static-${VERSION}`
const MEDIA = `yaprak-media-${VERSION}`
const KEEP = [PAGES, STATIC, MEDIA]
const MEDIA_LIMIT = 160
const STATIC_LIMIT = 220

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(PAGES).then((c) => c.add('/index.html')).catch(() => undefined).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('yaprak-') && !KEEP.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

async function trim(name, limit) {
  const cache = await caches.open(name)
  const keys = await cache.keys()
  for (let i = 0; i < keys.length - limit; i++) await cache.delete(keys[i])
}

async function networkFirstPage(request) {
  const cache = await caches.open(PAGES)
  try {
    const res = await fetch(request)
    if (res.ok) cache.put('/index.html', res.clone())
    return res
  } catch {
    return (await cache.match('/index.html')) || Response.error()
  }
}

async function cacheFirst(request, name, limit) {
  const cache = await caches.open(name)
  const hit = await cache.match(request)
  if (hit) return hit
  const res = await fetch(request)
  if (res.ok && res.type === 'basic') {
    await cache.put(request, res.clone())
    trim(name, limit)
  }
  return res
}

async function staleWhileRevalidate(request, event) {
  const cache = await caches.open(MEDIA)
  const hit = await cache.match(request)
  const refresh = fetch(request).then((res) => {
    if (res.ok && res.type === 'basic') return cache.put(request, res.clone()).then(() => trim(MEDIA, MEDIA_LIMIT)).then(() => res)
    return res
  })
  if (hit) {
    event.waitUntil(refresh.catch(() => undefined))
    return hit
  }
  return refresh
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (/^\/(api|files)(\/|$)/.test(url.pathname)) return
  if (request.headers.has('range')) return

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstPage(request))
  } else if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(request, STATIC, STATIC_LIMIT))
  } else if (/^\/(images|fonts|icons)\//.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(request, event))
  }
})
