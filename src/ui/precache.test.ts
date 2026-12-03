import { describe, expect, it, vi } from 'vitest'
import { installPrecache } from '../../public/cache.js'
import { buildPrecache } from '../../scripts/precache.js'

const scope = 'https://camp.example/cockpit-namib/'
const prefix = 'cockpit-namib-'
const oldName = prefix + 'v1'
const newName = prefix + 'v2'

function cachedResponse(path: string, body: string) {
  const type = path.endsWith('.html') ? 'text/html' : 'application/javascript'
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
  const download = vi.fn(async (request: Request) => {
    const path = pathOf(request)
    expect(request.cache).toBe('reload')
    expect(request.integrity).toBe(integrity[path])
    return [path, files[path]!] as const
  })
  const put = vi.fn(async (target: Map<string, string>, request: Request, response: Response) => {
    target.set(pathOf(request), await response.text())
  })
  const storage = {
    keys: async () => [...caches.keys()],
    match: async (request: Request, options: MultiCacheQueryOptions) => {
      expect(options.ignoreVary).toBe(true)
      const path = pathOf(request)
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
          const entries = await Promise.all(requests.map(download))
          for (const [path, body] of entries) target.set(path, body)
        },
        put: (request: Request, response: Response) => put(target, request, response),
      }
    },
    delete: async (name: string) => caches.delete(name),
  }
  const install = () => installPrecache(storage as CacheStorage, prefix, 'v2', scope, integrity)
  return { install, integrity, download, put, caches }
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

  it('nettoie une destination incomplète retrouvée après une interruption si la reprise échoue', async () => {
    const { install, caches, put } = setup(files, { 'index.html': 'accueil' })
    caches.set(newName, new Map())
    put.mockRejectedValueOnce(new Error('quota'))
    await expect(install()).rejects.toThrow('quota')
    expect([...caches.keys()]).toEqual([oldName])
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
