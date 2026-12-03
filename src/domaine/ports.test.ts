import { describe, expect, it } from 'vitest'
import { horlogeFixe, stockageMemoire } from './ports'

describe('Stockage en mémoire', () => {
  it('signale une clé absente', () => {
    expect(stockageMemoire().lire('mission')).toBeNull()
  })
  it.each(['terminé', '', '0', '{"vigilance":false}'])('restitue la valeur %j à l’identique', (valeur) => {
    const stockage = stockageMemoire()
    stockage.ecrire('mission', valeur)
    expect(stockage.lire('mission')).toBe(valeur)
  })
  it('remplace la valeur précédente', () => {
    const stockage = stockageMemoire()
    stockage.ecrire('camp', 'veille')
    stockage.ecrire('camp', 'alerte')
    expect(stockage.lire('camp')).toBe('alerte')
  })
  it('supprime uniquement la clé demandée', () => {
    const stockage = stockageMemoire()
    stockage.ecrire('camp', 'veille')
    stockage.ecrire('mule', 'prête')
    stockage.supprimer('camp')
    expect(stockage.lire('camp')).toBeNull()
    expect(stockage.lire('mule')).toBe('prête')
  })
  it('permet de répéter une suppression', () => {
    const stockage = stockageMemoire()
    stockage.ecrire('mule', 'prête')
    stockage.supprimer('mule')
    stockage.supprimer('mule')
    expect(stockage.lire('mule')).toBeNull()
  })
  it('isole deux instances', () => {
    const stockage = stockageMemoire()
    stockage.ecrire('mission', 'sortie')
    expect(stockageMemoire().lire('mission')).toBeNull()
  })
  it('accepte les clés qui portent le nom d’une propriété JavaScript', () => {
    const stockage = stockageMemoire()
    stockage.ecrire('__proto__', 'camp')
    expect(stockage.lire('__proto__')).toBe('camp')
  })
})

describe('Horloge fixe', () => {
  it.each([0, 1_796_323_872_123])('conserve l’instant %i en millisecondes', (instant) => {
    const horloge = horlogeFixe(instant)
    expect(horloge.maintenant()).toBe(instant)
    expect(horloge.maintenant()).toBe(instant)
  })
})
