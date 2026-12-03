import type { Horloge, Stockage } from '../ports'
import { isMessage, type Message, type Payload, type StatePayload } from './messages'
import type { Actor } from './return'

type Listener = (event: { data: unknown }) => void
export interface Channel {
  postMessage(message: Message): void
  addEventListener(type: 'message', listener: Listener): void
  removeEventListener(type: 'message', listener: Listener): void
}
export interface LinkOptions {
  canal: Channel
  stockage: Stockage
  horloge: Horloge
  role?: Actor // Un rédacteur par rôle, l'explorateur par défaut.
}

const journalLimit = 64
const key = (role: Actor) => 'namib.teleassistance.v1.' + role
function chronological(a: Message, b: Message): number {
  return a.at - b.at || a.sequence - b.sequence || a.from.localeCompare(b.from)
}

export function creerLiaisonQG({ canal, stockage, horloge, role = 'explorateur' }: LinkOptions) {
  function read(role: Actor): Message[] {
    const json = stockage.lire(key(role))
    if (json === null) return []
    try {
      const rows: unknown = JSON.parse(json)
      return Array.isArray(rows) ? rows.filter(isMessage) : []
    } catch { return [] }
  }
  // Chaque vue écrit dans sa propre clé. Le QG ouvert après une émission
  // retrouve aussi la clé de l'explorateur si le stockage est partagé.
  function journal(): Message[] {
    const records = [...read('explorateur'), ...read('qg')]
    return [...new Map(records.map(m => [m.id, m])).values()].sort(chronological).slice(-journalLimit)
  }

  const subscribers = new Set<(message: Message) => void>()
  let closed = false
  function save(message: Message): boolean {
    const local = read(role)
    if (local.some(row => row.id === message.id)) return false
    const rows = [...local, message].sort(chronological).slice(-journalLimit)
    if (!rows.includes(message)) return false
    stockage.ecrire(key(role), JSON.stringify(rows))
    return true
  }
  const receive: Listener = ({ data }) => {
    if (isMessage(data) && save(data)) {
      for (const listener of subscribers) listener(data)
    }
  }
  canal.addEventListener('message', receive)
  return {
    emettre(payload: Payload): Message {
      if (closed) throw new Error('Liaison fermée.')
      // Le numéro départage les émissions à la même milliseconde et les accusés.
      const sequence = Math.max(0, ...read(role).map(m => m.sequence),
        ...read(role === 'qg' ? 'explorateur' : 'qg').map(m => m.sequence)) + 1
      const message = { id: role + '-' + sequence, sequence, from: role, at: horloge.maintenant(), payload }
      if (!isMessage(message)) throw new TypeError('Message QG invalide.')
      if (!save(message)) throw new Error('Message trop ancien pour le journal.')
      // Même si le canal échoue, l'envoi reste disponible dans l'export manuel.
      canal.postMessage(message)
      for (const listener of subscribers) listener(message)
      return message
    },
    journal,
    exporterJournal: () => JSON.stringify(journal()),
    abonner(listener: (message: Message) => void) {
      if (closed) throw new Error('Liaison fermée.')
      subscribers.add(listener)
      return () => { subscribers.delete(listener) }
    },
    fermer() {
      closed = true
      canal.removeEventListener('message', receive)
      subscribers.clear()
    },
  }
}

export interface HeadquartersView {
  state: StatePayload | null
  vigilance: StatePayload['vigilance'] | null
  lastMessageAgeMs: number | null
  alerts: string[]
}

// Silence après 15 min sans message de l'explorateur (cycle normal de 10 min
// + 5 min de marge). Un accusé du QG ne remet pas ce délai à zéro.
// startedAt permet de surveiller aussi l'attente de la toute première émission.
export function etatVuParQG(journal: readonly Message[], clock: Horloge, startedAt?: number): HeadquartersView {
  const now = clock.maintenant()
  const incoming = journal.filter(m => m.from === 'explorateur' && m.at <= now).sort(chronological)
  const states = incoming.flatMap(m => m.payload.type === 'etat' ? [m.payload] : [])
  const state = states.at(-1) ?? null
  const previous = states.at(-2)?.vigilance
  const vigilance = state?.vigilance ?? null
  const last = incoming.at(-1)
  const lastMessageAgeMs = last ? now - last.at : null
  const since = last?.at ?? startedAt
  const alerts: string[] = []
  if (vigilance?.level === 'critique') alerts.push('Vigilance critique.')
  else if (vigilance && (vigilance.level === 'en baisse' || vigilance.trend === 'en baisse' ||
    (previous && previous.score - vigilance.score >= 5))) {
    alerts.push('Vigilance en baisse.')
  }
  if (since !== undefined && now - since > 15 * 60_000) alerts.push('Explorateur silencieux depuis plus de quinze minutes.')
  return { state, vigilance, lastMessageAgeMs, alerts }
}
