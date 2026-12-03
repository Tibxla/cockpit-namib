/**
 * Pictogrammes au trait, 24 × 24, un seul chemin chacun. Ils sont tracés en
 * currentColor par la feuille de style : aucun fichier image n’est chargé.
 */
const cercle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`
const nuage = 'M7 17h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 10.5 3.5 3.5 0 0 0 7 17z'

export const NOMS_ICONES = {
  cockpit: 'M3.5 16a8.5 8.5 0 0 1 17 0M12 16l4.5-5.5M3 20h18',
  liste: 'M10 6h10M10 12h10M10 18h10M3.5 6l1.5 1.5L8 4.5M3.5 12l1.5 1.5 3-3M3.5 18l1.5 1.5 3-3',
  sac: 'M5 9h14l-1 11H6L5 9zM9 9V7a3 3 0 0 1 6 0v2M9 14h6',
  pouls: 'M2 12h4l2.5-6 5 12 2.5-6h6',
  antenne: 'M12 11v10M8 21h8M8.5 7.5a5 5 0 0 1 7 0M5.5 4.5a9 9 0 0 1 13 0' + cercle(12, 11, 1.5),
  etoile: 'M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8 6.6 19.7l1.1-6.1-4.5-4.2 6.1-.8z',
  soleil: cercle(12, 12, 4) + 'M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8',
  lune: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z',
  nuage,
  brouillard: 'M4 9h16M3 13h18M5 17h14',
  pluie: nuage.replace('17h10', '15h10').replace('3.5 3.5 0 0 0 7 17z', '3.5 3.5 0 0 0 7 15z') + 'M8 18l-1 3M12 18l-1 3M16 18l-1 3',
  neige: nuage + 'M8 20h.01M12 21h.01M16 20h.01',
  orage: nuage + 'M12.5 13l-2.5 4h4l-2.5 4.5',
  vent: 'M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h7',
  goutte: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  thermometre: 'M10 13.5V5a2 2 0 0 1 4 0v8.5a4 4 0 1 1-4 0zM12 9v7',
  coeur: 'M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.2a4.2 4.2 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z',
  fleche: 'M12 2.5l6.5 17-6.5-4-6.5 4z',
  position: 'M12 21.5s-7-6.3-7-12a7 7 0 0 1 14 0c0 5.7-7 12-7 12z' + cercle(12, 9.5, 2.5),
  mule: 'M2.5 15.5V9h11l3.5 3.5h4.5v3M2.5 15.5h1.5M10 15.5h4M20 15.5h1.5' + cercle(7, 16, 2.2) + cercle(17, 16, 2.2),
  radar: cercle(12, 12, 1.5) + 'M12 12l6-6M4.6 7.5A8.5 8.5 0 1 0 12 3.5M7.8 9.4A4.8 4.8 0 1 0 12 7.2',
  robot: 'M6 8h12v10H6zM12 4v4M9.5 12.5h.01M14.5 12.5h.01M3 12v3M21 12v3',
  danger: 'M8.3 2.5h7.4l5.3 5.3v7.4l-5.3 5.3H8.3L3 15.2V7.8zM12 7.5v5.5M12 16.5h.01',
  attention: 'M12 3l9.5 17h-19zM12 9.5v4.5M12 17h.01',
  info: cercle(12, 12, 9) + 'M12 11v6M12 7.5h.01',
  ok: cercle(12, 12, 9) + 'M7.8 12.3l2.8 2.8 5.6-6',
  son: 'M4 9.5v5h3.5l5 4.5v-14l-5 4.5zM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11',
  telecharger: 'M12 4v11M7 10.5l5 5 5-5M5 20h14',
  actualiser: 'M20 12a8 8 0 1 1-2.4-5.7M20 3.5V8h-4.5',
  coche: 'M4.5 12.5l5 5 10-11',
  retour: 'M15 5l-7 7 7 7',
  plus: 'M12 5v14M5 12h14',
  moins: 'M5 12h14',
  batterie: 'M3 8h15v8H3zM21 11v2M6 11v2M9 11v2',
  cable: 'M7 3v5M11 3v5M5 8h8v3a4 4 0 0 1-8 0zM9 15v2a4 4 0 0 0 8 0V7a2 2 0 0 1 4 0',
  serpent: 'M3 16c2.5 0 2.5-5 5-5s2.5 5 5 5 2.5-5 5-5c1.5 0 2.5 1 3 2M18 9.5h.01',
  horloge: cercle(12, 12, 9) + 'M12 7v5l3.5 2',
  main: 'M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10.5V4a1.5 1.5 0 0 1 3 0v6.5M14 10.5V5.5a1.5 1.5 0 0 1 3 0V13c0 4.5-2.5 8-6.5 8S5 18.5 4 15.5l-1-3a1.5 1.5 0 0 1 2.7-1.2L8 14',
  lien: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
} as const

export type NomIcone = keyof typeof NOMS_ICONES
