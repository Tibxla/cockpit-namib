import type { Horloge, Stockage } from '../ports'
import { isMessage, type Message, type Payload, type StatePayload } from './messages'
import type { Actor } from './rapatriement'
import { compactJournal, expandJournal, type JournalEntry } from './journal'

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
  /** Fournit une valeur unique par émission, y compris après réouverture. */
  createId?: () => string
}

const key = (role: Actor) => 'namib.teleassistance.v1.' + role

function browserId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}

export function creerLiaisonQG({ canal, stockage, horloge, role = 'explorateur', createId = browserId }: LinkOptions) {
  let local: JournalEntry[] = []
  let journalError: Error | null = null
  function report(error: unknown) {
    journalError = error instanceof Error ? error : new Error(String(error))
  }
  function read(role: Actor): JournalEntry[] | null {
    let json: string | null
    try { json = stockage.lire(key(role)) }
    catch (error) { report(error); return null }
    if (json === null) return []
    try {
      const rows: unknown = JSON.parse(json)
      return Array.isArray(rows) ? rows.filter(isMessage) : []
    } catch { return [] }
  }
  // Chaque vue écrit dans sa propre clé. Le QG ouvert après une émission
  // retrouve aussi la clé de l'explorateur si le stockage est partagé.
  function journal(): JournalEntry[] {
    return compactJournal([...(read('explorateur') ?? []), ...(read('qg') ?? []), ...local])
  }

  const subscribers = new Set<(message: Message) => void>()
  let closed = false
  function save(message: Message): boolean {
    const stored = read(role)
    const entries = [...(stored ?? []), ...local]
    const known = expandJournal(entries)
    if (known.some(row => row.id === message.id)) return false
    const { id, sequence, at, from, payload } = message
    const snapshot = structuredClone({ id, sequence, at, from, payload })
    if (snapshot.payload.type === 'accuse') {
      // Un QG ouvert tardivement peut acquitter une alerte lue dans l’autre clé.
      const target = snapshot.payload.messageId
      if (!known.some(row => row.id === target)) {
        const peer = role === 'qg' ? 'explorateur' : 'qg'
        const alert = expandJournal(read(peer) ?? []).find(row => row.id === target && row.payload.type === 'alerte')
        if (alert) entries.push(alert)
      }
    }
    local = compactJournal([...entries, snapshot])
    if (!expandJournal(local).some(row => row.id === snapshot.id)) return false
    if (stored !== null) {
      try { stockage.ecrire(key(role), JSON.stringify(local)) }
      catch (error) { report(error) }
    }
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
      const sequence = Math.max(0, ...journal().map(m => m.sequence)) + 1
      const message = { id: role + ':' + createId(), sequence, from: role, at: horloge.maintenant(), payload }
      if (!isMessage(message)) throw new TypeError('Message QG invalide.')
      if (!save(message)) throw new Error('Message trop ancien pour le journal.')
      // Même si le canal échoue, l'envoi reste disponible dans l'export manuel.
      canal.postMessage(message)
      for (const listener of subscribers) listener(message)
      return message
    },
    journal: () => structuredClone(journal()),
    erreurJournal: (): Error | null => journalError,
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
export function etatVuParQG(journal: readonly Message[], clock: Horloge, startedAt: number): HeadquartersView {
  const now = clock.maintenant()
  if (!Number.isFinite(startedAt) || startedAt > now) throw new RangeError('Début de veille invalide.')
  const records = expandJournal(journal).filter(m => m.at >= startedAt && m.at <= now)
  const incoming = records.filter(m => m.from === 'explorateur')
  const states = incoming.flatMap(m => m.payload.type === 'etat' ? [m.payload] : [])
  const state = states.at(-1) ?? null
  const previous = states.at(-2)?.vigilance
  const vigilance = state?.vigilance ?? null
  const last = incoming.at(-1)
  const lastMessageAgeMs = last ? now - last.at : null
  const since = last?.at ?? startedAt
  const acknowledged = new Set(records.flatMap(m =>
    m.from === 'qg' && m.payload.type === 'accuse' ? [m.payload.messageId] : []))
  const alerts = incoming.flatMap(m =>
    m.payload.type === 'alerte' && !acknowledged.has(m.id) ? [m.payload.text] : [])
  if (vigilance?.level === 'critique') alerts.push('Vigilance critique.')
  else if (vigilance && (vigilance.level === 'en baisse' || vigilance.trend === 'en baisse' ||
    (previous && previous.score - vigilance.score >= 5))) {
    alerts.push('Vigilance en baisse.')
  }
  if (now - since > 15 * 60_000) alerts.push('Explorateur silencieux depuis plus de quinze minutes.')
  return { state, vigilance, lastMessageAgeMs, alerts }
}
