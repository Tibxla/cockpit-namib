import type { Horloge } from '../ports'
import { evaluerAlertes } from './alertes'
import { DUREE_VALIDITE_METEO_MS, type Conditions, type Meteo } from './meteo'
import type { Physiologie } from './releves'
import type { Capteurs } from './simulateur'

export interface ConseilDepart {
  decision: 'partir' | 'partirAvecPrecautions' | 'reporter'
  raisons: string[]
  /** Heure météo à réévaluer avec la physiologie au moment du départ. */
  prochainCreneau: Conditions | null
}

function complete(current: Conditions | null | undefined): current is Conditions & { temperatureAir: number } {
  return current != null && current.temperatureAir !== null && current.hygrometrie !== null
    && current.rafales !== null && current.codeMeteo !== null
}

function coolestHour(meteo: Meteo, now: number): Conditions | null {
  let best: (Conditions & { temperatureAir: number }) | null = null
  for (const hour of meteo.horaire) {
    if (!complete(hour) || hour.horodatage <= now || hour.horodatage > now + 24 * 3_600_000) continue
    const alerts = evaluerAlertes({ horodatage: hour.horodatage, meteo: { ...meteo, actuelle: hour } })
    if (alerts.length === 0 && (!best || hour.temperatureAir < best.temperatureAir
      || (hour.temperatureAir === best.temperatureAir && hour.horodatage < best.horodatage))) best = hour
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
  const stale = current != null && now - current.horodatage > DUREE_VALIDITE_METEO_MS
  if (!complete(current) || stale || !(physio ?? capteurs?.physio)) {
    decision = 'reporter'
    if (!complete(current)) raisons.push('Météo actuelle incomplète.')
    if (stale) raisons.push('Météo de plus de trois heures.')
    if (!(physio ?? capteurs?.physio)) raisons.push('Relevés physiologiques indisponibles.')
  }
  if (!raisons.length) raisons.push('Conditions favorables au départ.')
  return { decision, raisons, prochainCreneau: meteo && !stale ? coolestHour(meteo, now) : null }
}
