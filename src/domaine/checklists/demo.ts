import type { Inventaire, Sortie } from './paquetage'

export const SORTIE_DEMO: Sortie = {
  dureeHeures: 8, difficulte: 'difficile', mode: 'avec la mule', temperatureMax: 38,
}

// 10 h d’autonomie visées. La radio ne dispose que de 4,8 h et son câble manque.
export const INVENTAIRE_DEMO: Inventaire = {
  eau: { quantite: 12 },
  rations: { quantite: 2 },
  radio: { quantite: 1, chargePourcent: 40, autonomiePleineHeures: 12, cableCompatible: false },
  satellite: { quantite: 1, chargePourcent: 100, autonomiePleineHeures: 16 },
  balise: { quantite: 1, chargePourcent: 100, autonomiePleineHeures: 48 },
  gps: { quantite: 1, chargePourcent: 100, autonomiePleineHeures: 18 },
  frontale: { quantite: 1, chargePourcent: 100, autonomiePleineHeures: 12 },
  secours: { quantite: 1 },
  couverture: { quantite: 1 },
  pochette: { quantite: 1 },
  batterie: { quantite: 1, chargePourcent: 100, autonomiePleineHeures: 4 },
}
