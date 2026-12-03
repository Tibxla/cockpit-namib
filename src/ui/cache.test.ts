import { describe, expect, it } from 'vitest'
import { cacheKey } from '../../public/cache.js'
import { buildPrecache } from '../../scripts/precache.js'

const scope = 'https://camp.example/cockpit-namib/'

describe('Choix du cache hors ligne', () => {
  it.each(['', '?jour=2#/qg', 'index.html?jour=2'])('retrouve l’accueil pour ./%s', (path) => {
    expect(cacheKey({ url: scope + path, method: 'GET', mode: 'navigate' }, scope)).toBe(scope + 'index.html')
  })
  it.each(['icones/namib.svg', 'manifest.webmanifest', 'autre/index.html'])(
    'conserve la clé de %s ouvert directement', (path) => {
      const url = scope + path
      expect(cacheKey({ url, method: 'GET', mode: 'navigate' }, scope)).toBe(url)
    },
  )
  it('cherche une ressource locale en cache', () => {
    const url = scope + 'assets/app.js'
    expect(cacheKey({ url, method: 'GET', mode: 'cors' }, scope)).toBe(url)
  })
  it.each(['POST', 'PUT', 'DELETE', 'HEAD'])('laisse passer les requêtes %s', (method) => {
    expect(cacheKey({ url: scope, method, mode: 'same-origin' }, scope)).toBeNull()
  })
  it.each(['https://meteo.example', 'https://camp.example:8443', 'http://camp.example'])(
    'laisse passer une autre origine %s', (url) => {
      expect(cacheKey({ url, method: 'GET', mode: 'cors' }, scope)).toBeNull()
    },
  )
})

describe('Version et fichiers du précache', () => {
  const bytes = new TextEncoder().encode('abc')
  const files = new Map(['sw.js', 'index.html', 'assets/app.js', 'icones/namib.svg']
    .map((name) => [name, bytes] as const))

  it('inclut toutes les ressources sauf le worker, avec leur empreinte SHA-256', () => {
    const { integrity } = buildPrecache(files)
    expect(Object.keys(integrity)).toEqual(['assets/app.js', 'icones/namib.svg', 'index.html'])
    expect(integrity['index.html']).toBe('sha256-ungWv48Bz+pBQUDeXa4iI7ADYaOWF3qctBD/YfIAFa0=')
  })
  it('donne le même résultat quel que soit l’ordre des fichiers', () => {
    expect(buildPrecache(new Map([...files].reverse()))).toEqual(buildPrecache(files))
  })
  it.each([...files.keys()])('change la version si seul %s change', (name) => {
    const changed = new Map(files).set(name, new Uint8Array())
    expect(buildPrecache(changed).version).not.toBe(buildPrecache(files).version)
  })
})
