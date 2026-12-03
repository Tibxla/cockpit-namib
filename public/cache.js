/** @param {Pick<Request, 'method' | 'url' | 'mode'>} request @param {string} scope */
export function cacheKey(request, scope) {
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== new URL(scope).origin) return null
  if (request.mode === 'navigate') {
    url.search = ''
    url.hash = ''
    const home = new URL('index.html', scope).href
    if (url.href === scope || url.href === home) return home
  }
  return request.url
}

/** @param {ArrayBuffer} body @param {string} integrity */
async function matchesIntegrity(body, integrity) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', body))
  return 'sha256-' + btoa(String.fromCharCode(...hash)) === integrity
}

// Types servis pour les ressources statiques du build du cockpit.
const mediaTypes = {
  html: ['text/html'],
  js: ['text/javascript', 'application/javascript'],
  css: ['text/css'],
  svg: ['image/svg+xml'],
  json: ['application/json'],
  webmanifest: ['application/manifest+json', 'application/json'],
}

/** @param {string} path @param {Response} response */
function hasUsableType(path, response) {
  const extension = path.split('.').pop()
  const header = response.headers.get('Content-Type') ?? ''
  const type = header.split(';', 1)[0].trim().toLowerCase()
  return !header.includes(',') && mediaTypes[extension]?.includes(type)
}

/**
 * @param {CacheStorage} storage @param {string} prefix @param {string} version
 * @param {string} scope @param {Record<string, string>} integrity
 */
export async function installPrecache(storage, prefix, version, scope, integrity) {
  const name = prefix + version
  const names = await storage.keys()
  const existing = names.includes(name)
  const sources = names.filter(key => key.startsWith(prefix) && key !== name).reverse()
  if (existing) sources.unshift(name)

  const entries = await Promise.all(Object.entries(integrity).map(async ([path, hash]) => {
    const request = new Request(new URL(path, scope), { cache: 'reload', integrity: hash, redirect: 'error' })
    for (const source of sources) {
      try {
        const response = await storage.match(request, { cacheName: source, ignoreVary: true })
        if (!hash || !response?.ok || response.redirected || !hasUsableType(path, response)) continue
        if (await matchesIntegrity(await response.clone().arrayBuffer(), hash)) return { request, response, source }
      } catch {
        // Une entrée illisible laisse sa chance au cache suivant, puis au réseau.
      }
    }
    return { request }
  }))
  if (existing) {
    const repairs = entries.filter(entry => entry.source !== name)
    if (!repairs.length) return
    // Une seule transaction protège le cache actif, même si le quota est atteint.
    const cache = await storage.open(name)
    const [first] = repairs
    if (repairs.length === 1 && first.response) await cache.put(first.request, first.response)
    else await cache.addAll(repairs.map(entry => entry.request))
    return
  }

  const cache = await storage.open(name)
  try {
    // addAll vérifie le SRI et écrit tous les téléchargements en une transaction.
    const downloads = entries.filter(entry => !entry.response).map(entry => entry.request)
    if (downloads.length) await cache.addAll(downloads)
    for (const { request, response } of entries) {
      if (response) await cache.put(request, response)
    }
  } catch (error) {
    await storage.delete(name)
    throw error
  }
}
