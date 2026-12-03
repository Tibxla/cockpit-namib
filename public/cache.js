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

/** @param {Response} response @param {string} integrity */
async function canReuse(response, integrity) {
  if (!response.ok || !integrity) return false
  try {
    return await matchesIntegrity(await response.clone().arrayBuffer(), integrity)
  } catch {
    // Un corps illisible se récupère sur le réseau comme un fichier manquant.
    return false
  }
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
    const request = new Request(new URL(path, scope), { cache: 'reload', integrity: hash })
    for (const source of sources) {
      const response = await storage.match(request, { cacheName: source, ignoreVary: true })
      if (response && await canReuse(response, hash)) return { request, response, source }
    }
    return { request }
  }))
  if (existing && entries.every(entry => entry.source === name)) return

  const cache = await storage.open(name)
  try {
    // addAll vérifie le SRI et écrit tous les téléchargements en une transaction.
    const downloads = entries.filter(entry => !entry.response).map(entry => entry.request)
    if (downloads.length) await cache.addAll(downloads)
    for (const { request, response, source } of entries) {
      if (response && source !== name) await cache.put(request, response)
    }
  } catch (error) {
    // Cela nettoie aussi une destination incomplète laissée par un essai interrompu.
    await storage.delete(name)
    throw error
  }
}
