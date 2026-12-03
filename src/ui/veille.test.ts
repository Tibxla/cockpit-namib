import { afterEach, describe, expect, it, vi } from 'vitest'
import { stockage } from './navigateur'
import { CLE_VEILLE, lireDebutVeille } from './veille'

afterEach(() => {
  vi.restoreAllMocks()
  stockage.supprimer(CLE_VEILLE)
  lireDebutVeille()
})

describe('lecture du début de veille par le QG', () => {
  it('réutilise le dernier décodage et détecte tout changement du texte brut', () => {
    const decoder = vi.spyOn(JSON, 'parse')
    for (const [texte, debut, decodages] of [
      ['{"debut":0}', 0, 1],
      ['{"debut":0}', 0, 1],
      ['{ "debut": 0 }', 0, 2],
      ['{"debut":42}', 42, 3],
      ['{"debut":0}', 0, 4],
    ] as const) {
      stockage.ecrire(CLE_VEILLE, texte)
      expect(lireDebutVeille()).toBe(debut)
      expect(decoder).toHaveBeenCalledTimes(decodages)
    }
  })

  it('renvoie null après une suppression et décode la sauvegarde restaurée', () => {
    const decoder = vi.spyOn(JSON, 'parse')
    const texte = '{"debut":123}'
    stockage.ecrire(CLE_VEILLE, texte)
    expect(lireDebutVeille()).toBe(123)
    stockage.supprimer(CLE_VEILLE)
    expect(lireDebutVeille()).toBeNull()
    expect(decoder).toHaveBeenCalledTimes(1)
    stockage.ecrire(CLE_VEILLE, texte)
    expect(lireDebutVeille()).toBe(123)
    expect(decoder).toHaveBeenCalledTimes(2)
  })

  it.each(['{', '', 'null', '{}', '{"debut":"5"}', '{"debut":1e999}'])(
    'renvoie null pour %j et mémorise ce résultat jusqu’au texte suivant', texte => {
      stockage.ecrire(CLE_VEILLE, '{"debut":7}')
      expect(lireDebutVeille()).toBe(7)
      const decoder = vi.spyOn(JSON, 'parse')
      stockage.ecrire(CLE_VEILLE, texte)
      expect(lireDebutVeille()).toBeNull()
      expect(lireDebutVeille()).toBeNull()
      expect(decoder).toHaveBeenCalledTimes(1)
      stockage.ecrire(CLE_VEILLE, '{"debut":8}')
      expect(lireDebutVeille()).toBe(8)
    },
  )

  it('renvoie null si le stockage lève une erreur et le relit dès l’appel suivant', () => {
    stockage.ecrire(CLE_VEILLE, '{"debut":12}')
    expect(lireDebutVeille()).toBe(12)
    vi.spyOn(stockage, 'lire').mockImplementationOnce(() => { throw new Error('Lecture refusée') })
    expect(lireDebutVeille()).toBeNull()
    expect(lireDebutVeille()).toBe(12)
  })
})
