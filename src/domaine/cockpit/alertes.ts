import { meteoPerimee, type Conditions, type Meteo } from './meteo'
import { valeursPhysio, type Physiologie } from './releves'
import type { Capteurs } from './simulateur'

export type TypeAlerte = 'chaleur' | 'coupChaleur' | 'orage' | 'ventSable' | 'serpent' | 'mule' | 'batterie' | 'deshydratation' | 'meteoIndisponible'
export type Gravite = 'info' | 'attention' | 'danger'
export interface Alerte {
  id: string
  type: TypeAlerte
  gravite: Gravite
  titre: string
  consigne: string
  horodatage: number
  vibrer: boolean
  sonner: boolean
  motifVibrationMs: number[]
}

export interface ContexteAlertes {
  horodatage: number
  meteo?: Meteo | null
  physio?: Physiologie | null
  capteurs?: Capteurs
}

const rank = { danger: 2, attention: 1, info: 0 }
const hour = 3_600_000
function storm(code: number | null): boolean {
  return code !== null && code >= 95 && code <= 99
}

// Indice de chaleur à l’ombre (NWS, équation de Rothfusz et corrections d’humidité).
// https://www.wpc.ncep.noaa.gov/html/heatindex_equation.shtml
function heatIndex(celsius: number, humidity: number): number {
  const t = celsius * 1.8 + 32
  const h = humidity
  const simple = (t + 0.5 * (t + 61 + (t - 68) * 1.2 + h * 0.094)) / 2
  let index = simple
  if (simple >= 80) {
    index = -42.379 + 2.04901523*t + 10.14333127*h - 0.22475541*t*h
      - 0.00683783*t*t - 0.05481717*h*h + 0.00122874*t*t*h
      + 0.00085282*t*h*h - 0.00000199*t*t*h*h
    if (h < 13 && t >= 80 && t <= 112) index -= (13-h)/4 * Math.sqrt((17-Math.abs(t-95))/17)
    if (h > 85 && t >= 80 && t <= 87) index += (h-85)/10 * (87-t)/5
  }
  return (index - 32) / 1.8
}

function above(value: number | null | undefined, attention: number, danger: number): Gravite | null {
  if (value == null || value < attention) return null
  return value >= danger ? 'danger' : 'attention'
}

type Signal = (type: TypeAlerte, gravity: Gravite | null, title: string, instruction: string, id?: string, time?: number) => void

// Air 35/40 °C, sol 50/60 °C, indice à l’ombre 35/41 °C.
// Les seuils indépendants préservent l’alerte par chaleur sèche ou sol brûlant.
function airAlerts(air: number | null, humidity: number | null, signal: Signal) {
  signal('chaleur', above(air, 35, 40), 'Air très chaud', 'Mettez-vous à l’ombre.')
  if (air !== null && humidity !== null && humidity >= 0 && humidity <= 100) {
    signal('chaleur', above(heatIndex(air, humidity), 35, 41), 'Indice de chaleur élevé', 'Limitez l’effort au soleil.')
  }
}

function weatherAlerts(current: Conditions, signal: Signal) {
  airAlerts(current.temperatureAir, current.hygrometrie, signal)
  // Les rafales de 45/65 km/h signalent un risque de sable soulevé.
  signal('ventSable', above(current.rafales, 45, 65), 'Risque de vent de sable', 'Rejoignez un abri.')
  if (storm(current.codeMeteo)) signal('orage', 'danger', 'Orage en cours', 'Restez à l’abri.')
}

export function evaluerAlertes({ horodatage, meteo, physio, capteurs }: ContexteAlertes): Alerte[] {
  const alerts = new Map<string, Alerte>()
  const signal: Signal = (type, gravite, titre, consigne, id = type, time = horodatage) => {
    if (!gravite) return
    const previous = alerts.get(id)
    if (previous && rank[previous.gravite] >= rank[gravite]) return
    const active = gravite !== 'info'
    alerts.set(id, {
      id, type, gravite, titre, consigne, horodatage: time, vibrer: active, sonner: active,
      motifVibrationMs: gravite === 'danger' ? [300, 120, 300] : active ? [180] : [],
    })
  }
  const current = meteo?.actuelle
  const stale = meteo != null && meteoPerimee(meteo, horodatage)
  if (current && stale) {
    const date = new Date(current.horodatage).toISOString()
    signal('meteoIndisponible', 'info', 'Conditions actuelles indisponibles',
      'Dernière observation du ' + date.slice(0, 10) + ' à ' + date.slice(11, 16) + ' UTC.',
      'meteoIndisponible', current.horodatage)
  } else if (current) {
    weatherAlerts(current, signal)
  }
  const slot = meteo?.horaire.find(h => h.horodatage <= horodatage && horodatage < h.horodatage + hour)
  if (!stale && slot && (!meteo?.actuelle || meteo.actuelle.horodatage < slot.horodatage)) {
    weatherAlerts(slot, (type, gravity, title, instruction) => {
      signal(type, gravity, type === 'orage' ? 'Orage prévu' : title + ' (prévision)', instruction)
    })
  }
  if (!stale && meteo?.horaire.some(h => h.horodatage > horodatage && h.horodatage <= horodatage + hour && storm(h.codeMeteo))) {
    signal('orage', 'danger', 'Orage dans l’heure', 'Reportez la sortie.')
  }
  if (physio || capteurs) {
    const body = valeursPhysio(horodatage, physio, capteurs?.physio)
    // Paliers de démonstration pour l’effort et la réserve hydrique simulés.
    const instruction = 'Arrêtez l’effort. Rafraîchissez-vous et alertez le QG.'
    signal('coupChaleur', above(body.temperatureCorporelle, 38, 39.5), 'Température corporelle élevée', instruction)
    signal('coupChaleur', above(body.frequenceCardiaque, 120, 150), 'Fréquence cardiaque élevée', instruction)
    const reserve = body.hydratation
    signal('deshydratation', reserve === null ? null : reserve <= 20 ? 'danger' : reserve <= 40 ? 'attention' : null,
      'Réserve d’hydratation basse', 'Faites une pause à l’ombre.')
  }
  if (capteurs) {
    airAlerts(capteurs.environnement.temperatureAir.valeur, null, signal)
    signal('chaleur', above(capteurs.environnement.temperatureSol.valeur, 50, 60), 'Sol brûlant', 'Évitez le contact avec le sol.')
    for (const event of capteurs.sentinelle.evenements) {
      if (event.type === 'orage') signal('orage', 'danger', 'Orage signalé', 'Restez à l’abri.')
      else signal('serpent', 'danger', 'Serpent à ' + event.distanceMetres + ' m de la sentinelle', 'Gardez vos distances.')
    }
    for (const robot of ['mule', 'sentinelle'] as const) {
      const charge = capteurs[robot].batterie.valeur
      signal('batterie', charge <= 10 ? 'danger' : charge <= 20 ? 'attention' : null,
        'Batterie de la ' + robot + ' faible', 'Prévoyez la recharge au camp.', 'batterie-' + robot)
    }
    if (capteurs.mule.etat === 'enRapatriement') {
      signal('mule', 'danger', 'Rapatriement en cours', 'Restez avec la mule.')
    } else if (capteurs.mule.etat === 'enRoute') {
      signal('mule', 'info', 'Mule en route', 'Attendez son arrivée.')
    }
  }
  return [...alerts.values()].sort((a, b) => rank[b.gravite] - rank[a.gravite])
}
