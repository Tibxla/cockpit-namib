import { PROTOCOLES, type Protocole, type Tache } from './protocoles'

export interface OperationTache {
  readonly protocoleId: string
  readonly tacheId: string
  readonly instant: number
  readonly cochee: boolean
}

export interface EtatChecklists {
  readonly debutSuivi: number | null
  readonly actualiseLe: number | null
  readonly operations: readonly OperationTache[]
}

export interface Avancement {
  readonly faites: number
  readonly total: number
  readonly pourcentage: number
  readonly critiquesRestantes: readonly Tache[]
  readonly realise: boolean
}

export function instantValide(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

export function creerEtat(maintenant?: number): EtatChecklists {
  if (maintenant !== undefined && !instantValide(maintenant)) throw new RangeError('Horodatage invalide.')
  return { debutSuivi: maintenant ?? null, actualiseLe: maintenant ?? null, operations: [] }
}

const DAY = 86_400_000

// Minuit du camp à UTC+2. Le 1er janvier 1970 était un jeudi, trois jours après lundi.
function period(protocol: Protocole, time: number): number {
  const day = Math.floor((time + 7_200_000) / DAY)
  if (protocol.periodicite === 'quotidienne') return day
  if (protocol.periodicite === 'hebdomadaire') return Math.floor((day + 3) / 7)
  return 0
}

function setTask(state: EtatChecklists, protocol: Protocole, taskId: string, time: number, checked: boolean): EtatChecklists {
  if (!instantValide(time)) throw new RangeError('Horodatage invalide.')
  if (!protocol.taches.some(task => task.id === taskId)) throw new RangeError('Tâche inconnue.')
  const operation = { protocoleId: protocol.id, tacheId: taskId, instant: time, cochee: checked }
  const debutSuivi = Math.min(state.debutSuivi ?? time, time)
  return { debutSuivi, actualiseLe: time, operations: [...state.operations, operation] }
}

export function cocherTache(state: EtatChecklists, protocol: Protocole, taskId: string, time: number): EtatChecklists {
  return setTask(state, protocol, taskId, time, true)
}

export function decocherTache(state: EtatChecklists, protocol: Protocole, taskId: string, time: number): EtatChecklists {
  return setTask(state, protocol, taskId, time, false)
}

function progress(protocol: Protocole, state: EtatChecklists, cycle: number, time: number): Avancement {
  const checked = new Set<string>()
  for (const op of state.operations) {
    if (op.protocoleId !== protocol.id || op.instant > time || period(protocol, op.instant) !== cycle) continue
    if (op.cochee) checked.add(op.tacheId)
    else checked.delete(op.tacheId)
  }
  const remaining = protocol.taches.filter(task => !checked.has(task.id))
  const total = protocol.taches.length
  const faites = total - remaining.length
  return {
    faites, total, pourcentage: total ? Math.round(100 * faites / total) : 0,
    critiquesRestantes: remaining.filter(task => task.critique), realise: total > 0 && faites === total,
  }
}

export function avancement(protocol: Protocole, state: EtatChecklists, time = state.actualiseLe ?? 0): Avancement {
  if (!instantValide(time)) throw new RangeError('Horodatage invalide.')
  return progress(protocol, state, period(protocol, time), time)
}

export function protocolesDus(state: EtatChecklists, time: number): readonly Protocole[] {
  return PROTOCOLES.filter(protocol => !avancement(protocol, state, time).realise)
}

export function resumerProtocoles(state: EtatChecklists, time: number) {
  const due = protocolesDus(state, time)
  const overdue = due.filter(protocol => {
    if (state.debutSuivi === null) return false
    const cycle = period(protocol, time)
    return period(protocol, state.debutSuivi) < cycle && !progress(protocol, state, cycle - 1, time).realise
  })
  return { dus: due.length, enRetard: overdue.length, realises: PROTOCOLES.length - due.length }
}
