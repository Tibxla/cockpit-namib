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

// Une réparation multiple publie son cache complet par un seul put dans ce cache de référence.
/** @param {string} name */
export function publicationCache(name) {
  return name + '-publication'
}

/** @param {CacheStorage} storage @param {string} name @param {string} scope */
export async function activePrecacheName(storage, name, scope) {
  const pointer = await storage.match(scope, { cacheName: publicationCache(name) })
  if (pointer) {
    const target = await pointer.text()
    if (target.startsWith(name + '-reprise-')) return target
  }
  return name
}

/**
 * @param {CacheStorage} storage @param {string} prefix @param {string} version
 * @param {string} scope @param {Record<string, string>} integrity
 */
export async function installPrecache(storage, prefix, version, scope, integrity) {
  const name = prefix + version
  const active = await activePrecacheName(storage, name, scope)
  const names = await storage.keys()
  const existing = names.includes(active)
  const sources = names.filter(key =>
    key.startsWith(prefix) && key !== active && !key.endsWith('-publication')).reverse()
  if (existing) sources.unshift(active)

  const entries = await Promise.all(Object.entries(integrity).map(async ([path, hash]) => {
    const request = new Request(new URL(path, scope), { cache: 'reload', integrity: hash, redirect: 'error' })
    for (const source of sources) {
      try {
        const response = await storage.match(request, { cacheName: source, ignoreVary: true })
        if (!hash || !response?.ok || response.redirected || !hasUsableType(path, response)) continue
        if (await matchesIntegrity(await response.clone().arrayBuffer(), hash)) {
          return { path, request, response, source }
        }
      } catch {
        // Une entrée illisible laisse sa chance au cache suivant, puis au réseau.
      }
    }
    return { path, request }
  }))

  const repairs = entries.filter(entry => entry.source !== active)
  if (existing && repairs.length === 0) return
  await Promise.all(repairs.filter(entry => !entry.response).map(async entry => {
    // fetch vérifie le SRI et refuse les redirections avant de rendre la réponse.
    const response = await fetch(entry.request)
    if (!response.ok || !hasUsableType(entry.path, response)) {
      throw new Error('Réponse inutilisable pour le précache de ' + entry.path)
    }
    entry.response = response
  }))

  if (existing && repairs.length === 1) {
    const cache = await storage.open(active)
    await cache.put(repairs[0].request, repairs[0].response)
    return
  }

  const publish = existing || active !== name
  const destination = publish ? name + '-reprise-' + crypto.randomUUID() : name
  const cache = await storage.open(destination)
  const publication = publicationCache(name)
  try {
    for (const { request, response } of entries) await cache.put(request, response)
    if (publish) {
      const pointers = await storage.open(publication)
      await pointers.put(scope, new Response(destination))
    }
  } catch (error) {
    await storage.delete(destination)
    if (publish && !names.includes(publication)) await storage.delete(publication)
    throw error
  }
}
