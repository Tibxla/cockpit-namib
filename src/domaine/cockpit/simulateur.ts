import type { Horloge } from '../ports'
import { POSITION_CAMP, retourAuCamp, type Position } from './navigation'
import { creerReleve, type Physiologie, type Releve } from './releves'

export type Scenario = 'serpent' | 'orage' | 'coupChaleur' | 'batterieMuleFaible'
export type EtatMule = 'auCamp' | 'enRoute' | 'enSuivi' | 'enRapatriement'
export type EvenementCapteur = { type: 'serpent', distanceMetres: number } | { type: 'orage' }

export interface Capteurs {
  source: 'simule'
  horodatage: number
  explorateur: { position: Position, retour: ReturnType<typeof retourAuCamp> }
  sentinelle: { position: Position, batterie: Releve<'chargeBatterie'>, evenements: EvenementCapteur[] }
  mule: { position: Position, batterie: Releve<'chargeBatterie'>, etat: EtatMule, chargeKg: number }
  environnement: { temperatureAir: Releve<'temperatureAir'>, temperatureSol: Releve<'temperatureSol'> }
  physio: Physiologie
}

function nearby(east: number, north: number): Position {
  return {
    latitude: POSITION_CAMP.latitude + north / 111_195,
    longitude: POSITION_CAMP.longitude + east / (111_195 * Math.cos(POSITION_CAMP.latitude * Math.PI / 180)),
  }
}

export function creerSimulateur({ graine, horloge }: { graine: number, horloge: Horloge }) {
  let seed = graine >>> 0
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  let tick = 0
  let steps = 0
  let hydration = 96
  let sentinelBattery = 98
  let muleBattery = 95
  let body = 37
  let east = 0
  let north = 0
  let muleEast = 0
  let muleNorth = 0

  return {
    pas(options: { temperatureAir?: number, scenario?: Scenario, etatMule?: EtatMule } = {}): Capteurs {
      const time = horloge.maintenant()
      const air = options.temperatureAir ?? 30 + 6 * Math.sin(tick / 12)
      const heat = Math.max(0, air - 25)
      const state = options.etatMule ?? (tick < 2 ? 'auCamp' : tick < 5 ? 'enRoute' : 'enSuivi')
      const walking = state === 'enRapatriement' ? 0 : 24 + Math.floor(random() * 20)
      steps += walking
      hydration = Math.max(0, hydration - 0.1 - heat * 0.018)
      body += (37 + Math.min(3, heat * 0.09) - body) * 0.22
      sentinelBattery = Math.max(0, sentinelBattery - 0.08)
      muleBattery = Math.max(0, muleBattery - 0.12)
      const events: EvenementCapteur[] = []
      if (options.scenario === 'serpent' || (!options.scenario && random() < 0.035)) {
        events.push({ type: 'serpent', distanceMetres: 3 + Math.floor(random() * 18) })
      }
      if (options.scenario === 'orage') events.push({ type: 'orage' })
      const round = (value: number) => Math.round(value * 10) / 10
      const phase = ++tick * 0.17
      if (state === 'enRapatriement') {
        // La mule transporte l’explorateur de 40 m vers le camp à chaque pas.
        const remaining = Math.max(0, 1 - 40 / Math.max(1, Math.hypot(east, north)))
        east *= remaining
        north *= remaining
      } else {
        east += walking * 0.75 * Math.cos(phase)
        north += walking * 0.75 * Math.sin(phase)
      }
      if (state === 'auCamp') {
        muleEast = muleNorth = 0
      } else if (state === 'enRoute') {
        const progress = Math.min(1, 45 / Math.max(1, Math.hypot(east - muleEast, north - muleNorth)))
        muleEast += (east - muleEast) * progress
        muleNorth += (north - muleNorth) * progress
      } else {
        muleEast = east
        muleNorth = north
      }
      const position = nearby(east, north)
      const heatStroke = options.scenario === 'coupChaleur'
      return {
        source: 'simule', horodatage: time, explorateur: { position, retour: retourAuCamp(position) },
        sentinelle: {
          position: nearby(35 * Math.cos(phase), 35 * Math.sin(phase)),
          batterie: creerReleve('chargeBatterie', round(sentinelBattery), time, 'simule'), evenements: events,
        },
        mule: {
          position: nearby(muleEast, muleNorth), etat: state, chargeKg: 18,
          batterie: creerReleve('chargeBatterie', options.scenario === 'batterieMuleFaible' ? 8 : round(muleBattery), time, 'simule'),
        },
        environnement: {
          temperatureAir: creerReleve('temperatureAir', round(air), time, 'simule'),
          temperatureSol: creerReleve('temperatureSol', round(Math.min(70, air + heat * 0.9 + random())), time, 'simule'),
        },
        physio: {
          frequenceCardiaque: creerReleve('frequenceCardiaque', heatStroke ? 148 : Math.round(80 + heat * 2 + random() * 5), time, 'simule'),
          temperatureCorporelle: creerReleve('temperatureCorporelle', heatStroke ? 40.2 : round(body), time, 'simule'),
          hydratation: creerReleve('hydratation', round(hydration), time, 'simule'), pas: steps,
        },
      }
    },
  }
}
