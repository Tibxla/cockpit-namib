import type { Application } from '../application'
import { h, icone } from '../dom'
import type { NomIcone } from '../icones'

export interface ActionPrincipale {
  libelle: string
  icone: NomIcone
  ton?: 'danger' | 'normal'
  /** Raison affichée sous le bouton, obligatoire quand l’action est désactivée. */
  raison?: string | null
  desactivee?: boolean
  surClic(): void
}

export interface ContexteEcran {
  app: Application
  /** Règle l’action principale de l’écran, en bas, à portée de pouce. */
  action(action: ActionPrincipale | null): void
}

/** Monte un écran dans sa racine et rend la fonction qui arrête ses minuteries et abonnements. */
export type MonterEcran = (racine: HTMLElement, contexte: ContexteEcran) => () => void

/** Valeur mesurée : libellé avec pictogramme, grand chiffre tabulaire et unité. */
export function mesure(libelle: string, nom: NomIcone, valeur: string, unite = ''): HTMLElement {
  return h('div', { class: 'mesure' },
    h('span', { class: 'mesure-libelle' }, icone(nom), libelle),
    h('span', { class: 'mesure-valeur' }, valeur, unite && valeur !== '–' ? h('span', { class: 'unite' }, ' ' + unite) : null))
}

export function attenteExplorateur(): HTMLElement {
  return h('p', { class: 'carte note' }, icone('info'),
    'Cet onglet attend le rôle d’explorateur : un autre onglet de ce navigateur le tient déjà. Fermez-le ou utilisez-le.')
}
