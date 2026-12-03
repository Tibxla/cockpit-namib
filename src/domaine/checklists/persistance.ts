import type { Stockage } from '../ports'
import type { Protocole } from './protocoles'
import { cocherTache, creerEtat, decocherTache, instantValide, type EtatChecklists, type OperationTache } from './suivi'

const KEY = 'namib.checklists.v2'
const LEGACY_KEY = 'namib.checklists.v1'

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function restore(value: unknown, legacy: boolean): EtatChecklists {
  if (!record(value)) return creerEtat()
  const { debutSuivi, actualiseLe } = value
  const entries = legacy ? value.coches : value.operations
  if (!Array.isArray(entries) || !instantValide(debutSuivi) || !instantValide(actualiseLe) || actualiseLe < debutSuivi) return creerEtat()
  const operations: OperationTache[] = []
  for (const entry of entries) {
    if (!record(entry)) return creerEtat()
    const { protocoleId, tacheId, instant } = entry
    const cochee = legacy ? true : entry.cochee
    if (typeof protocoleId !== 'string' || typeof tacheId !== 'string' || typeof cochee !== 'boolean'
      || !instantValide(instant) || instant < debutSuivi || (legacy && instant > actualiseLe)) return creerEtat()
    operations.push({ protocoleId, tacheId, instant, cochee })
  }
  return { debutSuivi, actualiseLe, operations }
}

export function chargerEtat(stockage: Stockage): EtatChecklists {
  const current = stockage.lire(KEY)
  const serialized = current ?? stockage.lire(LEGACY_KEY)
  if (serialized !== null) {
    try {
      const value: unknown = JSON.parse(serialized)
      return restore(value, current === null)
    } catch {
      // Une sauvegarde tronquée ne doit pas empêcher l’ouverture de la check-list.
    }
  }
  return creerEtat()
}

export function sauverEtat(stockage: Stockage, etat: EtatChecklists): void {
  stockage.ecrire(KEY, JSON.stringify(etat))
}

export function appliquerOperation(
  stockage: Stockage, action: 'cocher' | 'décocher', protocole: Protocole, tacheId: string, maintenant: number,
): EtatChecklists {
  const modifier = action === 'cocher' ? cocherTache : decocherTache
  const etat = modifier(chargerEtat(stockage), protocole, tacheId, maintenant)
  sauverEtat(stockage, etat)
  return etat
}
