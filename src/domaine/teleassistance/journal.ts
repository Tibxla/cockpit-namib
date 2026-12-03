import { isMessage, type Message } from './messages'

// Le premier message du journal porte les alertes encore ouvertes avant lui.
// Un accusé archivé empêche une ancienne copie de rouvrir l’alerte lors de la
// réunion des journaux des deux rôles. Les accusés des bilans ne sont pas archivés.
export interface JournalEntry extends Message {
  priorAlerts?: Message[]
}

function chronological(a: Message, b: Message): number {
  return a.at - b.at || a.sequence - b.sequence || a.from.localeCompare(b.from)
}

function isAlert(message: Message): boolean {
  return message.from === 'explorateur' && message.payload.type === 'alerte'
}

function alertArchive(rows: unknown): Message[] {
  return Array.isArray(rows) ? rows.filter(row => isMessage(row) && (isAlert(row) || row.payload.type === 'accuse')) : []
}

export function expandJournal(entries: readonly JournalEntry[]): Message[] {
  const messages = new Map<string, Message>()
  for (const { priorAlerts, ...entry } of entries) {
    for (const row of alertArchive(priorAlerts)) messages.set(row.id, row)
    messages.set(entry.id, entry)
  }
  return [...messages.values()].sort(chronological)
}

export function compactJournal(entries: JournalEntry[]): JournalEntry[] {
  const messages = expandJournal(entries)
  const limit = 64
  if (messages.length <= limit) return messages
  const recent = messages.slice(-limit)
  const prior = new Map<string, Message>()
  const knownAlerts = new Set(messages.filter(isAlert).map(m => m.id))
  for (const entry of entries) {
    for (const row of alertArchive(entry.priorAlerts)) {
      if (row.payload.type === 'accuse') knownAlerts.add(row.payload.messageId)
    }
  }
  const older = messages.slice(0, -limit)
  for (const message of older) {
    if (isAlert(message)) prior.set(message.id, message)
  }
  for (const message of older) {
    if (message.payload.type === 'accuse' && knownAlerts.has(message.payload.messageId)) {
      prior.set(message.payload.messageId, message)
    }
  }
  return prior.size ? [{ ...recent[0]!, priorAlerts: [...prior.values()] }, ...recent.slice(1)] : recent
}
