import type { Horloge } from '../ports'
import { evaluerAlertes } from './alertes'
import { meteoPerimee, type Conditions, type Meteo } from './meteo'
import { valeursPhysio, type Physiologie } from './releves'
import type { Capteurs } from './simulateur'

export interface ConseilDepart {
  decision: 'partir' | 'partirAvecPrecautions' | 'reporter'
  raisons: string[]
  /** Heure météo à réévaluer avec la physiologie au moment du départ. */
  prochainCreneau: Conditions | null
}

const requiredWeather = [
  ['temperatureAir', 'température de l’air'], ['hygrometrie', 'hygrométrie'],
  ['rafales', 'rafales'], ['codeMeteo', 'code météo'],
] as const

function missingFields(current: Conditions | null | undefined): string[] {
  return requiredWeather.filter(([key]) => current?.[key] == null).map(([, label]) => label)
}

function coolestHour(meteo: Meteo, now: number): Conditions | null {
  let best: Conditions | null = null
  let lowest = Infinity
  for (const hour of meteo.horaire) {
    if (hour.horodatage <= now || hour.horodatage > now + 24 * 3_600_000) continue
    if (hour.temperatureAir === null || missingFields(hour).length) continue
    // Le bulletin est valide à la décision. Évaluer les dangers projetés pour cette heure.
    const projection = { ...meteo, actuelle: hour, instantReference: hour.horodatage }
    const alerts = evaluerAlertes({ horodatage: hour.horodatage, meteo: projection })
    if (alerts.length || hour.temperatureAir > lowest) continue
    if (hour.temperatureAir === lowest && best && best.horodatage <= hour.horodatage) continue
    best = hour
    lowest = hour.temperatureAir
  }
  return best
}

export function conseilDepart(
  meteo: Meteo | null, physio: Physiologie | null, horloge: Horloge, capteurs?: Capteurs,
): ConseilDepart {
  const now = horloge.maintenant()
  const alerts = evaluerAlertes({ horodatage: now, meteo, physio, capteurs }).filter(a => a.gravite !== 'info')
  const raisons = alerts.map(a => a.titre)
  let decision: ConseilDepart['decision'] = alerts.some(a => a.gravite === 'danger')
    ? 'reporter' : alerts.length ? 'partirAvecPrecautions' : 'partir'
  const current = meteo?.actuelle
  const stale = meteo != null && meteoPerimee(meteo, now)
  const missingPhysio = Object.values(valeursPhysio(now, physio, capteurs?.physio)).includes(null)
  const missing = missingFields(current)
  if (missing.length || stale || missingPhysio) {
    decision = 'reporter'
    if (missing.length) raisons.push(current ? 'Météo actuelle incomplète (' + missing.join(', ') + ').' : 'Météo actuelle indisponible.')
    if (stale) raisons.push('Actualisez le bulletin météo.')
    if (missingPhysio) raisons.push('Actualisez les relevés physiologiques avant le départ.')
  }
  if (!raisons.length) raisons.push('Conditions favorables au départ.')
  return { decision, raisons, prochainCreneau: meteo && !stale ? coolestHour(meteo, now) : null }
}
