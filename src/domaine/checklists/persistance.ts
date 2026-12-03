import type { Stockage } from '../ports'
import { creerEtat, instantValide, type EtatChecklists } from './suivi'

const KEY = 'namib.checklists.v1'

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validState(value: unknown): value is EtatChecklists {
  if (!record(value) || !Array.isArray(value.coches)) return false
  const { debutSuivi, actualiseLe, coches } = value
  if (debutSuivi === null) return actualiseLe === null && coches.length === 0
  if (!instantValide(debutSuivi) || !instantValide(actualiseLe) || actualiseLe < debutSuivi) return false
  return coches.every((check: unknown) =>
    record(check) && typeof check.protocoleId === 'string' && typeof check.tacheId === 'string'
    && instantValide(check.instant) && debutSuivi <= check.instant && check.instant <= actualiseLe,
  )
}

export function chargerEtat(stockage: Stockage): EtatChecklists {
  const serialized = stockage.lire(KEY)
  if (serialized !== null) {
    try {
      const value: unknown = JSON.parse(serialized)
      if (validState(value)) return value
    } catch {
      // Une sauvegarde tronquée ne doit pas empêcher l’ouverture de la check-list.
    }
  }
  return creerEtat()
}

export function sauverEtat(stockage: Stockage, etat: EtatChecklists): void {
  stockage.ecrire(KEY, JSON.stringify(etat))
}
