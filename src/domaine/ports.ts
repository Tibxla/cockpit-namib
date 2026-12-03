/** Le temps est exprimé en millisecondes depuis l’époque Unix. */
export interface Horloge {
  maintenant(): number
}

export interface Stockage {
  lire(cle: string): string | null
  ecrire(cle: string, valeur: string): void
  supprimer(cle: string): void
}

export function stockageMemoire(): Stockage {
  const valeurs = new Map<string, string>()
  return {
    lire: (cle) => valeurs.get(cle) ?? null,
    ecrire(cle, valeur) { valeurs.set(cle, valeur) },
    supprimer(cle) { valeurs.delete(cle) },
  }
}

export function horlogeFixe(t: number): Horloge {
  return { maintenant: () => t }
}
