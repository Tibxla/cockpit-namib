import { describe, expect, it } from 'vitest'
import { fichiersDuBuild, strategieRequete } from '../../public/cache.js'

const origine = 'https://camp.example'
const url = origine + '/cockpit-namib/'

describe('Choix du cache hors ligne', () => {
  it('consulte le réseau pour une navigation', () => {
    expect(strategieRequete({ url, method: 'GET', mode: 'navigate' }, origine)).toBe('reseau')
  })
  it('cherche une ressource locale en cache', () => {
    expect(strategieRequete({ url: url + 'assets/app.js', method: 'GET', mode: 'cors' }, origine)).toBe('cache')
  })
  it.each(['POST', 'PUT', 'DELETE', 'HEAD'])('laisse passer les requêtes %s', (method) => {
    expect(strategieRequete({ url, method, mode: 'same-origin' }, origine)).toBe('ignorer')
  })
  it.each(['https://meteo.example', 'https://camp.example:8443', 'http://camp.example'])(
    'laisse passer une autre origine %s', (url) => {
      expect(strategieRequete({ url, method: 'GET', mode: 'cors' }, origine)).toBe('ignorer')
    },
  )
  it('prépare les scripts, les styles et les ressources partagées dès la première visite', () => {
    expect(fichiersDuBuild({
      accueil: { file: 'app.js', css: ['app.css'], assets: ['camp.svg'] },
      carte: { file: 'carte.js', css: ['app.css'] },
      aide: { file: 'aide.js' },
    })).toEqual(['app.js', 'app.css', 'camp.svg', 'carte.js', 'aide.js'])
  })
})
