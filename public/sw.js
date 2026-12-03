import { activePrecacheName, cacheKey, installPrecache, publicationCache } from './cache.js'

// Le build inscrit la version et les empreintes des fichiers en tête du worker publié.
const prefix = 'cockpit-namib-'
const cacheName = prefix + build.version
const scope = self.registration.scope
let activeCache

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    await installPrecache(caches, prefix, build.version, scope, build.integrity)
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const active = await activePrecacheName(caches, cacheName, scope)
    activeCache = await caches.open(active)
    const keep = [active, publicationCache(cacheName)]
    const names = await caches.keys()
    await Promise.all(names.filter((name) => name.startsWith(prefix) && !keep.includes(name))
      .map((name) => caches.delete(name)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const key = cacheKey(event.request, scope)
  if (key === null) return
  event.respondWith((async () => {
    const cache = activeCache ??= await caches.open(await activePrecacheName(caches, cacheName, scope))
    // Les fichiers statiques précachés ont une empreinte unique, même si Origin varie.
    return await cache.match(key, { ignoreVary: true }) ?? fetch(event.request)
  })())
})
