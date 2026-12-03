import { describe, expect, it } from 'vitest'
import { horlogeFixe } from '../ports'
import {
  conseilDepart, creerSimulateur, evaluerAlertes, type Conditions, type Meteo, type TypeAlerte,
} from './index'

const now = Date.UTC(2026, 11, 3, 10)
const clock = horlogeFixe(now)
const hour = 3_600_000
function weather(values: Partial<Conditions> = {}): Meteo {
  return { actuelle: { horodatage: now, temperatureAir: 25, hygrometrie: 22, vent: 12, rafales: 18, codeMeteo: 0, ...values },
    horaire: [], journaliere: [], fuseau: null }
}
function sensors() {
  return creerSimulateur({ graine: 3, horloge: clock }).pas({ temperatureAir: 25 })
}
function alerts(meteo: Meteo) { return evaluerAlertes({ horodatage: now, meteo }) }
function forecast(hours: number, values: Partial<Conditions> = {}): Conditions {
  return { ...weather().actuelle!, horodatage: now + hours * hour, ...values }
}

describe('Alertes du cockpit', () => {
  it.each([
    [{ temperatureAir: 34.9 }, null],
    [{ temperatureAir: 35 }, 'attention'],
    [{ temperatureAir: 40 }, 'danger'],
    [{ temperatureAir: 34, hygrometrie: 75 }, 'danger'],
  ] as const)('surveille la chaleur de l’air et l’indice en ambiance humide %j', (values, gravity) => {
    expect(alerts(weather(values)).find(a => a.type === 'chaleur')?.gravite ?? null).toBe(gravity)
  })
  it.each([[49.9, null], [50, 'attention'], [60, 'danger']] as const)('surveille le sol à %i °C', (value, gravity) => {
    const capteurs = sensors()
    capteurs.environnement.temperatureSol.valeur = value
    const heat = evaluerAlertes({ horodatage: now, capteurs }).find(a => a.type === 'chaleur')
    expect(heat?.gravite ?? null).toBe(gravity)
  })
  it.each([[44.9, null], [45, 'attention'], [65, 'danger']] as const)('surveille les rafales à %i km/h', (rafales, gravity) => {
    expect(alerts(weather({ rafales })).find(a => a.type === 'ventSable')?.gravite ?? null).toBe(gravity)
  })
  it.each([95, 96, 97, 98, 99])('signale un orage présent pour le code %i', codeMeteo => {
    expect(alerts(weather({ codeMeteo }))).toMatchObject([{ type: 'orage', gravite: 'danger', vibrer: true, sonner: true }])
  })
  it.each([
    [{ codeMeteo: 95 }, 'orage'],
    [{ temperatureAir: 42 }, 'chaleur'],
    [{ rafales: 75 }, 'ventSable'],
  ] as const)('maintient le danger prévu pendant son créneau (%s)', (values, type) => {
    const meteo = weather()
    meteo.horaire = [forecast(1, values), forecast(2)]
    if (type === 'orage') {
      expect(evaluerAlertes({ horodatage: now + 59 * 60_000, meteo })[0]?.titre).toBe('Orage dans l’heure')
    }
    for (const minutes of [60, 65, 119]) {
      const time = now + minutes * 60_000
      const clock = horlogeFixe(time)
      const { physio } = creerSimulateur({ graine: 3, horloge: clock }).pas()
      expect(evaluerAlertes({ horodatage: time, meteo })).toMatchObject([
        { type, gravite: 'danger', titre: expect.stringMatching(/prévu|prévision/i) },
      ])
      expect(conseilDepart(meteo, physio, clock).decision).toBe('reporter')
    }
    expect(evaluerAlertes({ horodatage: now + 2 * hour, meteo })).toEqual([])
    meteo.actuelle = forecast(1)
    expect(evaluerAlertes({ horodatage: now + hour, meteo })).toEqual([])
  })
  it('date la dernière observation périmée sans annoncer un orage en cours', () => {
    const yesterday = now - 24 * hour
    const meteo = weather({ horodatage: yesterday, codeMeteo: 95, temperatureAir: 45, rafales: 80 })
    expect(alerts(meteo)).toMatchObject([{
      type: 'meteoIndisponible', gravite: 'info', horodatage: yesterday,
      titre: 'Conditions actuelles indisponibles', consigne: expect.stringContaining('10:00 UTC'),
      vibrer: false, sonner: false, motifVibrationMs: [],
    }])
    expect(conseilDepart(meteo, sensors().physio, clock).decision).toBe('reporter')
  })
  it('déduplique l’orage actuel, prévu et simulé avec un id stable', () => {
    const meteo = weather({ codeMeteo: 95 })
    meteo.horaire = [forecast(1, { codeMeteo: 99 })]
    const capteurs = sensors()
    capteurs.sentinelle.evenements.push({ type: 'orage' })
    const combined = evaluerAlertes({ horodatage: now, meteo, capteurs }).filter(a => a.type === 'orage')
    expect(combined).toHaveLength(1)
    expect(combined[0]?.id).toBe(alerts(meteo)[0]?.id)
  })
  it('surveille l’heure à venir, en excluant les orages passés et éloignés', () => {
    const meteo = weather()
    meteo.horaire = [forecast(-1, { codeMeteo: 95 }), forecast(2, { codeMeteo: 95 })]
    expect(alerts(meteo)).toEqual([])
    meteo.horaire.push(forecast(1, { codeMeteo: 95 }))
    expect(alerts(meteo)[0]?.titre).toBe('Orage dans l’heure')
  })
  it.each([
    ['temperatureCorporelle', 38, 'attention', 'coupChaleur'],
    ['temperatureCorporelle', 39.5, 'danger', 'coupChaleur'],
    ['frequenceCardiaque', 120, 'attention', 'coupChaleur'],
    ['frequenceCardiaque', 150, 'danger', 'coupChaleur'],
    ['hydratation', 40, 'attention', 'deshydratation'],
    ['hydratation', 20, 'danger', 'deshydratation'],
  ] as const)('évalue %s à %i', (field, value, gravite, type) => {
    const { physio } = sensors()
    physio[field].valeur = value
    expect(evaluerAlertes({ horodatage: now, physio })).toMatchObject([{ type, gravite, horodatage: now }])
  })
  it('garde la gravité maximale pour une même alerte, et une batterie par robot', () => {
    const capteurs = sensors()
    capteurs.physio.temperatureCorporelle.valeur = 38
    capteurs.physio.frequenceCardiaque.valeur = 151
    capteurs.mule.batterie.valeur = 20
    capteurs.sentinelle.batterie.valeur = 10
    capteurs.mule.etat = 'enRoute'
    const result = evaluerAlertes({ horodatage: now, capteurs })
    expect(result.map(a => [a.id, a.gravite])).toEqual([
      ['coupChaleur', 'danger'], ['batterie-sentinelle', 'danger'], ['batterie-mule', 'attention'], ['mule', 'info'],
    ])
    expect(result[0]?.motifVibrationMs.length).toBeGreaterThan(0)
    expect(result.at(-1)).toMatchObject({ vibrer: false, sonner: false, motifVibrationMs: [] })
  })
  it.each([
    ['serpent', 'serpent'], ['orage', 'orage'], ['coupChaleur', 'coupChaleur'], ['batterieMuleFaible', 'batterie'],
  ] as const)('conduit le scénario %s jusqu’à l’alerte et au report', (scenario, type: TypeAlerte) => {
    const capteurs = creerSimulateur({ graine: 9, horloge: clock }).pas({ scenario })
    const result = evaluerAlertes({ horodatage: now, capteurs })
    expect(result.find(a => a.type === type)).toMatchObject({ vibrer: true, sonner: true, gravite: 'danger' })
    expect(conseilDepart(weather(), capteurs.physio, clock, capteurs).decision).toBe('reporter')
  })
})

describe('Décision de départ', () => {
  const { physio } = sensors()
  it('retient pour chaque grandeur le relevé exploitable le plus récent', () => {
    const capteurs = creerSimulateur({ graine: 3, horloge: clock }).pas({ scenario: 'coupChaleur' })
    const ancienne = creerSimulateur({ graine: 3, horloge: horlogeFixe(now - 24 * hour) }).pas().physio
    expect(conseilDepart(weather(), ancienne, clock).decision).toBe('reporter')
    expect(conseilDepart(weather(), ancienne, clock, capteurs)).toMatchObject({
      decision: 'reporter', raisons: ['Température corporelle élevée'],
    })
    ancienne.hydratation = { ...ancienne.hydratation, horodatage: now, valeur: 15 }
    capteurs.physio.hydratation.horodatage -= 1000
    expect(conseilDepart(weather(), ancienne, clock, capteurs)).toMatchObject({
      decision: 'reporter', raisons: expect.arrayContaining(['Température corporelle élevée', 'Réserve d’hydratation basse']),
    })
  })
  it.each(['frequenceCardiaque', 'temperatureCorporelle', 'hydratation'] as const)(
    'exige un relevé de %s des quinze dernières minutes', field => {
      const { physio } = sensors()
      physio[field].horodatage -= 15 * 60_000
      expect(conseilDepart(weather(), physio, clock).decision).toBe('partir')
      physio[field].horodatage--
      expect(conseilDepart(weather(), physio, clock).decision).toBe('reporter')
    })
  it('autorise une sortie par temps frais avec des relevés normaux', () => {
    expect(conseilDepart(weather(), physio, clock)).toMatchObject({ decision: 'partir', prochainCreneau: null })
  })
  it('demande des précautions dès le premier seuil et explique pourquoi', () => {
    expect(conseilDepart(weather({ temperatureAir: 35 }), physio, clock)).toMatchObject({
      decision: 'partirAvecPrecautions', raisons: ['Air très chaud'],
    })
  })
  it('reporte une sortie si les relevés montrent un risque même par temps frais', () => {
    const capteurs = sensors()
    capteurs.physio.temperatureCorporelle.valeur = 40
    expect(conseilDepart(weather(), capteurs.physio, clock)).toMatchObject({ decision: 'reporter', raisons: ['Température corporelle élevée'] })
  })
  it('reporte en l’absence de météo, de rafales ou de physiologie', () => {
    expect(conseilDepart(null, physio, clock).decision).toBe('reporter')
    expect(conseilDepart(weather({ rafales: null }), physio, clock).decision).toBe('reporter')
    expect(conseilDepart(weather(), null, clock).decision).toBe('reporter')
  })
  it('écarte un bulletin périmé, y compris pour le prochain créneau', () => {
    const meteo = weather({ horodatage: now - 3 * hour - 1 })
    meteo.horaire = [forecast(1)]
    expect(conseilDepart(meteo, physio, clock)).toMatchObject({ decision: 'reporter', prochainCreneau: null })
  })
  it('choisit la première heure la plus fraîche compatible avec le vent et les orages imminents', () => {
    const meteo = weather({ temperatureAir: 40 })
    meteo.horaire = [
      forecast(-1, { temperatureAir: 14 }), forecast(1, { temperatureAir: 17 }), forecast(2, { codeMeteo: 95 }),
      forecast(3, { temperatureAir: 18, rafales: 55 }), forecast(4, { temperatureAir: null }),
      forecast(5, { temperatureAir: 24 }), forecast(6, { temperatureAir: 22 }), forecast(9, { temperatureAir: 22 }),
      forecast(25, { temperatureAir: 15 }),
    ]
    expect(conseilDepart(meteo, physio, clock).prochainCreneau).toEqual(meteo.horaire[6])
  })
})
