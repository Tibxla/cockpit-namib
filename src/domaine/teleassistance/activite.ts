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

export interface MotionCoverage {
  acceleration: Interval[]
  footfalls: Interval[]
}

const minute = 60_000
// Une fenêtre récente de 5 min suffit à constater 3 min d'immobilité continue.
// Sur chaque seconde, une amplitude d'au moins 0,8 m/s² indique du mouvement.
// On inclut la magnitude qui précède le premier échantillon de la seconde.
// Un écart de plus de 10 s interrompt la couverture de l'accéléromètre.
// Pour les pas, 90 pas/min valent 100. Chaque intervalle couvre au plus 1 min.
// L'indice retient le mouvement détecté par l'un ou l'autre capteur frais
// (dernier relevé de 1 min au plus). Un pas interrompt aussi l'immobilité.
export function evaluerActivite(input: MotionInput, clock: Horloge): Activity | null {
  const now = clock.maintenant()
  return coveredActivity(motionCoverage(input, now), now)
}

export function motionCoverage(input: MotionInput, now: number): MotionCoverage {
  const start = now - 5 * minute
  const samples = (input.acceleration ?? []).filter(s => s.at >= start && s.at <= now &&
    Number.isFinite(s.magnitude) && s.magnitude >= 0).sort((a, b) => a.at - b.at)
  const intervals: Interval[] = []
  let minimum = 0, maximum = 0
  for (let i = 1; i < samples.length; i++) {
    const before = samples[i - 1]!, after = samples[i]!
    if (after.at <= before.at || after.at - before.at > 10_000) continue
    let cursor = before.at
    while (cursor < after.at) {
      const boundary = (Math.floor(cursor / 1000) + 1) * 1000
      const end = Math.min(boundary, after.at)
      let window = intervals.at(-1)
      if (!window || window.end !== cursor || cursor % 1000 === 0) {
        window = { start: cursor, end, active: false, steps: 0 }
        intervals.push(window)
        minimum = maximum = before.magnitude
      }
      // La nouvelle magnitude appartient seulement à la fenêtre où elle est observée.
      if (end === after.at) {
        minimum = Math.min(minimum, before.magnitude, after.magnitude)
        maximum = Math.max(maximum, before.magnitude, after.magnitude)
      }
      window.end = end
      window.active = maximum - minimum >= 0.8
      cursor = end
    }
  }
  const steps = (input.steps ?? []).filter(s => s.start >= start && s.end <= now &&
    s.end > s.start && s.end - s.start <= minute && Number.isSafeInteger(s.steps) && s.steps >= 0)
    .sort((a, b) => a.start - b.start)
  const footfalls: Interval[] = []
  for (const interval of steps) {
    if (interval.start >= (footfalls.at(-1)?.end ?? -Infinity)) {
      footfalls.push({ ...interval, active: interval.steps > 0 })
    }
  }
  return { acceleration: intervals, footfalls }
}

export function coveredActivity(coverage: MotionCoverage, now: number, since = -Infinity): Activity | null {
  const start = Math.max(since, now - 5 * minute)
  const intervals = coverage.acceleration.filter(i => i.start >= start)
  const footfalls = coverage.footfalls.filter(i => i.start >= start)
  const accel = summarize(intervals, 'accéléromètre', now)
  const pedometer = summarize(footfalls, 'pas', now)
  const latest = accel && (!pedometer || accel.observedAt >= pedometer.observedAt) ? accel : pedometer
  if (!latest) return null
  let stillSince = latest.observedAt
  for (const interval of [...intervals, ...footfalls].sort((a, b) => b.end - a.end)) {
    if (interval.end < stillSince) break
    if (interval.active) {
      stillSince = interval.end
      break
    }
    stillSince = Math.min(stillSince, interval.start)
  }
  const stillMs = latest.observedAt - stillSince
  return { ...latest, index: Math.max(accel?.index ?? 0, pedometer?.index ?? 0),
    cadencePerMinute: pedometer?.cadencePerMinute ?? null, stillMs, immobile: stillMs >= 3 * minute }
}

function summarize(intervals: Interval[], source: Activity['source'], now: number) {
  const observedAt = intervals.at(-1)?.end
  if (observedAt === undefined || now - observedAt > minute) return null
  let duration = 0, moving = 0, steps = 0
  for (const interval of intervals) {
    const elapsed = interval.end - interval.start
    if (interval.active) moving += elapsed
    duration += elapsed
    steps += interval.steps
  }
  const cadencePerMinute = source === 'pas' ? steps * minute / duration : null
  const fraction = cadencePerMinute === null ? moving / duration : cadencePerMinute / 90
  return { source, index: Math.round(100 * Math.min(1, fraction)), cadencePerMinute, observedAt }
}
