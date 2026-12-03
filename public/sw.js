import { cacheKey, installPrecache } from './cache.js'

// Le build inscrit la version et les empreintes des fichiers en tête du worker publié.
const prefix = 'cockpit-namib-'
const cacheName = prefix + build.version
const scope = self.registration.scope

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    await installPrecache(caches, prefix, build.version, scope, build.integrity)
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys()
    await Promise.all(names.filter((name) => name.startsWith(prefix) && name !== cacheName)
      .map((name) => caches.delete(name)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const key = cacheKey(event.request, scope)
  if (key === null) return
  event.respondWith((async () => {
    const cache = await caches.open(cacheName)
    // Les fichiers statiques précachés ont une empreinte unique, même si Origin varie.
    return await cache.match(key, { ignoreVary: true }) ?? fetch(event.request)
  })())
})
