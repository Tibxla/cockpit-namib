export const ecrans = {
  cockpit: { titre: 'Cockpit', description: 'Relevés du camp, météo et état de la mule.' },
  checklists: { titre: 'Check-lists', description: 'Protocoles de mission et points à vérifier au camp.' },
  sortie: { titre: 'Sortie', description: 'Préparation du trajet et vérification du paquetage.' },
  vigilance: { titre: 'Vigilance', description: 'Suivi de l’activité et de la réactivité de l’explorateur.' },
  qg: { titre: 'QG', description: 'État de l’explorateur transmis au quartier général.' },
  jury: { titre: 'Espace jury', description: 'Les trois volets du sujet et les choix de conception.' },
} as const

export type Route = keyof typeof ecrans

export function lireRoute(hash: string): Route {
  const nom = hash.match(/^#\/?([^/]+)$/)?.[1]
  return nom && Object.hasOwn(ecrans, nom) ? nom as Route : 'cockpit'
}
