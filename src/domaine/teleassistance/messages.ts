import type { Actor, ReturnOrder } from './rapatriement'
import type { Vigilance } from './vigilance'

export interface Position { latitude: number; longitude: number }
export interface StatePayload {
  type: 'etat'
  vigilance: Pick<Vigilance, 'score' | 'level' | 'trend'>
  reactionObservedAt?: number | null
  activityObservedAt?: number | null
  medianReactionMs: number | null
  activityIndex: number | null
  cadencePerMinute: number | null
  position: Position | null
  alerts: readonly string[]
}
export function creerEtatQG(vigilance: Vigilance, position: Position | null, alerts: readonly string[]): StatePayload {
  return {
    type: 'etat',
    vigilance: { score: vigilance.score, level: vigilance.level, trend: vigilance.trend },
    reactionObservedAt: vigilance.reactions.observedAt,
    activityObservedAt: vigilance.activity?.observedAt ?? null,
    medianReactionMs: vigilance.reactions.medianMs,
    activityIndex: vigilance.activity?.index ?? null,
    cadencePerMinute: vigilance.activity?.cadencePerMinute ?? null,
    position,
    alerts: [...alerts],
  }
}

export type Payload = StatePayload
  | { type: 'alerte'; text: string }
  | { type: 'rapatriement'; order: ReturnOrder }
  | { type: 'accuse'; messageId: string }

export interface Message {
  id: string
  sequence: number
  at: number
  from: Actor
  payload: Payload
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}
function within(value: unknown, min: number, max = Infinity): boolean {
  return finite(value) && value >= min && value <= max
}
function oneOf(value: unknown, choices: readonly string[]): boolean {
  return typeof value === 'string' && choices.includes(value)
}
function validOrder(value: unknown): boolean {
  if (!record(value)) return false
  if (value.status === 'aucun') return true
  if (!finite(value.proposedAt) || !within(value.at, value.proposedAt) ||
    !oneOf(value.destination, ['camp', 'hélisurface']) ||
    !oneOf(value.reason, ['Absence de réponse.', 'Vigilance critique persistante.'])) return false
  if (value.status === 'propose' || value.status === 'annule') return true
  return oneOf(value.status, ['confirme', 'en route', 'arrive']) &&
    oneOf(value.confirmedBy, ['explorateur', 'qg', 'automatique'])
}
function validPayload(value: unknown, from: Actor): boolean {
  if (!record(value)) return false
  switch (value.type) {
    case 'accuse': return from === 'qg' && typeof value.messageId === 'string' && value.messageId.length > 0
    case 'alerte': return typeof value.text === 'string' && value.text.trim().length > 0
    case 'rapatriement': return validOrder(value.order)
    case 'etat': {
      const { vigilance, position } = value
      return from === 'explorateur' && record(vigilance) && within(vigilance.score, 0, 100) &&
        oneOf(vigilance.level, ['bon', 'en baisse', 'critique']) &&
        oneOf(vigilance.trend, ['inconnue', 'stable', 'en hausse', 'en baisse']) &&
        (value.reactionObservedAt == null || finite(value.reactionObservedAt)) &&
        (value.activityObservedAt == null || finite(value.activityObservedAt)) &&
        (value.activityIndex === null || within(value.activityIndex, 0, 100)) &&
        (value.medianReactionMs === null || within(value.medianReactionMs, 0)) &&
        (value.cadencePerMinute === null || within(value.cadencePerMinute, 0)) &&
        (position === null || (record(position) && within(position.latitude, -90, 90) && within(position.longitude, -180, 180))) &&
        Array.isArray(value.alerts) && value.alerts.every(a => typeof a === 'string')
    }
    default: return false
  }
}
export function isMessage(value: unknown): value is Message {
  return record(value) && (value.from === 'explorateur' || value.from === 'qg') &&
    finite(value.at) && finite(value.sequence) && Number.isSafeInteger(value.sequence) && value.sequence > 0 &&
    typeof value.id === 'string' && (value.id === value.from + '-' + value.sequence ||
      (value.id.startsWith(value.from + ':') && value.id.length > value.from.length + 1)) &&
    validPayload(value.payload, value.from)
}
