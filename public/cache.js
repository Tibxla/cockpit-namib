/** @param {Pick<Request, 'method' | 'url' | 'mode'>} requete @param {string} origine */
export function strategieRequete(requete, origine) {
  if (requete.method !== 'GET' || new URL(requete.url).origin !== origine) return 'ignorer'
  return requete.mode === 'navigate' ? 'reseau' : 'cache'
}

/** @param {Record<string, { file: string, css?: string[], assets?: string[] }>} manifeste */
export function fichiersDuBuild(manifeste) {
  /** @type {Set<string>} */
  const fichiers = new Set()
  for (const entree of Object.values(manifeste)) {
    for (const fichier of [entree.file, ...(entree.css ?? []), ...(entree.assets ?? [])]) {
      fichiers.add(fichier)
    }
  }
  return [...fichiers]
}
