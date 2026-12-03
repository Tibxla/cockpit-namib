import { describe, expect, it } from 'vitest'
import { horlogeFixe } from '../ports'
import { creerSimulateur, evaluerAlertes, POSITION_CAMP, retourAuCamp } from './index'

const clock = horlogeFixe(12345)
const simulation = (graine = 1) => creerSimulateur({ graine, horloge: clock })

describe('Capteurs simulés', () => {
  it('rejoue une séquence complète avec la même graine', () => {
    const first = simulation()
    const replay = simulation()
    for (let i = 0; i < 20; i++) expect(first.pas()).toEqual(replay.pas())
    expect(simulation(2).pas()).not.toEqual(simulation(2000).pas())
  })
  it('date chaque relevé et indique sa provenance simulée', () => {
    let time = 20
    const sim = creerSimulateur({ graine: 0, horloge: { maintenant: () => time } })
    sim.pas()
    time += 60_000
    const { source, horodatage, environnement, mule, sentinelle, physio } = sim.pas()
    expect([source, horodatage]).toEqual(['simule', time])
    for (const reading of [...Object.values(environnement), mule.batterie, sentinelle.batterie,
      physio.temperatureCorporelle, physio.frequenceCardiaque, physio.hydratation]) {
      expect(reading).toMatchObject({ horodatage: time, source: 'simule' })
    }
  })
  it('accélère le pouls, augmente la température corporelle et réduit la réserve hydrique par chaleur', () => {
    const cold = simulation()
    const hot = simulation()
    for (let i = 0; i < 15; i++) {
      const a = cold.pas({ temperatureAir: 22 })
      const b = hot.pas({ temperatureAir: 43 })
      expect(b.physio.temperatureCorporelle.valeur).toBeGreaterThan(a.physio.temperatureCorporelle.valeur)
      expect(b.physio.frequenceCardiaque.valeur).toBeGreaterThan(a.physio.frequenceCardiaque.valeur)
      expect(b.physio.hydratation.valeur).toBeLessThan(a.physio.hydratation.valeur)
    }
  })
  it('déplace l’explorateur, compte ses pas et maintient la patrouille près du camp', () => {
    const sim = simulation()
    const previous = sim.pas()
    const next = sim.pas()
    expect(next.explorateur.position).not.toEqual(previous.explorateur.position)
    expect(next.explorateur.retour).toEqual(retourAuCamp(next.explorateur.position))
    expect(next.physio.pas).toBeGreaterThan(previous.physio.pas)
    expect(next.sentinelle.position).not.toEqual(previous.sentinelle.position)
    expect(retourAuCamp(next.sentinelle.position).distanceMetres).toBeCloseTo(35, 1)
  })
  it('expose la distance du serpent et isole les scénarios sur un pas', () => {
    const sim = simulation()
    const { evenements } = sim.pas({ scenario: 'serpent' }).sentinelle
    expect(evenements[0]).toMatchObject({ type: 'serpent', distanceMetres: expect.any(Number) })
    expect(sim.pas({ scenario: 'orage' }).sentinelle.evenements).toEqual([{ type: 'orage' }])
    expect(sim.pas({ scenario: 'batterieMuleFaible' }).mule.batterie.valeur).toBeLessThanOrEqual(10)
    expect(sim.pas().mule.batterie.valeur).toBeGreaterThan(10)
  })
  it('situe la mule au camp et signale son rapatriement', () => {
    const sim = simulation()
    expect(sim.pas().mule).toMatchObject({ etat: 'auCamp', position: POSITION_CAMP, chargeKg: 18 })
    sim.pas({ etatMule: 'enRoute' })
    const previous = sim.pas({ etatMule: 'enSuivi' })
    const capteurs = sim.pas({ etatMule: 'enRapatriement' })
    expect(capteurs.explorateur.retour.distanceMetres).toBeLessThan(previous.explorateur.retour.distanceMetres)
    expect(capteurs.mule.position).toEqual(capteurs.explorateur.position)
    expect(capteurs.physio.pas).toEqual(previous.physio.pas)
    expect(evaluerAlertes({ capteurs, horodatage: 12345 })).toContainEqual(expect.objectContaining({ type: 'mule', gravite: 'danger' }))
  })
})

describe('Distance et cap initial', () => {
  it('indique l’arrivée au camp sans direction arbitraire', () => {
    expect(retourAuCamp(POSITION_CAMP)).toEqual({ distanceMetres: 0, capDegres: null })
  })
  it.each([[1, 0, 0], [0, 1, 90], [-1, 0, 180], [0, -1, 270]])(
    'calcule un degré vers (%i, %i) avec le cap %i°', (latitude, longitude, bearing) => {
      const result = retourAuCamp({ latitude: 0, longitude: 0 }, { latitude, longitude })
      expect(result.distanceMetres).toBeCloseTo(111_194.93, 1)
      expect(result.capDegres).toBeCloseTo(bearing, 5)
    })
  it('traverse le méridien 180° par le trajet court', () => {
    const result = retourAuCamp({ latitude: 0, longitude: 179.5 }, { latitude: 0, longitude: -179.5 })
    expect(result.distanceMetres).toBeCloseTo(111_194.93, 1)
    expect(result.capDegres).toBeCloseTo(90, 5)
  })
})
