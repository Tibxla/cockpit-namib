import { describe, expect, it } from 'vitest'
import { cocherTache, creerEtat, PROTOCOLES } from '../domaine/checklists'
import { evaluerAlertes, type Alerte, type BulletinMeteo } from '../domaine/cockpit'
import { horlogeFixe } from '../domaine/ports'
import { evaluerRapatriement, evaluerVigilance, type Message, type ReturnOrder } from '../domaine/teleassistance'
import { isMessage } from '../domaine/teleassistance/messages'
import {
  aAcquitter, acquitterAlerte, adopterOrdre, alertesEnAttente, dernierOrdre, doitInterrogerMeteo, dureeACouvrir,
  fusionnerAlertes, genererBaisse, ordreDuQG, tachesCochees,
} from './logique'

const T = Date.UTC(2026, 11, 3, 18, 0)

function alerte(id: string, gravite: Alerte['gravite'], titre = id): Alerte {
  return { id, type: 'serpent', gravite, titre, consigne: '', horodatage: T, vibrer: gravite !== 'info', sonner: gravite !== 'info', motifVibrationMs: [] }
}

describe('Registre des alertes', () => {
  it('signale une nouvelle alerte danger une seule fois', () => {
    const premier = fusionnerAlertes([], [alerte('serpent', 'danger')])
    expect(premier.nouvelles.map(a => a.id)).toEqual(['serpent'])
    expect(fusionnerAlertes(premier.registre, [alerte('serpent', 'danger')]).nouvelles).toEqual([])
  })
  it('garde une alerte jusqu’à son acquittement même si sa cause disparaît', () => {
    const { registre } = fusionnerAlertes([], [alerte('serpent', 'danger')])
    const suivant = fusionnerAlertes(registre, []).registre
    expect(aAcquitter(suivant).map(e => e.alerte.id)).toEqual(['serpent'])
    expect(fusionnerAlertes(acquitterAlerte(suivant, 'serpent'), []).registre).toEqual([])
  })
  it('garde une alerte acquittée tant que sa cause dure, sans la resignaler', () => {
    const { registre } = fusionnerAlertes([], [alerte('chaleur', 'attention')])
    const acquitte = acquitterAlerte(registre)
    const suivant = fusionnerAlertes(acquitte, [alerte('chaleur', 'attention')])
    expect(suivant.nouvelles).toEqual([])
    expect(suivant.registre[0]?.acquittee).toBe(true)
  })
  it('resignale une alerte dont la gravité augmente', () => {
    const acquitte = acquitterAlerte(fusionnerAlertes([], [alerte('chaleur', 'attention')]).registre)
    const suivant = fusionnerAlertes(acquitte, [alerte('chaleur', 'danger')])
    expect(suivant.nouvelles.map(a => a.gravite)).toEqual(['danger'])
    expect(aAcquitter(suivant.registre)).toHaveLength(1)
  })
  it('n’attend aucun acquittement pour une information', () => {
    const { registre, nouvelles } = fusionnerAlertes([], [alerte('mule', 'info')])
    expect(nouvelles).toEqual([])
    expect(aAcquitter(registre)).toEqual([])
  })
  it('trie par gravité décroissante et acquitte la plus grave d’abord', () => {
    const { registre } = fusionnerAlertes([], [alerte('a', 'attention'), alerte('d', 'danger')])
    expect(registre.map(e => e.alerte.id)).toEqual(['d', 'a'])
    expect(aAcquitter(acquitterAlerte(registre)).map(e => e.alerte.id)).toEqual(['a'])
  })
})

describe('Cadence des requêtes météo', () => {
  const frais = { meteo: { instantReference: T, actuelle: null, horaire: [], journaliere: [], fuseau: null }, source: 'cache', ageMs: 30 * 60_000, perime: false } satisfies BulletinMeteo
  it('interroge au démarrage sans bulletin', () => {
    expect(doitInterrogerMeteo({ bulletin: null, derniereRequete: null, maintenant: T, motif: 'demarrage' })).toBe(true)
  })
  it('se contente au démarrage d’un cache valide', () => {
    expect(doitInterrogerMeteo({ bulletin: frais, derniereRequete: null, maintenant: T, motif: 'demarrage' })).toBe(false)
  })
  it('n’envoie jamais deux requêtes en moins de 15 minutes', () => {
    expect(doitInterrogerMeteo({ bulletin: null, derniereRequete: T - 60_000, maintenant: T, motif: 'demande' })).toBe(false)
  })
  it('rafraîchit périodiquement un bulletin de plus de 15 minutes', () => {
    expect(doitInterrogerMeteo({ bulletin: frais, derniereRequete: T - 20 * 60_000, maintenant: T, motif: 'periodique' })).toBe(true)
    expect(doitInterrogerMeteo({ bulletin: { ...frais, ageMs: 60_000 }, derniereRequete: null, maintenant: T, motif: 'periodique' })).toBe(false)
  })
})

describe('Simulation d’une baisse de vigilance', () => {
  it('fait passer l’éveil en critique et déclenche une proposition de rapatriement', () => {
    const horloge = horlogeFixe(T)
    const avant = evaluerVigilance({ prompts: [], history: [] }, horlogeFixe(T - 60_000))
    const prompts = genererBaisse(T, null, true)
    const apres = evaluerVigilance({ prompts, history: [{ at: avant.at, score: avant.score }] }, horloge)
    expect(apres.score).toBeLessThan(avant.score)
    expect(apres.level).toBe('critique')
    expect(apres.trend).toBe('en baisse')
    const ordre = evaluerRapatriement({ order: { status: 'aucun' }, now: T, evaluations: [apres], campKm: 0.2, helipadKm: 3 })
    expect(ordre).toMatchObject({ status: 'propose', reason: 'Absence de réponse.', destination: 'camp' })
  })
  it('place les manqués après le dernier contact, tous clos à l’instant', () => {
    const prompts = genererBaisse(T, T - 3_000, false)
    expect(prompts).toHaveLength(4)
    for (const p of prompts) expect(p.deadlineAt).toBeLessThanOrEqual(T)
    for (const p of prompts.filter(p => p.answeredAt === null)) expect(p.appearedAt).toBeGreaterThan(T - 3_000)
  })
  it('propose le rapatriement même juste après une vraie réponse', () => {
    const reelle = { appearedAt: T - 5_000, deadlineAt: T + 10_000, answeredAt: T - 4_900 }
    const prompts = [reelle, ...genererBaisse(T, reelle.answeredAt, true)]
    const v = evaluerVigilance({ prompts }, horlogeFixe(T))
    expect(v.level).toBe('critique')
    expect(evaluerRapatriement({ order: { status: 'aucun' }, now: T, evaluations: [v], campKm: 0.2, helipadKm: 3 }).status).toBe('propose')
  })
})

function message(from: 'explorateur' | 'qg', sequence: number, at: number, payload: Message['payload']): Message {
  return { id: from + '-' + sequence, sequence, from, at, payload }
}

describe('Lecture du journal par le QG', () => {
  const propose: ReturnOrder = { status: 'propose', destination: 'camp', reason: 'Absence de réponse.', proposedAt: T, at: T }
  const journal = [
    message('explorateur', 1, T, { type: 'alerte', text: 'Serpent' }),
    message('explorateur', 2, T + 1, { type: 'alerte', text: 'Orage' }),
    message('qg', 3, T + 2, { type: 'accuse', messageId: 'explorateur-1' }),
    message('explorateur', 4, T + 3, { type: 'rapatriement', order: propose }),
  ]
  it('liste les alertes encore sans accusé', () => {
    expect(alertesEnAttente(journal).map(a => a.texte)).toEqual(['Orage'])
  })
  it('retient le dernier ordre transmis', () => expect(dernierOrdre(journal)).toEqual(propose))
  it('confirme la proposition en cours au nom du QG', () => {
    const ordre = ordreDuQG(propose, T + 10, false)
    expect(ordre).toMatchObject({ status: 'confirme', confirmedBy: 'qg', proposedAt: T })
    expect(isMessage(message('qg', 5, T + 10, { type: 'rapatriement', order: ordre! }))).toBe(true)
  })
  it('crée un ordre valide sans proposition préalable', () => {
    const ordre = ordreDuQG({ status: 'aucun' }, T, true)
    expect(ordre).toMatchObject({ status: 'confirme', reason: 'Absence de réponse.' })
    expect(isMessage(message('qg', 1, T, { type: 'rapatriement', order: ordre! }))).toBe(true)
  })
  it('refuse un second ordre quand la mule est partie', () => {
    expect(ordreDuQG({ ...propose, status: 'en route', confirmedBy: 'qg' }, T, false)).toBeNull()
  })
  it('fait partir la mule de l’explorateur à réception de l’ordre', () => {
    const recu = ordreDuQG(propose, T + 10, false)!
    expect(adopterOrdre(propose, recu, T + 20)).toMatchObject({ status: 'en route', at: T + 20 })
    expect(adopterOrdre({ ...propose, status: 'en route', confirmedBy: 'qg' }, recu, T + 20)).toBeNull()
  })
})

describe('Check-lists et sortie', () => {
  it('retrouve les tâches cochées d’un protocole, critiques ou non', () => {
    const bilan = PROTOCOLES.find(p => p.id === 'bilan-matin')!
    let etat = cocherTache(creerEtat(T), bilan, 'sommeil', T)
    etat = cocherTache(etat, bilan, 'pouls', T + 1)
    expect([...tachesCochees(bilan, etat, T + 2)].sort()).toEqual(['pouls', 'sommeil'])
  })
  it('ajoute 25 % de marge, au moins une heure', () => {
    expect(dureeACouvrir(2)).toBe(3)
    expect(dureeACouvrir(8)).toBe(10)
  })
  it('n’oublie pas une alerte du domaine dans le registre', () => {
    const evaluees = evaluerAlertes({ horodatage: T })
    expect(fusionnerAlertes([], evaluees).registre).toHaveLength(evaluees.length)
  })
})
