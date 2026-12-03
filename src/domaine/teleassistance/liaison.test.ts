import { describe, expect, it, vi } from 'vitest'
import { horlogeFixe as clock, stockageMemoire } from '../ports'
import {
  creerEtatQG, creerLiaisonQG, etatVuParQG, evaluerRapatriement, evaluerVigilance,
  ouvrirSollicitation, prochaineSollicitation, repondreSollicitation, type Channel, type Message, type StatePayload,
} from './index'

type Listener = Parameters<Channel['addEventListener']>[1]
function channelPair() {
  const explorer = new Set<Listener>(), headquarters = new Set<Listener>()
  function channel(own: Set<Listener>, remote: Set<Listener>): Channel {
    return {
      postMessage(data) { for (const listener of remote) listener({ data }) },
      addEventListener(_, listener) { own.add(listener) },
      removeEventListener(_, listener) { own.delete(listener) },
    }
  }
  return { explorer: channel(explorer, headquarters), qg: channel(headquarters, explorer) }
}

const nominal: StatePayload = {
  type: 'etat', vigilance: { score: 100, level: 'bon', trend: 'stable' },
  medianReactionMs: 300, activityIndex: 50, cadencePerMinute: 45,
  position: { latitude: -24, longitude: 15 }, alerts: ['Chaleur au camp.'],
}

function stations(sharedStorage = false, sentAt = 0) {
  const channels = channelPair()
  const storage = stockageMemoire()
  const explorer = creerLiaisonQG({ canal: channels.explorer, stockage: storage, horloge: clock(sentAt) })
  const qg = creerLiaisonQG({ canal: channels.qg, stockage: sharedStorage ? storage : stockageMemoire(),
    horloge: clock(900_001), role: 'qg' })
  return { channels, storage, explorer, qg }
}

describe('Liaison entre l’explorateur et le QG', () => {
  it('transmet l’état, l’ordre et l’accusé entre deux stockages isolés', () => {
    const { explorer, qg } = stations()
    const received = vi.fn()
    qg.abonner(received)
    const message = explorer.emettre(nominal)
    const ack = qg.emettre({ type: 'accuse', messageId: message.id })
    const order = qg.emettre({ type: 'rapatriement', order: { status: 'propose', at: 900_001, proposedAt: 900_001,
      destination: 'camp', reason: 'Absence de réponse.' } })
    expect(received).toHaveBeenCalledWith(message)
    expect(JSON.parse(qg.exporterJournal())).toEqual([message, ack, order])
    expect(explorer.journal()).toEqual(qg.journal())
    expect(etatVuParQG(qg.journal(), clock(900_001), 0).state).toEqual(nominal)
  })

  it('retrouve l’état à l’ouverture tardive du QG, même après fermeture de l’explorateur', () => {
    const { explorer, channels, storage } = stations()
    const message = explorer.emettre(nominal)
    explorer.fermer()
    const reopened = creerLiaisonQG({ canal: channels.qg, stockage: storage, horloge: clock(100), role: 'qg' })
    expect(reopened.journal()).toEqual([message])
  })

  it('déduplique les livraisons répétées, y compris avec un stockage partagé', () => {
    const { explorer, qg, channels } = stations(true)
    const receive = vi.fn()
    qg.abonner(receive)
    const message = explorer.emettre(nominal)
    channels.explorer.postMessage(message)
    expect(receive).toHaveBeenCalledTimes(1)
    expect(qg.journal()).toEqual([message])
  })

  it('borne les journaux persistés et exportés même à horodatage égal', () => {
    const { explorer, qg, storage } = stations()
    for (let i = 0; i < 70; i++) explorer.emettre({ type: 'alerte', text: String(i) })
    const sent = explorer.journal()
    expect(sent).toHaveLength(64)
    expect(sent[0]?.payload).toEqual({ type: 'alerte', text: '6' })
    expect(qg.journal()).toEqual(sent)
    expect(JSON.parse(storage.lire('namib.teleassistance.v1.explorateur')!)).toEqual(sent)
  })

  it('conserve dans l’export un message dont la diffusion a échoué', () => {
    const { explorer: channel } = channelPair()
    channel.postMessage = () => { throw new Error('Canal fermé.') }
    const link = creerLiaisonQG({ canal: channel, stockage: stockageMemoire(), horloge: clock(100) })
    expect(() => link.emettre(nominal)).toThrow('Canal fermé.')
    expect(JSON.parse(link.exporterJournal())[0].payload).toEqual(nominal)
  })

  it('ignore les trames étrangères et récupère un journal local illisible', () => {
    const { channels, qg, storage, explorer } = stations(true)
    storage.ecrire('namib.teleassistance.v1.explorateur', '{')
    channels.explorer.postMessage({ type: 'autre' } as unknown as Message)
    expect(qg.journal()).toEqual([])
    expect(() => explorer.emettre({ type: 'accuse', messageId: 'absent' })).toThrow()
    expect(() => qg.emettre(nominal)).toThrow()
    expect(explorer.emettre(nominal).sequence).toBe(1)
  })

  it('détache les observateurs puis la liaison', () => {
    const { explorer, qg } = stations()
    const receive = vi.fn()
    const unsubscribe = qg.abonner(receive)
    unsubscribe()
    explorer.emettre(nominal)
    qg.fermer()
    explorer.emettre({ type: 'alerte', text: 'Chaleur.' })
    expect(receive).not.toHaveBeenCalled()
    expect(qg.journal()).toHaveLength(1)
    expect(() => qg.emettre({ type: 'accuse', messageId: 'explorateur-1' })).toThrow()
  })
})

it('distingue deux alertes après réouverture malgré une panne du stockage explorateur', () => {
  const channels = channelPair()
  const faulty = stockageMemoire()
  faulty.ecrire = () => { throw new Error('Quota dépassé.') }
  const options = { canal: channels.explorer, stockage: faulty, horloge: clock(0) }
  const qg = creerLiaisonQG({ canal: channels.qg, stockage: stockageMemoire(), horloge: clock(0), role: 'qg' })
  const explorer = creerLiaisonQG(options)
  const first = explorer.emettre({ type: 'alerte', text: 'Chaleur.' })
  explorer.fermer()
  const reopened = creerLiaisonQG(options)
  const second = reopened.emettre({ type: 'alerte', text: 'Vent.' })
  expect(second.sequence).toBe(first.sequence)
  expect(etatVuParQG(qg.journal(), clock(0), 0).alerts).toEqual(['Chaleur.', 'Vent.'])
  expect(second.id).not.toBe(first.id)
})

it('acquitte un ancien identifiant et accepte une source d’identifiants injectée', () => {
  const storage = stockageMemoire()
  const legacy: Message = { id: 'explorateur-7', from: 'explorateur', at: 0, sequence: 7,
    payload: { type: 'alerte', text: 'Vent.' } }
  storage.ecrire('namib.teleassistance.v1.explorateur', JSON.stringify([legacy]))
  const qg = creerLiaisonQG({ canal: channelPair().qg, stockage: storage, horloge: clock(0),
    role: 'qg', createId: () => 'essai' })
  expect(etatVuParQG(qg.journal(), clock(0), 0).alerts).toEqual(['Vent.'])
  const ack = qg.emettre({ type: 'accuse', messageId: legacy.id })
  expect(ack).toMatchObject({ id: 'qg:essai', sequence: 8 })
  expect(etatVuParQG(qg.journal(), clock(0), 0).alerts).toEqual([])
})

describe('Vue du QG', () => {
  it('signale un silence après quinze minutes même si le QG émet un accusé', () => {
    const { explorer, qg } = stations()
    const message = explorer.emettre(nominal)
    qg.emettre({ type: 'accuse', messageId: message.id })
    expect(etatVuParQG(qg.journal(), clock(900_000), 0).alerts).toEqual([])
    expect(etatVuParQG(qg.journal(), clock(900_001), 0)).toMatchObject({
      lastMessageAgeMs: 900_001, vigilance: nominal.vigilance,
      alerts: ['Explorateur silencieux depuis plus de quinze minutes.'],
    })
  })

  it('surveille le silence initial dès que le début de veille est connu', () => {
    expect(etatVuParQG([], clock(0), 0)).toEqual({ state: null, vigilance: null, lastMessageAgeMs: null, alerts: [] })
    expect(etatVuParQG([], clock(900_001), 0).alerts).toHaveLength(1)
  })

  it('sépare le dernier contact du dernier état, même reçu dans le désordre', () => {
    const { explorer } = stations()
    const initial = explorer.emettre(nominal)
    const later = { ...explorer.emettre({ type: 'alerte', text: 'Vent fort.' }), at: 200 }
    expect(etatVuParQG([later, initial], clock(500), 0)).toMatchObject({ state: nominal, lastMessageAgeMs: 300 })
    expect(etatVuParQG([later, initial], clock(100), 0).lastMessageAgeMs).toBe(100)
  })

  it('détecte une baisse entre deux bilans puis cumule état critique et silence', () => {
    const { explorer, qg } = stations()
    explorer.emettre(nominal)
    explorer.emettre({ ...nominal, vigilance: { score: 90, level: 'bon', trend: 'inconnue' } })
    expect(etatVuParQG(qg.journal(), clock(0), 0).alerts).toEqual(['Vigilance en baisse.'])
    explorer.emettre({ ...nominal, vigilance: { score: 25, level: 'critique', trend: 'en baisse' } })
    expect(etatVuParQG(qg.journal(), clock(900_001), 0).alerts)
      .toEqual(['Vigilance critique.', 'Explorateur silencieux depuis plus de quinze minutes.'])
  })
})

it('transmet au QG la baisse de vigilance et l’ordre de rapatriement sur la même sortie', () => {
  const { explorer, qg } = channelPair()
  let now = 0
  const horloge = { maintenant: () => now }
  const sender = creerLiaisonQG({ canal: explorer, horloge, stockage: stockageMemoire() })
  const receiver = creerLiaisonQG({ canal: qg, horloge, stockage: stockageMemoire(), role: 'qg' })
  const prompts = [0, 60_000, 120_000].map(at =>
    repondreSollicitation(ouvrirSollicitation(clock(at)), clock(at + 300)))
  now = 120_300
  const initial = evaluerVigilance({ prompts, motion: { steps: [{ start: now - 60_000, end: now, steps: 80 }] } }, horloge)
  sender.emettre(creerEtatQG(initial, nominal.position, []))
  expect(etatVuParQG(receiver.journal(), horloge, 0).state).toMatchObject({ medianReactionMs: 300, cadencePerMinute: 80 })
  prompts.push(ouvrirSollicitation(clock(180_000)), ouvrirSollicitation(clock(240_000)))
  now = 255_000
  const current = evaluerVigilance({ prompts, history: [initial] }, horloge)
  sender.emettre(creerEtatQG(current, null, ['Vent fort.']))
  const view = etatVuParQG(receiver.journal(), horloge, 0)
  expect(view.alerts).toEqual(['Vigilance en baisse.'])
  expect(view.state).toMatchObject({ activityIndex: null, position: null, alerts: ['Vent fort.'] })
  const order = evaluerRapatriement({ order: { status: 'aucun' }, now, evaluations: [initial, current], campKm: 2, helipadKm: 1 })
  sender.emettre({ type: 'rapatriement', order })
  expect(receiver.journal().at(-1)?.payload).toMatchObject({ type: 'rapatriement', order: { status: 'propose', destination: 'hélisurface' } })
})

it('date les réactions périmées au QG et rapproche le contrôle à la reprise', () => {
  const now = 3_600_000
  const { explorer, qg } = stations(false, now)
  const prompts = [0, 60_000, 120_000].map(at =>
    repondreSollicitation(ouvrirSollicitation(clock(at)), clock(at + 300)))
  const vigilance = evaluerVigilance({ prompts }, clock(now))
  expect(vigilance).toMatchObject({ level: 'en baisse', reactions: { baselineMs: 300, medianMs: null } })
  expect(prochaineSollicitation({ level: vigilance.level, lastPromptAt: 120_000 }, clock(now))).toBe(now)
  const report = creerEtatQG(vigilance, null, [])
  explorer.emettre(report)
  expect(etatVuParQG(qg.journal(), clock(now), 0)).toMatchObject({
    state: { reactionObservedAt: 120_300, activityObservedAt: null, medianReactionMs: null },
    lastMessageAgeMs: 0, alerts: ['Vigilance en baisse.'],
  })
})

it('exige le début de sortie même après réouverture du QG sans premier contact', () => {
  const { storage, channels, qg } = stations(true)
  qg.fermer()
  const startedAt = 30_000
  const horloge = clock(startedAt + 3_600_000)
  const reopened = creerLiaisonQG({ canal: channels.qg, stockage: storage, horloge, role: 'qg' })
  // @ts-expect-error L’ancien appel à deux arguments doit aussi échouer en JavaScript.
  expect(() => etatVuParQG(reopened.journal(), horloge)).toThrow(RangeError)
  expect(etatVuParQG(reopened.journal(), horloge, startedAt)).toMatchObject({
    lastMessageAgeMs: null, alerts: ['Explorateur silencieux depuis plus de quinze minutes.'],
  })
})

it.each(['explorateur', 'qg'] as const)('diffuse, notifie et signale une panne du journal côté %s', failingRole => {
  const channels = channelPair()
  const faulty = stockageMemoire()
  const write = faulty.ecrire
  faulty.ecrire = () => { throw new Error('Quota dépassé.') }
  const station = (role: 'explorateur' | 'qg', canal: Channel) => creerLiaisonQG({
    canal, role, horloge: clock(100), stockage: role === failingRole ? faulty : stockageMemoire(),
  })
  const explorer = station('explorateur', channels.explorer)
  const qg = station('qg', channels.qg)
  const received = vi.fn(), sent = vi.fn()
  qg.abonner(received)
  explorer.abonner(sent)
  const first = explorer.emettre({ type: 'alerte', text: 'Chaleur critique.' })
  const second = explorer.emettre(nominal)
  channels.explorer.postMessage(first)
  expect(received.mock.calls).toEqual([[first], [second]])
  expect(sent.mock.calls).toEqual([[first], [second]])
  expect(first.id).not.toBe(second.id)
  const affected = failingRole === 'qg' ? qg : explorer
  expect(affected.erreurJournal()?.message).toContain('Quota dépassé')
  expect(JSON.parse(affected.exporterJournal())).toEqual([first, second])
  faulty.ecrire = write
  const third = explorer.emettre(nominal)
  expect(JSON.parse(faulty.lire('namib.teleassistance.v1.' + failingRole)!)).toEqual([first, second, third])
})

it('affiche chaque alerte isolée jusqu’à son propre accusé du QG', () => {
  const { explorer, qg } = stations()
  const heat = explorer.emettre({ type: 'alerte', text: 'Chaleur critique.' })
  explorer.emettre({ type: 'alerte', text: 'Vent fort.' })
  const view = (now: number) => etatVuParQG(qg.journal(), clock(now), 0)
  expect(view(0)).toMatchObject({ state: null, lastMessageAgeMs: 0, alerts: ['Chaleur critique.', 'Vent fort.'] })
  qg.emettre({ type: 'accuse', messageId: heat.id })
  expect(view(0).alerts).toContain('Chaleur critique.')
  expect(view(900_001).alerts).toEqual(['Vent fort.', 'Explorateur silencieux depuis plus de quinze minutes.'])
})

it('conserve les alertes ouvertes après rotation et réouverture puis retire chacune à son accusé', () => {
  const channels = channelPair()
  const horloge = clock(0)
  const explorer = creerLiaisonQG({ canal: channels.explorer, stockage: stockageMemoire(), horloge })
  const options = { canal: channels.qg, stockage: stockageMemoire(), horloge, role: 'qg' as const }
  let qg = creerLiaisonQG(options)
  const first = explorer.emettre({ type: 'alerte', text: 'Chaleur.' })
  const second = explorer.emettre({ type: 'alerte', text: 'Vent.' })
  const rotate = () => { for (let i = 0; i < 64; i++) explorer.emettre(nominal) }
  const reopen = () => {
    qg.fermer()
    qg = creerLiaisonQG(options)
  }
  const alerts = () => etatVuParQG(qg.journal(), horloge, 0).alerts
  rotate()
  expect(alerts()).toEqual(['Chaleur.', 'Vent.'])
  reopen()
  expect(alerts()).toEqual(['Chaleur.', 'Vent.'])
  qg.emettre({ type: 'accuse', messageId: second.id })
  rotate()
  reopen()
  expect(alerts()).toEqual(['Chaleur.'])
  qg.emettre({ type: 'accuse', messageId: first.id })
  expect(alerts()).toEqual([])
})

it('respecte l’accusé même si la copie explorateur est restée ouverte dans le stockage partagé', () => {
  const { explorer, qg, channels, storage } = stations(true)
  const alert = explorer.emettre({ type: 'alerte', text: 'Vent.' })
  for (let i = 0; i < 64; i++) explorer.emettre(nominal)
  explorer.fermer()
  qg.emettre({ type: 'accuse', messageId: alert.id })
  for (let i = 0; i < 64; i++) qg.emettre({ type: 'rapatriement', order: { status: 'aucun' } })
  qg.fermer()
  const horloge = clock(900_001)
  const reopened = creerLiaisonQG({ canal: channels.qg, stockage: storage, role: 'qg', horloge })
  const alerts = etatVuParQG(JSON.parse(reopened.exporterJournal()), horloge, 0).alerts
  expect(alerts).not.toContain('Vent.')
})

it('conserve le contenu émis si la vue modifie l’objet ou une lecture du journal', () => {
  const { explorer } = stations()
  const payload = { type: 'alerte', text: 'Chaleur critique.' } as const
  const emitted = explorer.emettre({ ...payload })
  if (emitted.payload.type === 'alerte') emitted.payload.text = 'Lecture locale.'
  const read = explorer.journal()[0]!.payload
  if (read.type === 'alerte') read.text = 'Autre lecture.'
  expect(explorer.journal()[0]?.payload).toEqual(payload)
})
