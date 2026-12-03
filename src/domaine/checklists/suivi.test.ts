import { describe, expect, it } from 'vitest'
import { stockageMemoire } from '../ports'
import {
  PROTOCOLES, appliquerOperation, avancement, chargerEtat, cocherTache, creerEtat, decocherTache,
  protocolesDus, resumerProtocoles, sauverEtat, type Protocole,
} from './index'

const daily = PROTOCOLES.find(p => p.id === 'bilan-matin')!
const weekly = PROTOCOLES.find(p => p.id === 'panneaux')!
const once = PROTOCOLES.find(p => p.id === 'sentinelle')!
const sunday = Date.parse('2026-12-06T21:59:59.999Z')
const monday = sunday + 1
const day = 86_400_000

function complete(protocol: Protocole, at: number) {
  return protocol.taches.reduce((state, task) => cocherTache(state, protocol, task.id, at), creerEtat(at))
}

describe('Catalogue et avancement', () => {
  it('couvre les quatre catégories avec des identifiants uniques et 3 à 6 tâches par protocole', () => {
    expect(PROTOCOLES.length).toBeGreaterThanOrEqual(6)
    expect(PROTOCOLES.length).toBeLessThanOrEqual(8)
    expect(new Set(PROTOCOLES.map(p => p.categorie)).size).toBe(4)
    expect(new Set(PROTOCOLES.map(p => p.id)).size).toBe(PROTOCOLES.length)
    for (const protocol of PROTOCOLES) {
      expect(protocol.taches.length).toBeGreaterThanOrEqual(3)
      expect(protocol.taches.length).toBeLessThanOrEqual(6)
      expect(new Set(protocol.taches.map(t => t.id)).size).toBe(protocol.taches.length)
    }
  })
  it('horodate la coche sans modifier l’état initial', () => {
    const initial = creerEtat()
    const next = cocherTache(initial, daily, 'pouls', sunday)
    expect(avancement(daily, initial, sunday).faites).toBe(0)
    expect(avancement(daily, next, sunday - 1).faites).toBe(0)
    expect(avancement(daily, next)).toEqual({
      faites: 1, total: 3, pourcentage: 33, realise: false, critiquesRestantes: [daily.taches[1]],
    })
  })
  it('conserve l’horodatage de la première coche en cas de double appui', () => {
    const state = cocherTache(creerEtat(), daily, 'pouls', monday)
    const again = cocherTache(state, daily, 'pouls', monday + 1)
    expect(again).not.toBe(state)
    expect(avancement(daily, again, monday).faites).toBe(1)
    expect(avancement(daily, again).faites).toBe(1)
  })
  it('exige aussi la tâche non critique pour déclarer le protocole réalisé', () => {
    const state = decocherTache(complete(daily, sunday), daily, 'sommeil', sunday)
    expect(avancement(daily, state)).toMatchObject({ critiquesRestantes: [], pourcentage: 67, realise: false })
  })
  it('décoche seulement dans la période demandée et préserve l’état précédent', () => {
    const yesterday = complete(daily, sunday)
    const today = cocherTache(yesterday, daily, 'pouls', monday)
    const undone = decocherTache(today, daily, 'pouls', monday)
    expect(avancement(daily, today).faites).toBe(1)
    expect(avancement(daily, undone).faites).toBe(0)
    expect(avancement(daily, undone, sunday).realise).toBe(true)
  })
  it('refuse une tâche inconnue', () => {
    expect(() => cocherTache(creerEtat(), daily, 'introuvable', monday)).toThrow(RangeError)
  })
  it('refuse un horodatage invalide', () => {
    expect(() => decocherTache(creerEtat(monday), daily, 'pouls', NaN)).toThrow(RangeError)
  })
  it('n’affiche pas une coche postérieure à la consultation', () => {
    expect(avancement(daily, complete(daily, sunday), sunday - 1).faites).toBe(0)
  })
})

describe('Échéances du camp', () => {
  it('tous les protocoles sont dus au premier affichage, sans retard', () => {
    expect(resumerProtocoles(creerEtat(), monday)).toEqual({ dus: PROTOCOLES.length, enRetard: 0, realises: 0 })
  })
  it('rouvre le quotidien exactement à minuit au camp', () => {
    const state = complete(daily, sunday)
    expect(protocolesDus(state, sunday)).not.toContain(daily)
    expect(protocolesDus(state, monday)).toContain(daily)
  })
  it('rouvre l’hebdomadaire le lundi seulement', () => {
    const state = complete(weekly, sunday - day)
    expect(protocolesDus(state, sunday)).not.toContain(weekly)
    expect(avancement(weekly, state, monday).faites).toBe(0)
  })
  it('garde le ponctuel réalisé au-delà d’une semaine', () => {
    const state = complete(once, sunday)
    expect(protocolesDus(state, monday + 7 * day)).not.toContain(once)
    expect(resumerProtocoles(state, monday + 7 * day).realises).toBe(1)
  })
  it('signale seulement les récurrents dont la période précédente est restée incomplète', () => {
    const state = complete(daily, sunday)
    const recurring = PROTOCOLES.filter(p => p.periodicite !== 'ponctuelle').length
    expect(resumerProtocoles(state, monday)).toEqual({ dus: PROTOCOLES.length, enRetard: recurring - 1, realises: 0 })
  })
  it('enregistre le retard même sans coche depuis l’ouverture du suivi', () => {
    const state = creerEtat(monday)
    expect(resumerProtocoles(state, monday + day).enRetard).toBe(PROTOCOLES.filter(p => p.periodicite === 'quotidienne').length)
  })
  it('retire du retard un protocole une fois accompli', () => {
    const initial = creerEtat(sunday)
    const done = daily.taches.reduce((s, t) => cocherTache(s, daily, t.id, monday), initial)
    expect(resumerProtocoles(done, monday).enRetard).toBe(resumerProtocoles(initial, monday).enRetard - 1)
  })
})

describe('Persistance locale du suivi', () => {
  it('conserve les deux coches de deux vues ouvertes sur le même bilan', () => {
    const storage = stockageMemoire()
    const first = chargerEtat(storage)
    const second = chargerEtat(storage)
    expect(avancement(daily, first, monday).faites).toBe(0)
    expect(avancement(daily, second, monday).faites).toBe(0)
    appliquerOperation(storage, 'cocher', daily, 'pouls', monday)
    const updated = appliquerOperation(storage, 'cocher', daily, 'symptomes', monday)
    expect(updated).toEqual(chargerEtat(storage))
    expect(avancement(daily, chargerEtat(storage)).critiquesRestantes).toEqual([])
  })
  it('préserve une décoche critique quand une autre vue valide le sommeil', () => {
    const storage = stockageMemoire()
    sauverEtat(storage, cocherTache(creerEtat(), daily, 'pouls', monday))
    const first = chargerEtat(storage)
    const second = chargerEtat(storage)
    expect(avancement(daily, first).faites).toBe(1)
    expect(avancement(daily, second).faites).toBe(1)
    appliquerOperation(storage, 'décocher', daily, 'pouls', monday)
    appliquerOperation(storage, 'cocher', daily, 'sommeil', monday)
    expect(avancement(daily, chargerEtat(storage))).toMatchObject({
      faites: 1, critiquesRestantes: daily.taches.filter(t => t.critique),
    })
  })
  it('applique les actions dans leur ordre de saisie après une remise de 08 h à 07 h 59', () => {
    const eight = Date.parse('2026-12-07T08:00:00+02:00')
    const earlier = eight - 60_000
    const storage = stockageMemoire()
    sauverEtat(storage, cocherTache(creerEtat(), daily, 'pouls', eight))
    const reopened = chargerEtat(storage)
    const updated = cocherTache(reopened, weekly, 'surface', earlier)
    const undone = decocherTache(updated, daily, 'pouls', earlier)
    sauverEtat(storage, undone)
    const restored = chargerEtat(storage)
    expect(avancement(weekly, restored).faites).toBe(1)
    expect(avancement(daily, restored, eight).faites).toBe(0)
    expect(restored.actualiseLe).toBe(earlier)
  })
  it('attribue la coche au jour et à la semaine du camp après un recul à travers minuit', () => {
    const storage = stockageMemoire()
    sauverEtat(storage, cocherTache(creerEtat(), daily, 'pouls', monday))
    const yesterday = cocherTache(chargerEtat(storage), daily, 'symptomes', sunday)
    sauverEtat(storage, cocherTache(yesterday, weekly, 'surface', sunday))
    const restored = chargerEtat(storage)
    expect(avancement(daily, restored, sunday).critiquesRestantes).toEqual([daily.taches[0]])
    expect(avancement(daily, restored, monday).critiquesRestantes).toEqual([daily.taches[1]])
    expect(avancement(weekly, restored, sunday).faites).toBe(1)
    expect(avancement(weekly, restored, monday).faites).toBe(0)
  })
  it('restitue le bilan de 08 h 05 après une décoche à 08 h 10 et un rechargement', () => {
    const eight = Date.parse('2026-12-07T08:00:00+02:00')
    const minute = 60_000
    const storage = stockageMemoire()
    sauverEtat(storage, decocherTache(complete(daily, eight), daily, 'pouls', eight + 10 * minute))
    const restored = chargerEtat(storage)
    expect(avancement(daily, restored, eight + 5 * minute).realise).toBe(true)
    expect(avancement(daily, restored, eight + 10 * minute).critiquesRestantes).toEqual([daily.taches[0]])
    expect(protocolesDus(restored, eight + 5 * minute)).not.toContain(daily)
  })
  it('repart à vide en l’absence de sauvegarde', () => {
    expect(chargerEtat(stockageMemoire())).toEqual(creerEtat())
  })
  it('restitue les horodatages et les périodes après rechargement', () => {
    const storage = stockageMemoire()
    const state = cocherTache(complete(daily, sunday), daily, 'pouls', monday)
    sauverEtat(storage, state)
    expect(chargerEtat(storage)).toEqual(state)
    expect(avancement(daily, chargerEtat(storage), monday).faites).toBe(1)
  })
  it.each(['{', 'null', '[]', '{}', '{"debutSuivi":null,"actualiseLe":0,"coches":[]}',
    '{"debutSuivi":3,"actualiseLe":4,"coches":[{"protocoleId":"a","tacheId":"b","instant":5}]}',
  ])('repart à vide si la sauvegarde vaut %s', value => {
    const storage = stockageMemoire()
    storage.ecrire('namib.checklists.v1', value)
    expect(chargerEtat(storage)).toEqual(creerEtat())
  })
  it('préserve les autres clés du stockage', () => {
    const storage = stockageMemoire()
    storage.ecrire('namib.cockpit', 'à conserver')
    sauverEtat(storage, creerEtat())
    expect(storage.lire('namib.cockpit')).toBe('à conserver')
  })
  it('reprend les coches v1 et conserve la décoche suivante dans la nouvelle sauvegarde', () => {
    const storage = stockageMemoire()
    storage.ecrire('namib.checklists.v1', JSON.stringify({
      debutSuivi: sunday, actualiseLe: monday,
      coches: [{ protocoleId: daily.id, tacheId: 'pouls', instant: monday }],
    }))
    const legacy = chargerEtat(storage)
    expect(avancement(daily, legacy).faites).toBe(1)
    sauverEtat(storage, decocherTache(legacy, daily, 'pouls', monday + 1))
    expect(avancement(daily, chargerEtat(storage), monday).faites).toBe(1)
    expect(avancement(daily, chargerEtat(storage)).faites).toBe(0)
  })
})
