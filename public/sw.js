// RoadSense service worker: lets the installed app open and work with no signal.
// - Pages: network first, the cached copy when offline.
// - App code (/_next/static): cached on first use (file names change with every release).
// - Map tiles you have already seen: kept for offline use (up to 600).
// - /api: always the network. Detections made offline wait in the phone database and upload later.
const VERSION = 'v6'
const PAGES = `rs-pages-${VERSION}`
const STATIC = `rs-static-${VERSION}`
const TILES = 'rs-tiles'
const SHELL = ['/ride', '/map', '/detections', '/tune', '/overtake', '/fixes', '/report', '/mark', '/privacy', '/navigate', '/replay', '/manifest.webmanifest', '/icons/icon-192.png']

// Save every screen and the code it loads, so each one opens offline even if it was never visited.
async function precache() {
  const pages = await caches.open(PAGES)
  const assets = new Set()
  await Promise.all(
    SHELL.map(async (u) => {
      try {
        const res = await fetch(u, { cache: 'no-store' })
        if (!res.ok) return
        const html = await res.clone().text()
        await pages.put(u, res)
        for (const m of html.matchAll(/\/_next\/static\/[^"'\s)\\]+/g)) assets.add(m[0])
      } catch {}
    }),
  )
  const stat = await caches.open(STATIC)
  await Promise.all([...assets].map((a) => stat.add(a).catch(() => {})))
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => ![PAGES, STATIC, TILES].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

async function trim(name, max) {
  const c = await caches.open(name)
  const keys = await c.keys()
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i])
}

async function cacheFirst(req, name, max) {
  const hit = await caches.match(req)
  if (hit) return hit
  const res = await fetch(req)
  if (res.ok || res.type === 'opaque') {
    const c = await caches.open(name)
    await c.put(req, res.clone())
    trim(name, max)
  }
  return res
}

// A free server can take up to a minute to wake up. Wait this long for it, then show the saved page
// (the fresh one still replaces it in the cache when it arrives).
const PAGE_WAIT_MS = 4000

async function savedPage(req) {
  const url = new URL(req.url)
  return (await caches.match(req, { ignoreSearch: true })) || (await caches.match(url.pathname)) || (await caches.match('/ride'))
}

async function networkFirst(req) {
  const network = fetch(req).then(async (res) => {
    if (res.ok) await (await caches.open(PAGES)).put(req, res.clone())
    return res
  })
  network.catch(() => {})
  const saved = await savedPage(req)
  if (!saved) {
    try {
      return await network
    } catch {
      return new Response('RoadSense is offline and this page was not saved yet.', { status: 503, headers: { 'content-type': 'text/plain' } })
    }
  }
  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), PAGE_WAIT_MS))
  try {
    return (await Promise.race([network, timeout])) || saved
  } catch {
    return saved
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.hostname === 'tile.openstreetmap.org') {
    event.respondWith(cacheFirst(req, TILES, 600))
    return
  }
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(cacheFirst(req, STATIC, 300))
    return
  }
  if (req.mode === 'navigate' || req.headers.get('accept')?.includes('text/html')) {
    event.respondWith(networkFirst(req))
    return
  }
  if (/\.(png|svg|jpg|webp|ico|webmanifest)$/.test(url.pathname)) event.respondWith(cacheFirst(req, STATIC, 300))
})
