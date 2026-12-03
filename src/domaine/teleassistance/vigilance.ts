/**
 * Règles du scénario (score en points). On part de 100 et on retire :
 * - jusqu'à 50 pour le ralentissement : +100 % du délai personnel coûte 50 ;
 * - jusqu'à 100 au prorata des sollicitations manquées, car l'absence de
 *   réponse doit rester détectable même sans capteur de mouvement ;
 * - jusqu'à 15 pour l'irrégularité (MAD égale à la référence : 15 points) ;
 * - 10 pour une activité sous 25/100, ou 25 après 3 min immobile.
 * Le dénominateur de réaction a un plancher de 100 ms pour les clics immédiats.
 * Sans aucun relevé, 60 (« en baisse ») appelle un contrôle rapproché.
 * Score ≥ 80 : bon ; 45 à 79 : en baisse ; sous 45 : critique.
 * La tendance compare au dernier score antérieur ; 5 points marquent un changement.
 */
import type { Horloge } from '../ports'
import { evaluerActivite, type Activity, type MotionInput } from './activite'
import { statistiquesReactions, type Prompt, type ReactionStats } from './reactions'

export type Level = 'bon' | 'en baisse' | 'critique'
export type Trend = 'inconnue' | 'stable' | 'en baisse' | 'en hausse'
export interface ScorePoint { at: number; score: number }
export interface VigilanceInput {
  prompts: readonly Prompt[]
  motion?: MotionInput
  history?: readonly ScorePoint[]
}
export interface Vigilance extends ScorePoint {
  level: Level
  trend: Trend
  factors: string[]
  reactions: ReactionStats
  activity: Activity | null
}

export function evaluerVigilance(input: VigilanceInput, clock: Horloge): Vigilance {
  const at = clock.maintenant()
  const instant = { maintenant: () => at }
  const reactions = statistiquesReactions(input.prompts, instant)
  const activity = evaluerActivite(input.motion ?? {}, instant)
  const factors: string[] = []
  let score = 100
  if (reactions.missedFraction) {
    score -= 100 * reactions.missedFraction
    factors.push('Sollicitations manquées.')
  }
  if (reactions.baselineMs !== null) {
    const reference = Math.max(100, reactions.baselineMs)
    if (reactions.differenceMs !== null && reactions.differenceMs > 0) {
      score -= 50 * Math.min(1, reactions.differenceMs / reference)
      factors.push('Réactions plus lentes que d’habitude.')
    }
    if (reactions.dispersionMs) {
      score -= 15 * Math.min(1, reactions.dispersionMs / reference)
      factors.push('Délais de réponse irréguliers.')
    }
  }
  if (activity?.immobile) {
    score -= 25
    factors.push('Explorateur immobile depuis au moins trois minutes.')
  } else if (activity && activity.index < 25) {
    score -= 10
    factors.push('Peu de mouvement détecté.')
  }
  if (reactions.missedFraction === null && (reactions.observedAt !== null || activity === null)) {
    score = Math.min(score, 60)
    factors.push('En attente d’un contrôle de vigilance récent.')
  } else if (!factors.length) {
    factors.push(reactions.baselineMs === null ? 'Référence de réaction en cours.' : 'Réactions habituelles.')
  }
  score = Math.max(0, Math.round(score))
  const level: Level = score >= 80 ? 'bon' : score >= 45 ? 'en baisse' : 'critique'
  let previous: ScorePoint | undefined
  for (const point of input.history ?? []) {
    if (point.at < at && (!previous || point.at > previous.at)) previous = point
  }
  let trend: Trend = 'inconnue'
  if (previous) {
    const change = score - previous.score
    trend = change >= 5 ? 'en hausse' : change <= -5 ? 'en baisse' : 'stable'
  }
  return { at, score, level, trend, factors, reactions, activity }
}

export interface ScheduleState {
  level: Level
  temperatureC?: number
  lastPromptAt?: number
}

// En situation calme : 10 min. Vigilance en baisse : 3 min. Critique : 1 min.
// Dès 40 °C, chaque intervalle est divisé par deux. Une échéance dépassée est
// rendue immédiatement ; rafraîchir la vue ne repousse pas le prochain test.
export function prochaineSollicitation(state: ScheduleState, clock: Horloge): number {
  const now = clock.maintenant()
  const minutes = { bon: 10, 'en baisse': 3, critique: 1 }[state.level]
  const interval = minutes * 60_000 * ((state.temperatureC ?? 0) >= 40 ? 0.5 : 1)
  return Math.max(now, (state.lastPromptAt ?? now) + interval)
}
