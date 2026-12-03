import { describe, expect, it } from 'vitest'
import {
  INVENTAIRE_DEMO, SORTIE_DEMO, paquetageRequis, verifierPaquetage,
  type ArticleId, type Inventaire, type Sortie, type StockArticle,
} from './index'

const trip: Sortie = { dureeHeures: 8, difficulte: 'facile', mode: 'à pied', temperatureMax: 30 }
const ready: Inventaire = {
  ...INVENTAIRE_DEMO, radio: { quantite: 1, chargePourcent: 100, autonomiePleineHeures: 12 },
}

function required(id: ArticleId, changes: Partial<Sortie> = {}) {
  return paquetageRequis({ ...trip, ...changes }).find(item => item.id === id)
}

function verify(changes: Inventaire = {}, sortie = trip) {
  return verifierPaquetage(sortie, { ...ready, ...changes })
}

function rechargeableDevices(chargePourcent: number): Inventaire {
  const devices: Partial<Record<ArticleId, StockArticle>> = {}
  for (const id of ['radio', 'satellite', 'gps', 'frontale'] as const) {
    devices[id] = { ...ready[id]!, chargePourcent, cableCompatible: true }
  }
  return devices
}

describe('Dimensionnement du paquetage', () => {
  it('couvre les 120 h du raid avec trois balises scellées de 48 h en relais', () => {
    const raid = { ...trip, dureeHeures: 96 }
    const plan = paquetageRequis(raid)
    expect(plan.find(item => item.id === 'balise')?.quantite).toBe(3)
    const stock: Partial<Record<ArticleId, StockArticle>> = {}
    for (const item of plan) {
      stock[item.id] = { ...ready[item.id], quantite: item.quantite, cableCompatible: true }
    }
    expect(verify(stock, raid).pret).toBe(true)
    expect(verify({ ...stock, balise: { ...stock.balise!, chargePourcent: 80 } }, raid).pret).toBe(false)
    expect(verify({ ...stock, balise: { quantite: 1, chargePourcent: 100, autonomiePleineHeures: 120 } }, raid).pret).toBe(true)
  })
  it('couvre les six catégories et garde les moyens de secours sur l’explorateur', () => {
    const plan = paquetageRequis(SORTIE_DEMO)
    expect(new Set(plan.map(i => i.categorie))).toEqual(new Set(['eau', 'vivres', 'communication', 'sécurité', 'technique', 'énergie']))
    for (const id of ['radio', 'satellite', 'balise', 'secours', 'gps', 'couverture', 'frontale']) {
      expect(plan.find(i => i.id === id)).toMatchObject({ quantite: 1, porteur: 'explorateur', gravite: 'bloquant' })
    }
  })
  it('compte 1 L par heure facile à 35 °C, plus 1 L de réserve à pied', () => {
    expect(required('eau', { temperatureMax: 35 })).toMatchObject({ quantite: 9, unite: 'L' })
    expect(required('eau', { temperatureMax: 34.9 })?.quantite).toBe(7)
  })
  it('prévoit la chaleur quand la météo manque', () => {
    expect(required('eau', { temperatureMax: undefined })).toEqual(required('eau', { temperatureMax: 35 }))
  })
  it('augmente l’eau selon la difficulté et arrondit au demi-litre supérieur', () => {
    expect(required('eau', { difficulte: 'moyenne' })?.quantite).toBe(8)
    expect(required('eau', { difficulte: 'difficile' })?.quantite).toBe(9)
    expect(required('eau', { dureeHeures: 1 })?.quantite).toBe(2)
  })
  it('compte les tranches de quatre heures entamées pour les vivres', () => {
    expect(required('rations', { dureeHeures: 4 })?.quantite).toBe(1)
    expect(required('rations', { dureeHeures: 4.01 })?.quantite).toBe(2)
  })
  it('ajoute une réserve avec la mule et lui confie les vivres', () => {
    expect(required('eau', { mode: 'avec la mule' })?.quantite).toBe(8)
    expect(required('rations', { mode: 'avec la mule' })?.porteur).toBe('mule')
    expect(required('rations')?.porteur).toBe('explorateur')
  })
  it('ajoute la batterie quand la durée avec marge dépasse l’autonomie nominale', () => {
    expect(required('batterie', { dureeHeures: 9.6 })).toBeUndefined()
    expect(required('batterie', { dureeHeures: 9.61 })?.quantite).toBe(1)
    expect(required('batterie', { dureeHeures: 24 })?.quantite).toBeGreaterThan(1)
  })
  it.each([0, -1, NaN, Infinity])('refuse la durée %s', dureeHeures => {
    expect(() => paquetageRequis({ ...trip, dureeHeures })).toThrow(RangeError)
  })
})

describe('Vérification avant départ', () => {
  it('accepte une seule batterie de 192 Wh utiles pour les 174 Wh nécessaires en sortie de 24 h', () => {
    const sortie = { ...trip, dureeHeures: 24 }
    expect(required('batterie', sortie)?.quantite).toBe(6)
    const stock = { ...rechargeableDevices(100), eau: { quantite: 19 }, rations: { quantite: 6 } }
    const batterie = { quantite: 1, chargePourcent: 100, autonomiePleineHeures: 24 }
    expect(verify({ ...stock, batterie }, sortie).pret).toBe(true)
    expect(verify({ ...stock, batterie: { ...batterie, autonomiePleineHeures: 20 } }, sortie).pret).toBe(false)
  })
  it('refuse une sortie de 2 h si les quatre appareils à 1 % épuisent la batterie trop vite', () => {
    const devices = rechargeableDevices(1)
    const short = { ...trip, dureeHeures: 2 }
    // La batterie contient 32 Wh utiles mais ne peut en transférer que 24 en 3 h.
    const result = verify(devices, short)
    expect(result.pret).toBe(false)
    expect(result.manques).toContainEqual(expect.objectContaining({ articleId: 'batterie', motif: 'autonomie' }))
    expect(verify({ ...devices, batterie: { ...ready.batterie!, quantite: 2 } }, short).pret).toBe(true)
  })
  it('accepte une recharge qui couvre exactement le besoin malgré l’arrondi flottant', () => {
    const short = { ...trip, dureeHeures: 2 }
    const charges = { radio: 6, satellite: 5, gps: 7, frontale: 5 } as const
    const devices: Partial<Record<ArticleId, StockArticle>> = {}
    for (const [id, chargePourcent] of Object.entries(charges) as [ArticleId, number][]) {
      devices[id] = { ...ready[id]!, chargePourcent, cableCompatible: true }
    }
    // Besoin de 24 Wh pour 24 Wh livrables en 3 h : la somme flottante dépasse d’un epsilon.
    expect(verify(devices, short).pret).toBe(true)
    expect(verify({ ...devices, radio: { ...devices.radio!, chargePourcent: 5 } }, short).pret).toBe(false)
  })
  it('valide un paquetage complet et chargé', () => {
    expect(verify()).toEqual({ pret: true, manques: [] })
  })
  it('distingue l’absence de la quantité insuffisante', () => {
    const { pret, manques } = verify({ eau: { quantite: 6.5 }, secours: undefined })
    expect(pret).toBe(false)
    expect(manques).toEqual(expect.arrayContaining([
      expect.objectContaining({ articleId: 'eau', motif: 'quantité' }),
      expect.objectContaining({ articleId: 'secours', motif: 'absent' }),
    ]))
  })
  it('conseille la pochette sans bloquer le départ', () => {
    expect(verify({ pochette: undefined })).toMatchObject({
      pret: true, manques: [{ articleId: 'pochette', gravite: 'conseillé' }],
    })
  })
  it('bloque une quantité non physique', () => {
    for (const quantite of [NaN, Infinity, -1, 0.5]) {
      expect(verify({ radio: { ...ready.radio!, quantite } }).pret).toBe(false)
    }
  })
  it('applique une marge minimale d’une heure pour une sortie courte', () => {
    const short = { ...trip, dureeHeures: 1 }
    const radio = { quantite: 1, chargePourcent: 50, autonomiePleineHeures: 4 }
    expect(verify({ radio }, short).pret).toBe(true)
    expect(verify({ radio: { ...radio, chargePourcent: 49 } }, short).pret).toBe(false)
  })
  it('compare la charge réelle à la durée avec la marge de 25 %', () => {
    const radio = { quantite: 1, chargePourcent: 50, autonomiePleineHeures: 20 }
    expect(verify({ radio }).pret).toBe(true)
    expect(verify({ radio: { ...radio, chargePourcent: 49 } }).pret).toBe(false)
  })
  it('bloque la radio de démonstration et identifie son câble manquant', () => {
    const result = verifierPaquetage(SORTIE_DEMO, INVENTAIRE_DEMO)
    expect(result).toMatchObject({ pret: false, manques: [
      { articleId: 'radio', motif: 'autonomie', gravite: 'bloquant' },
      { articleId: 'radio', motif: 'connectique', gravite: 'bloquant' },
    ] })
  })
  it('permet le départ de démonstration une fois le câble présent', () => {
    const radio = { ...INVENTAIRE_DEMO.radio!, cableCompatible: true }
    expect(verify({ radio }, SORTIE_DEMO)).toMatchObject({
      pret: true, manques: [{ articleId: 'radio', motif: 'autonomie', gravite: 'conseillé' }],
    })
  })
  it('exige une batterie même en sortie courte si une recharge devient nécessaire', () => {
    expect(verify({ radio: INVENTAIRE_DEMO.radio, batterie: undefined }).manques).toContainEqual(
      expect.objectContaining({ articleId: 'batterie', motif: 'absent', gravite: 'bloquant' }),
    )
  })
  it('partage la réserve entre les appareils et tient compte des pertes de recharge', () => {
    const low = { quantite: 1, chargePourcent: 50, autonomiePleineHeures: 10, cableCompatible: true }
    // Radio 20 Wh + satellite 15 Wh > 32 Wh transférables par batterie.
    const result = verify({ radio: low, satellite: low })
    expect(result.pret).toBe(false)
    expect(result.manques).toContainEqual(expect.objectContaining({ articleId: 'batterie', motif: 'autonomie' }))
    expect(verify({ radio: low, satellite: low, batterie: { ...ready.batterie!, quantite: 2 } }).pret).toBe(true)
  })
  it('utilise la charge réelle de la batterie externe', () => {
    const radio = { ...INVENTAIRE_DEMO.radio!, cableCompatible: true }
    expect(verify({ radio, batterie: { ...ready.batterie!, chargePourcent: 50 } }).pret).toBe(false)
  })
  it('exige une autonomie connue même si un câble est présent', () => {
    const radio = { quantite: 1, cableCompatible: true }
    expect(verify({ radio }).manques).toMatchObject([{ articleId: 'radio', motif: 'autonomie', gravite: 'bloquant' }])
  })
  it('refuse les charges hors plage et les autonomies invalides', () => {
    for (const [chargePourcent, autonomiePleineHeures] of [[101, 12], [-1, 12], [NaN, 12], [100, 0], [100, Infinity]]) {
      expect(verify({ radio: { quantite: 1, chargePourcent, autonomiePleineHeures } }).pret).toBe(false)
    }
  })
  it('exige une radio opérationnelle au départ même si une recharge est possible', () => {
    expect(verify({ radio: { ...ready.radio!, chargePourcent: 0, cableCompatible: true } }).pret).toBe(false)
  })
  it('une batterie externe ne prolonge pas l’autonomie de la balise scellée', () => {
    expect(verify({ balise: { ...ready.balise!, chargePourcent: 10, cableCompatible: true } }).manques).toMatchObject([
      { articleId: 'balise', motif: 'autonomie', gravite: 'bloquant' },
    ])
  })
  it('place les motifs bloquants avant les conseils', () => {
    expect(verify({ radio: INVENTAIRE_DEMO.radio, pochette: undefined }).manques.map(m => m.gravite))
      .toEqual(['bloquant', 'bloquant', 'conseillé'])
  })
})
