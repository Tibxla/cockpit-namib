import { PROTOCOLES, type Protocole, type Tache } from './protocoles'

interface Coche {
  readonly protocoleId: string
  readonly tacheId: string
  readonly instant: number
}

export interface EtatChecklists {
  readonly debutSuivi: number | null
  readonly actualiseLe: number | null
  readonly coches: readonly Coche[]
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
  return { debutSuivi: maintenant ?? null, actualiseLe: maintenant ?? null, coches: [] }
}

const DAY = 86_400_000

// Minuit du camp à UTC+2. Le 1er janvier 1970 était un jeudi, trois jours après lundi.
function period(protocol: Protocole, time: number): number {
  const day = Math.floor((time + 7_200_000) / DAY)
  if (protocol.periodicite === 'quotidienne') return day
  if (protocol.periodicite === 'hebdomadaire') return Math.floor((day + 3) / 7)
  return 0
}

function checkInput(state: EtatChecklists, protocol: Protocole, taskId: string, time: number) {
  if (!instantValide(time) || (state.actualiseLe !== null && time < state.actualiseLe)) {
    throw new RangeError('L’horodatage doit suivre la dernière modification.')
  }
  if (!protocol.taches.some(task => task.id === taskId)) throw new RangeError('Tâche inconnue.')
}

function matches(check: Coche, protocol: Protocole, taskId: string, cycle: number) {
  return check.protocoleId === protocol.id && check.tacheId === taskId && period(protocol, check.instant) === cycle
}

export function cocherTache(state: EtatChecklists, protocol: Protocole, taskId: string, time: number): EtatChecklists {
  checkInput(state, protocol, taskId, time)
  const cycle = period(protocol, time)
  const exists = state.coches.some(check => matches(check, protocol, taskId, cycle))
  const coches = exists ? state.coches : [...state.coches, { protocoleId: protocol.id, tacheId: taskId, instant: time }]
  return { debutSuivi: state.debutSuivi ?? time, actualiseLe: time, coches }
}

export function decocherTache(state: EtatChecklists, protocol: Protocole, taskId: string, time: number): EtatChecklists {
  checkInput(state, protocol, taskId, time)
  const cycle = period(protocol, time)
  const coches = state.coches.filter(check => !matches(check, protocol, taskId, cycle))
  return { debutSuivi: state.debutSuivi ?? time, actualiseLe: time, coches }
}

function progress(protocol: Protocole, state: EtatChecklists, cycle: number, time: number): Avancement {
  const checked = new Set(state.coches.filter(check =>
    check.protocoleId === protocol.id && check.instant <= time && period(protocol, check.instant) === cycle,
  ).map(check => check.tacheId))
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
