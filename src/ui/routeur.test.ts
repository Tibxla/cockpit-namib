import { describe, expect, it } from 'vitest'
import { lireRoute } from './routeur'

describe('Navigation par fragment', () => {
  const routes = ['cockpit', 'checklists', 'sortie', 'vigilance', 'qg', 'jury']
  it.each(routes)('ouvre le lien de navigation #/%s', (route) => {
    expect(lireRoute('#/' + route)).toBe(route)
  })
  it.each(routes)('reconnaît le fragment court #%s', (route) => {
    expect(lireRoute('#' + route)).toBe(route)
  })
  it.each(['', '#', '#/', '#/inconnu', '#/sortie/detail', 'qg', '#/QG', '#/constructor', '#/__proto__'])(
    'affiche le cockpit pour le fragment %j', (hash) => {
      expect(lireRoute(hash)).toBe('cockpit')
    },
  )
})
