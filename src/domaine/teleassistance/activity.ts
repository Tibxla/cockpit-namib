import type { Horloge } from '../ports'

export interface AccelerationSample {
  at: number
  magnitude: number // m/s², norme du vecteur, avec ou sans pesanteur constante
}
export interface StepInterval {
  start: number
  end: number
  steps: number // Nombre de pas sur cet intervalle, intervalles sans chevauchement.
}
export interface MotionInput {
  acceleration?: readonly AccelerationSample[]
  steps?: readonly StepInterval[]
}
export interface Activity {
  source: 'accéléromètre' | 'pas'
  index: number
  cadencePerMinute: number | null
  stillMs: number
  immobile: boolean
  observedAt: number
}
interface Interval { start: number; end: number; active: boolean; steps: number }

const minute = 60_000
// Une fenêtre récente de 5 min suffit à constater 3 min d'immobilité continue.
// Deux magnitudes séparées de 10 s maximum et variant d'au moins 0,8 m/s²
// indiquent un mouvement. Un trou de couverture interrompt le suivi immobile.
// Les pas (intervalles de 1 min maximum) servent de repli. 90 pas/min valent
// 100 sur l'indice de cadence. Un dernier relevé vieux de plus de 1 min expire.
export function evaluerActivite(input: MotionInput, clock: Horloge): Activity | null {
  const now = clock.maintenant()
  const start = now - 5 * minute
  const samples = (input.acceleration ?? []).filter(s => s.at >= start && s.at <= now &&
    Number.isFinite(s.magnitude) && s.magnitude >= 0).sort((a, b) => a.at - b.at)
  const intervals: Interval[] = []
  for (let i = 1; i < samples.length; i++) {
    const before = samples[i - 1]!, after = samples[i]!
    if (after.at > before.at && after.at - before.at <= 10_000) {
      intervals.push({ start: before.at, end: after.at, active: Math.abs(after.magnitude - before.magnitude) >= 0.8, steps: 0 })
    }
  }
  const accel = summarize(intervals, 'accéléromètre', now)
  if (accel) return accel
  const steps = (input.steps ?? []).filter(s => s.start >= start && s.end <= now &&
    s.end > s.start && s.end - s.start <= minute && Number.isSafeInteger(s.steps) && s.steps >= 0)
    .sort((a, b) => a.start - b.start)
  return summarize(steps.map(s => ({ ...s, active: s.steps > 0 })), 'pas', now)
}

function summarize(intervals: Interval[], source: Activity['source'], now: number): Activity | null {
  let duration = 0, moving = 0, stillMs = 0, steps = 0
  let observedAt: number | null = null
  for (const interval of intervals) {
    if (observedAt !== null && interval.start < observedAt) continue
    const elapsed = interval.end - interval.start
    if (interval.start !== observedAt || interval.active) stillMs = 0
    if (interval.active) moving += elapsed
    else stillMs += elapsed
    duration += elapsed
    steps += interval.steps
    observedAt = interval.end
  }
  if (observedAt === null || now - observedAt > minute) return null
  const cadencePerMinute = source === 'pas' ? steps * minute / duration : null
  const fraction = cadencePerMinute === null ? moving / duration : cadencePerMinute / 90
  return { source, index: Math.round(100 * Math.min(1, fraction)), cadencePerMinute,
    stillMs, immobile: stillMs >= 3 * minute, observedAt }
}
