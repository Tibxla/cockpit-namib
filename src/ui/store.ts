/** État d’application minimal : une valeur, des mises à jour partielles et des abonnés. */
export interface Store<T extends object> {
  lire(): T
  maj(partiel: Partial<T>): void
  abonner(rappel: (etat: T) => void): () => void
}

export function creerStore<T extends object>(initial: T): Store<T> {
  let etat = initial
  const abonnes = new Set<(etat: T) => void>()
  return {
    lire: () => etat,
    maj(partiel) {
      etat = { ...etat, ...partiel }
      for (const rappel of [...abonnes]) rappel(etat)
    },
    abonner(rappel) {
      abonnes.add(rappel)
      return () => { abonnes.delete(rappel) }
    },
  }
}
