export const ecrans = {
  cockpit: { titre: 'Cockpit', description: 'Décision de départ, alertes, météo et capteurs.' },
  checklists: { titre: 'Check-lists', description: 'Protocoles du camp à vérifier et à cocher.' },
  sortie: { titre: 'Sortie', description: 'Paquetage vérifié selon la durée et l’effort.' },
  vigilance: { titre: 'Vigilance', description: 'Éveil mesuré sans saisie et transmis au QG.' },
  qg: { titre: 'QG', description: 'Ce que reçoit le quartier général.' },
  jury: { titre: 'Espace jury', description: 'Le sujet, la démo et les choix de conception.' },
} as const

export type Route = keyof typeof ecrans

export function lireRoute(hash: string): Route {
  const nom = hash.match(/^#\/?([^/]+)$/)?.[1]
  return nom && Object.hasOwn(ecrans, nom) ? nom as Route : 'cockpit'
}
