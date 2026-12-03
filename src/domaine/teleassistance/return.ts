import type { Vigilance } from './vigilance'

export type Actor = 'explorateur' | 'qg'
export type Destination = 'camp' | 'hélisurface'
type Proposal = {
  destination: Destination
  reason: 'Absence de réponse.' | 'Vigilance critique persistante.'
  proposedAt: number
}
type Confirmed = Proposal & { confirmedBy: Actor | 'automatique' }
export type ReturnOrder =
  | { status: 'aucun' }
  | (Proposal & { status: 'propose' | 'annule'; at: number })
  | (Confirmed & { status: 'confirme' | 'en route' | 'arrive'; at: number })

export type ReturnAction =
  | { type: 'confirmer'; by: Actor }
  | { type: 'annuler' | 'partir' | 'arriver' }

// Une annulation reste possible jusqu’au départ de la mule. Les états
// « annule » et « arrive » terminent cet ordre.
export function transitionRapatriement(order: ReturnOrder, action: ReturnAction, at: number): ReturnOrder {
  if (order.status === 'aucun' || !Number.isFinite(at) || at < order.at) {
    throw new RangeError('Transition de rapatriement impossible.')
  }
  if (action.type === 'confirmer' && order.status === 'propose') {
    return { ...order, status: 'confirme', confirmedBy: action.by, at }
  }
  if (action.type === 'annuler' && (order.status === 'propose' || order.status === 'confirme')) {
    return { ...order, status: 'annule', at }
  }
  if (action.type === 'partir' && order.status === 'confirme') return { ...order, status: 'en route', at }
  if (action.type === 'arriver' && order.status === 'en route') return { ...order, status: 'arrive', at }
  throw new RangeError('Transition de rapatriement impossible.')
}

export interface ReturnInput {
  order: ReturnOrder
  now: number
  evaluations: readonly Vigilance[]
  campKm: number
  helipadKm: number
  // Inclut aussi une prise de contact explicite de l'explorateur.
  lastExplorerResponseAt?: number
}

function latestObservation(evaluation: Vigilance): number {
  return Math.max(evaluation.reactions.observedAt ?? -Infinity, evaluation.activity?.observedAt ?? -Infinity)
}

// Deux sollicitations successives manquées, ou une série critique portant sur
// des observations distinctes espacées d'au moins 1 min, déclenchent un ordre.
// En l'absence de réponse, priorité à l'hélisurface jusqu'à 1,5 × la distance
// du camp. Sinon la mule gagne le site le plus proche (camp en cas d'égalité).
// Après 2 min sans réponse depuis la proposition, confirmation automatique.
// L'interface rappelle cette fonction à l'échéance, même sans nouveau relevé.
export function evaluerRapatriement(input: ReturnInput): ReturnOrder {
  const { order, now } = input
  if (!Number.isFinite(now)) throw new RangeError('Horodatage invalide.')
  if (order.status !== 'aucun' && order.status !== 'propose') return order
  const history = input.evaluations.filter(v => v.at <= now).sort((a, b) => a.at - b.at)
  if (order.status === 'propose') {
    if (now < order.proposedAt + 120_000) return order
    const responded = (at: number | null | undefined) => at != null && at >= order.proposedAt && at <= now
    // La réponse qui a servi au bilan initial précède la proposition.
    if (responded(input.lastExplorerResponseAt) || history.some(v => v.at > order.proposedAt &&
        v.reactions.lastAnswerAt !== null && v.reactions.lastAnswerAt > order.proposedAt)) return order
    return { ...order, status: 'confirme', confirmedBy: 'automatique', at: now }
  }
  const latest = history.at(-1)
  if (!latest) return order
  const contact = input.lastExplorerResponseAt
  const renewedContact = contact !== undefined && contact <= now && latest.reactions.observedAt !== null &&
    contact >= latest.reactions.observedAt
  const missed = latest.reactions.consecutiveMisses >= 2 && !renewedContact
  let persistent = false
  if (latest.level === 'critique') {
    const latestAt = latestObservation(latest)
    for (let i = history.length - 2; i >= 0; i--) {
      const earlier = history[i]!
      if (earlier.level !== 'critique') break
      const earlierAt = latestObservation(earlier)
      if (Number.isFinite(earlierAt) && latestAt - earlierAt >= 60_000 && latest.at - earlier.at >= 60_000) {
        persistent = true
        break
      }
    }
  }
  if (!missed && !persistent) return order
  const { campKm, helipadKm } = input
  if (![campKm, helipadKm].every(km => Number.isFinite(km) && km >= 0)) throw new RangeError('Distance invalide.')
  const preferHelipad = helipadKm < campKm || (missed && helipadKm <= 1.5 * campKm)
  return { status: 'propose', proposedAt: now, at: now, destination: preferHelipad ? 'hélisurface' : 'camp',
    reason: missed ? 'Absence de réponse.' : 'Vigilance critique persistante.' }
}
