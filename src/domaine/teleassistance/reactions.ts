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

export interface ReactionStats {
  medianMs: number | null
  baselineMs: number | null
  differenceMs: number | null
  dispersionMs: number | null
  missedFraction: number | null
  consecutiveMisses: number
  lastAnswerAt: number | null
  observedAt: number | null
}

// Fournir l'historique de la sortie. Les trois premières réponses calibrent la
// référence. Les cinq dernières sollicitations closes décrivent l'état récent.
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
  const recent = closed.slice(-5)
  const delays = recent.flatMap(entry => entry.delay === null ? [] : [entry.delay])
  const medianMs = median(delays)
  let consecutiveMisses = 0
  for (let i = closed.length - 1; i >= 0 && closed[i]!.delay === null; i--) consecutiveMisses++
  return {
    medianMs, baselineMs,
    differenceMs: medianMs !== null && baselineMs !== null ? medianMs - baselineMs : null,
    dispersionMs: medianMs === null ? null : median(delays.map(delay => Math.abs(delay - medianMs))),
    missedFraction: recent.length ? (recent.length - delays.length) / recent.length : null,
    consecutiveMisses,
    lastAnswerAt: answers.reduce<number | null>((latest, entry) => Math.max(latest ?? entry.at, entry.at), null),
    observedAt: recent.length ? Math.max(...recent.map(entry => entry.at)) : null,
  }
}
