/* AFTERCARE technician service worker — hand-written, no build step, no dependencies. */
const VERSION = 'v2'
const SHELL_CACHE = `aftercare-shell-${VERSION}`
const DATA_CACHE = `aftercare-data-${VERSION}`
const IMAGE_CACHE = `aftercare-image-${VERSION}`
const STATIC_CACHE = `aftercare-static-${VERSION}`

const SHELL_URLS = [
  '/',
  '/tech',
  '/offline.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-192-maskable.png',
  '/icons/icon-512-maskable.png',
  '/icons/apple-touch-icon.png',
  '/fonts/instrument-sans-latin.woff2',
  '/fonts/instrument-serif-latin.woff2',
  '/fonts/instrument-serif-italic-latin.woff2',
  '/fonts/ibm-plex-mono-400-latin.woff2',
  '/fonts/ibm-plex-mono-500-latin.woff2',
]

/** Cache the built JS/CSS referenced by the shell; without it an offline reload cannot boot. */
async function precacheShell() {
  const cache = await caches.open(SHELL_CACHE)
  await Promise.allSettled(SHELL_URLS.map((url) => cache.add(url)))

  for (const page of ['/tech', '/']) {
    try {
      const response = await fetch(page, { cache: 'reload' })
      if (!response.ok) continue
      const html = await response.text()
      await cache.put(page, new Response(html, { headers: response.headers }))
      const assets = [...html.matchAll(/\/_nuxt\/[A-Za-z0-9._-]+\.(?:js|css|woff2?)/g)].map((match) => match[0])
      await Promise.allSettled([...new Set(assets)].map((asset) => cache.add(asset)))
    } catch {
      // A page that cannot be fetched at install time is cached on first navigation instead.
    }
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(precacheShell())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([SHELL_CACHE, DATA_CACHE, IMAGE_CACHE, STATIC_CACHE])
      const names = await caches.keys()
      await Promise.all(names.filter((name) => !keep.has(name)).map((name) => caches.delete(name)))
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
})

self.addEventListener('sync', (event) => {
  if (event.tag !== 'aftercare-sync') return
  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of clients) {
        client.postMessage({ type: 'AFTERCARE_SYNC' })
      }
    })(),
  )
})

function isApi(url) {
  return url.origin === self.location.origin && url.pathname.startsWith('/api/v1/')
}

function isCacheableApi(request, url) {
  const isMe = url.pathname === '/api/v1/auth/me'
  return (
    request.method === 'GET' &&
    isApi(url) &&
    (isMe || !url.pathname.startsWith('/api/v1/auth/')) &&
    !url.pathname.includes('/pdf-url') &&
    !url.pathname.includes('/download-url')
  )
}

async function networkFirstApi(request, url) {
  const cache = await caches.open(DATA_CACHE)
  try {
    const response = await fetch(request)
    if (response.ok && isCacheableApi(request, url)) {
      await cache.put(request, response.clone())
    }
    if (response.status === 401 || response.status === 403) {
      await cache.delete(request)
    }
    return response
  } catch {
    const cached = await cache.match(request)
    if (cached) return cached
    return new Response(
      JSON.stringify({
        error: {
          code: 'OFFLINE',
          message: 'This device is offline and no saved copy exists for this request.',
        },
      }),
      { status: 503, headers: { 'content-type': 'application/json' } },
    )
  }
}

async function navigationFirst(request) {
  try {
    const response = await fetch(request)
    if (response.ok) {
      const cache = await caches.open(SHELL_CACHE)
      await cache.put(request, response.clone())
    }
    return response
  } catch {
    const cache = await caches.open(SHELL_CACHE)
    return (
      (await cache.match(request)) ||
      (await cache.match('/tech')) ||
      (await cache.match('/')) ||
      (await cache.match('/offline.html')) ||
      new Response('Offline', { status: 503, headers: { 'content-type': 'text/plain' } })
    )
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName)
  const cached = await cache.match(request)
  if (cached) return cached
  const response = await fetch(request)
  if (response.ok) await cache.put(request, response.clone())
  return response
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)

  // Signing out must not leave a cached session that an offline reload would accept.
  if (request.method === 'POST' && url.origin === self.location.origin && url.pathname === '/api/v1/auth/logout') {
    event.respondWith(
      (async () => {
        const response = await fetch(request)
        if (response.ok) {
          const cache = await caches.open(DATA_CACHE)
          await cache.delete('/api/v1/auth/me')
        }
        return response
      })(),
    )
    return
  }

  if (request.method !== 'GET') return

  if (request.mode === 'navigate') {
    event.respondWith(navigationFirst(request))
    return
  }

  if (isApi(url)) {
    event.respondWith(networkFirstApi(request, url))
    return
  }

  if (url.origin !== self.location.origin) return

  if (request.destination === 'image' || url.pathname.startsWith('/icons/')) {
    event.respondWith(cacheFirst(request, IMAGE_CACHE))
    return
  }

  if (url.pathname.startsWith('/_nuxt/') || url.pathname.startsWith('/fonts/')) {
    event.respondWith(cacheFirst(request, STATIC_CACHE))
  }
})
