import { afterEach, describe, expect, it, vi } from 'vitest'
import { activePrecacheName, installPrecache } from '../../public/cache.js'
import { buildPrecache } from '../../scripts/precache.js'

afterEach(() => vi.unstubAllGlobals())

const scope = 'https://camp.example/cockpit-namib/'
const prefix = 'cockpit-namib-'
const oldName = prefix + 'v1'
const newName = prefix + 'v2'

function cachedResponse(path: string, body: string) {
  const types: Record<string, string> = { html: 'text/html', css: 'text/css', js: 'application/javascript' }
  const type = types[path.split('.').pop()!] ?? 'application/octet-stream'
  return new Response(body, { headers: { 'Content-Type': type + '; charset=utf-8' } })
}

function setup(
  files: Record<string, string>,
  oldFiles: Record<string, string>,
  read: (path: string, body: string, cacheName: string) => Response = cachedResponse,
) {
  const { integrity } = buildPrecache(new Map(Object.entries(files)
    .map(([path, body]) => [path, new TextEncoder().encode(body)] as const)))
  const old = new Map(Object.entries(oldFiles))
  const caches = new Map([[oldName, old]])
  const pathOf = (request: Request) => request.url.slice(scope.length)
  const checkQuota = vi.fn((_request: Request) => {})
  const download = vi.fn(async (request: Request) => {
    const path = pathOf(request)
    expect(request.cache).toBe('reload')
    expect(request.integrity).toBe(integrity[path])
    return cachedResponse(path, files[path]!)
  })
  vi.stubGlobal('fetch', download)
  const put = vi.fn(async (target: Map<string, string>, request: Request, response: Response) => {
    checkQuota(request)
    target.set(pathOf(request), await response.text())
  })
  const storage = {
    keys: async () => [...caches.keys()],
    match: async (key: Request | string, options: MultiCacheQueryOptions) => {
      const path = pathOf(new Request(key))
      if (path) expect(options.ignoreVary).toBe(true)
      const body = caches.get(options.cacheName!)?.get(path)
      if (body === undefined) return
      const response = read(path, body, options.cacheName!)
      response.headers.set('ETag', integrity[path])
      return response
    },
    open: async (name: string) => {
      const target = caches.get(name) ?? new Map<string, string>()
      caches.set(name, target)
      return {
        addAll: async (requests: Request[]) => {
          const responses = await Promise.all(requests.map(download))
          const bodies = await Promise.all(responses.map(response => response.text()))
          requests.forEach(request => checkQuota(request))
          requests.forEach((request, i) => target.set(pathOf(request), bodies[i]!))
        },
        put: (key: Request | string, response: Response) => put(target, new Request(key), response),
      }
    },
    delete: async (name: string) => caches.delete(name),
  }
  const install = () => installPrecache(storage as CacheStorage, prefix, 'v2', scope, integrity)
  const published = async () => {
    const name = await activePrecacheName(storage as CacheStorage, newName, scope)
    return Object.fromEntries(caches.get(name)!)
  }
  return { install, integrity, download, put, caches, checkQuota, published }
}

const files = { 'index.html': 'accueil', 'cache.js': 'module' }

describe('Installation du précache', () => {
  it('reprend les corps de même empreinte sans réseau, y compris dans un cache plus ancien', async () => {
    const { install, download, caches } = setup(files, files)
    caches.set(prefix + 'intermediaire', new Map([['index.html', 'périmé']]))
    await install()
    expect(download).not.toHaveBeenCalled()
    expect(Object.fromEntries(caches.get(newName)!)).toEqual(files)
  })

  it('remplace une page issue d’une redirection et exige un téléchargement direct', async () => {
    const { install, download, caches } = setup(files, files, (path, body) => {
      const response = cachedResponse(path, body)
      if (path === 'index.html') vi.spyOn(response, 'redirected', 'get').mockReturnValue(true)
      return response
    })
    await install()
    expect(download.mock.calls.map(([r]) => [r.url, r.redirect])).toEqual([[scope + 'index.html', 'error']])
    expect(Object.fromEntries(caches.get(newName)!)).toEqual(files)
  })

  it('retélécharge le module et la feuille de style servis en texte brut', async () => {
    const assets = { ...files, 'style.css': 'body {}' }
    const { install, download, caches } = setup(assets, assets, (path, body) =>
      new Response(body, { headers: { 'Content-Type': path === 'index.html' ? 'text/html' : 'text/plain' } }))
    await install()
    expect(download.mock.calls.map(([r]) => r.url).sort()).toEqual([scope + 'cache.js', scope + 'style.css'])
    expect(Object.fromEntries(caches.get(newName)!)).toEqual(assets)
  })

  it('essaie le cache suivant après une erreur de lecture et télécharge la seule entrée illisible', async () => {
    const broken = prefix + 'intermediaire'
    const { install, download, caches } = setup(files, { 'index.html': 'accueil' }, (path, body, cacheName) => {
      if (cacheName === broken) throw new DOMException('Lecture impossible', 'UnknownError')
      return cachedResponse(path, body)
    })
    caches.set(broken, new Map(Object.entries(files)))
    await install()
    expect(download.mock.calls.map(([r]) => r.url)).toEqual([scope + 'cache.js'])
    expect(Object.fromEntries(caches.get(newName)!)).toEqual(files)
  })

  it('télécharge le fichier modifié et le fichier absent des caches du cockpit', async () => {
    const { install, download, caches } = setup(files, { 'index.html': 'ancienne page' })
    caches.set('autre-application', new Map(Object.entries(files)))
    await install()
    expect(download.mock.calls.map(([r]) => r.url).sort()).toEqual([scope + 'cache.js', scope + 'index.html'])
    expect(Object.fromEntries(caches.get(newName)!)).toEqual(files)
  })

  it('télécharge un corps altéré malgré un en-tête qui annonce la bonne empreinte', async () => {
    const { install, download, caches } = setup(files, { ...files, 'cache.js': 'altéré' })
    await install()
    expect(download.mock.calls.map(([r]) => r.url)).toEqual([scope + 'cache.js'])
    expect(Object.fromEntries(caches.get(newName)!)).toEqual(files)
  })

  it('télécharge une entrée sans empreinte attendue', async () => {
    const { install, integrity, download } = setup(files, files)
    integrity['index.html'] = ''
    await install()
    expect(download.mock.calls.map(([r]) => r.url)).toEqual([scope + 'index.html'])
  })

  it('conserve une destination déjà complète sans réécriture', async () => {
    const { install, caches, download, put } = setup(files, {})
    caches.set(newName, new Map(Object.entries(files)))
    await install()
    expect(download).not.toHaveBeenCalled()
    expect(put).not.toHaveBeenCalled()
    expect(Object.fromEntries(caches.get(newName)!)).toEqual(files)
  })

  it('répare hors ligne un seul fichier de la même version depuis un ancien cache', async () => {
    const { install, caches, download } = setup(files, { 'cache.js': 'module' })
    caches.set(newName, new Map([['index.html', 'accueil']]))
    download.mockRejectedValue(new Error('hors ligne'))
    await install()
    expect(download).not.toHaveBeenCalled()
    expect(Object.fromEntries(caches.get(newName)!)).toEqual(files)
  })

  it('répare deux fichiers locaux hors ligne lors d’une réinstallation', async () => {
    const assets = { ...files, 'style.css': 'body {}' }
    const { install, caches, download, published } = setup(assets, { 'cache.js': 'module', 'style.css': 'body {}' })
    caches.set(newName, new Map([['index.html', 'accueil']]))
    download.mockRejectedValue(new Error('hors ligne'))

    await install()
    expect(download).not.toHaveBeenCalled()
    expect(await published()).toEqual(assets)
  })

  it('télécharge uniquement la feuille de style absente pendant une réparation mixte', async () => {
    const assets = { ...files, 'style.css': 'body {}' }
    const { install, caches, download, published } = setup(assets, { 'cache.js': 'module' })
    caches.set(newName, new Map([['index.html', 'accueil']]))

    await install()
    expect(download.mock.calls.map(([r]) => r.url)).toEqual([scope + 'style.css'])
    expect(await published()).toEqual(assets)
  })

  it('conserve la destination si le quota bloque la bascule et reprend hors ligne', async () => {
    const assets = { ...files, 'style.css': 'body {}' }
    const { install, caches, download, checkQuota, published } = setup(assets, assets)
    const active = { 'index.html': 'accueil' }
    caches.set(newName, new Map(Object.entries(active)))
    download.mockRejectedValue(new Error('hors ligne'))
    checkQuota.mockImplementation(request => {
      if (request.url === scope) throw new Error('quota')
    })

    await expect(install()).rejects.toThrow('quota')
    expect(await published()).toEqual(active)
    expect([...caches.keys()]).toEqual([oldName, newName])

    checkQuota.mockReset()
    await install()
    expect(await published()).toEqual(assets)
    expect(download).not.toHaveBeenCalled()
  })

  it('refuse un module téléchargé en texte brut et préserve la version précédente', async () => {
    const assets = { ...files, 'style.css': 'body {}' }
    const previous = { ...assets, 'cache.js': 'module v1', 'style.css': 'body { color: red }' }
    const { install, caches, download, published } = setup(assets, previous)
    const active = new Map([['index.html', 'accueil']])
    caches.set(newName, new Map(active))
    download.mockImplementation(async request => {
      if (request.url === scope + 'cache.js') {
        return new Response(assets['cache.js'], { headers: { 'Content-Type': 'text/plain' } })
      }
      return cachedResponse('style.css', assets['style.css'])
    })

    await expect(install()).rejects.toThrow('cache.js')
    expect(await published()).toEqual(Object.fromEntries(active))
    expect(caches.get(newName)).toEqual(active)
    expect(Object.fromEntries(caches.get(oldName)!)).toEqual(previous)
  })

  it('préserve le cache actif si la réinstallation de la même version échoue', async () => {
    const assets = { ...files, 'carte.js': 'carte' }
    const { install, caches, download, published } = setup(assets, {})
    const active = { 'index.html': 'accueil', 'cache.js': 'ancien module' }
    caches.set(newName, new Map(Object.entries(active)))
    download.mockImplementationOnce(download.getMockImplementation()!)
      .mockRejectedValueOnce(new Error('hors ligne'))

    await expect(install()).rejects.toThrow('hors ligne')
    expect(caches.get(newName)).toEqual(new Map(Object.entries(active)))

    await install()
    expect(await published()).toEqual(assets)
    expect(download.mock.calls.map(([r]) => r.url)).not.toContain(scope + 'index.html')
  })

  it('laisse une destination préexistante vide si le quota empêche d’y écrire l’accueil', async () => {
    const { install, caches, checkQuota } = setup(files, { 'index.html': 'accueil' })
    caches.set(newName, new Map())
    checkQuota.mockImplementation(request => {
      if (request.url === scope + 'index.html') throw new Error('quota')
    })
    await expect(install()).rejects.toThrow('quota')
    expect(caches.get(newName)).toEqual(new Map())
    expect(caches.get(oldName)?.get('index.html')).toBe('accueil')
  })

  it.each(['réseau', 'écriture'])('supprime le cache neuf après un échec de %s et permet une reprise', async (cause) => {
    const previous = { 'index.html': 'accueil' }
    const { install, download, put, caches } = setup(files, previous)
    if (cause === 'réseau') download.mockRejectedValueOnce(new Error(cause))
    else put.mockRejectedValueOnce(new Error(cause))
    await expect(install()).rejects.toThrow(cause)
    expect([...caches.keys()]).toEqual([oldName])
    expect(Object.fromEntries(caches.get(oldName)!)).toEqual(previous)
    await install()
    expect(Object.fromEntries(caches.get(newName)!)).toEqual(files)
  })
})
