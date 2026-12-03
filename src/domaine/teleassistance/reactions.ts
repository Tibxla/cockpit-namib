import type { Horloge } from '../ports'

export interface Prompt {
  appearedAt: number
  deadlineAt: number
  answeredAt: number | null
}

export function ouvrirSollicitation(clock: Horloge, timeoutMs = 15_000): Prompt {
  const appearedAt = clock.maintenant()
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new RangeError('Délai de réponse invalide.')
  return { appearedAt, deadlineAt: appearedAt + timeoutMs, answeredAt: null }
}

// L'échéance est exclusive. Une réponse tardive laisse la sollicitation manquée.
export function repondreSollicitation(prompt: Prompt, clock: Horloge): Prompt {
  const now = clock.maintenant()
  if (prompt.answeredAt !== null || now < prompt.appearedAt || now >= prompt.deadlineAt) return prompt
  return { ...prompt, answeredAt: now }
}

function median(values: readonly number[]): number | null {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

export interface ReactionObservation { at: number; delay: number | null }
export const reactionWindowMs = 15 * 60_000

export interface ReactionStats {
  recent?: readonly ReactionObservation[]
  medianMs: number | null
  baselineMs: number | null
  differenceMs: number | null
  dispersionMs: number | null
  missedFraction: number | null
  consecutiveMisses: number
  penultimateMissAt: number | null
  lastAnswerAt: number | null
  /** Dernière réponse ou échéance connue, même périmée pour le score. */
  observedAt: number | null
}

// Fournir l'historique de la sortie. Les trois premières réponses calibrent la
// référence. Le score retient les cinq dernières clôtures dans les 15 min
// écoulées (cycle normal de 10 min et 5 min de marge).
// La dispersion est la médiane des écarts absolus à la médiane (MAD).
export function statistiquesReactions(prompts: readonly Prompt[], clock: Horloge): ReactionStats {
  const now = clock.maintenant()
  const closed = prompts.flatMap<{ appearedAt: number; at: number; delay: number | null }>(prompt => {
    const { appearedAt, deadlineAt, answeredAt } = prompt
    if (!Number.isFinite(appearedAt) || !Number.isFinite(deadlineAt) ||
        appearedAt > now || deadlineAt <= appearedAt) return []
    if (answeredAt !== null && answeredAt >= appearedAt && answeredAt < deadlineAt && answeredAt <= now) {
      return [{ appearedAt, at: answeredAt, delay: answeredAt - appearedAt }]
    }
    return deadlineAt <= now ? [{ appearedAt, at: deadlineAt, delay: null }] : []
  }).sort((a, b) => a.appearedAt - b.appearedAt)
  const answers = closed.filter(entry => entry.delay !== null)
  const baselineMs = answers.length >= 3 ? median(answers.slice(0, 3).map(entry => entry.delay!)) : null
  closed.sort((a, b) => a.at - b.at)
  const fresh = closed.filter(entry => now - entry.at <= reactionWindowMs)
  const recent = fresh.slice(-5)
  let consecutiveMisses = 0
  for (let i = fresh.length - 1; i >= 0 && fresh[i]!.delay === null; i--) consecutiveMisses++
  return {
    ...reactionScoreInputs(recent, baselineMs),
    recent: recent.map(({ at, delay }) => ({ at, delay })),
    consecutiveMisses,
    penultimateMissAt: consecutiveMisses >= 2 ? fresh.at(-2)!.at : null,
    lastAnswerAt: answers.reduce<number | null>((latest, entry) => Math.max(latest ?? entry.at, entry.at), null),
    observedAt: closed.at(-1)?.at ?? null,
  }
}

export function reactionScoreInputs(recent: readonly ReactionObservation[], baselineMs: number | null) {
  const delays = recent.flatMap(entry => entry.delay === null ? [] : [entry.delay])
  const medianMs = median(delays)
  return {
    medianMs, baselineMs,
    differenceMs: medianMs !== null && baselineMs !== null ? medianMs - baselineMs : null,
    dispersionMs: medianMs === null ? null : median(delays.map(delay => Math.abs(delay - medianMs))),
    missedFraction: recent.length ? (recent.length - delays.length) / recent.length : null,
  }
}
