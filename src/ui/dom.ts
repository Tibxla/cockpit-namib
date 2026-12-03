/**
 * Petit module de rendu. Les éléments sont créés par l’API du DOM et le texte passe
 * toujours par des nœuds texte : aucune donnée n’est insérée par innerHTML.
 */
import { NOMS_ICONES, type NomIcone } from './icones'
import type { Ton } from './format'

export type Enfant = Node | string | number | null | undefined | false | readonly Enfant[]
type Valeur = string | number | boolean | null | undefined
export type Attributs = { [cle: string]: Valeur | ((evenement: Event) => void) }

function ajouter(parent: Node, enfant: Enfant): void {
  if (enfant === null || enfant === undefined || enfant === false) return
  if (Array.isArray(enfant)) { for (const e of enfant) ajouter(parent, e); return }
  parent.appendChild(enfant instanceof Node ? enfant : document.createTextNode(String(enfant)))
}

export function h<K extends keyof HTMLElementTagNameMap>(
  balise: K, attributs?: Attributs | null, ...enfants: Enfant[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(balise)
  for (const [cle, valeur] of Object.entries(attributs ?? {})) {
    if (typeof valeur === 'function') element.addEventListener(cle.slice(2), valeur)
    else if (valeur === true) element.setAttribute(cle, '')
    else if (valeur !== false && valeur !== null && valeur !== undefined) element.setAttribute(cle, String(valeur))
  }
  for (const enfant of enfants) ajouter(element, enfant)
  return element
}

const SVG = 'http://www.w3.org/2000/svg'

/** Pictogramme SVG en ligne, décoratif : le sens est toujours porté par un mot voisin. */
export function icone(nom: NomIcone, classe = 'icone'): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('class', classe)
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  const chemin = document.createElementNS(SVG, 'path')
  chemin.setAttribute('d', NOMS_ICONES[nom])
  svg.appendChild(chemin)
  return svg
}

const ICONES_TON: Record<Ton, NomIcone> = { danger: 'danger', attention: 'attention', info: 'info', bon: 'ok' }

/** Pastille de gravité : couleur, pictogramme et mot, jamais la couleur seule. */
export function pastille(ton: Ton, texte: string): HTMLElement {
  return h('span', { class: 'pastille ton-' + ton }, icone(ICONES_TON[ton]), h('span', null, texte))
}

export function marqueSimule(): HTMLElement {
  return h('span', { class: 'simule' }, icone('robot'), 'Simulé')
}

/**
 * Zone rendue seulement quand sa signature change. Le focus clavier est rendu à
 * l’élément de même data-cle après le remplacement, pour ne pas perdre sa place.
 */
export function creerZone(parent: Element) {
  let signature: string | undefined
  return function rendre(nouvelle: string, construire: () => Enfant): void {
    if (nouvelle === signature) return
    signature = nouvelle
    const actif = document.activeElement
    const cle = actif && parent.contains(actif) ? actif.closest('[data-cle]')?.getAttribute('data-cle') : null
    const fragment = document.createDocumentFragment()
    ajouter(fragment, construire())
    parent.replaceChildren(fragment)
    if (cle) parent.querySelector<HTMLElement>(`[data-cle="${CSS.escape(cle)}"]`)?.focus()
  }
}

/** Modifie un texte seulement s’il change, sans recréer le nœud. */
export function texte(element: Element | null | undefined, valeur: string): void {
  if (element && element.textContent !== valeur) element.textContent = valeur
}

export function section(titre: string, ...enfants: Enfant[]): HTMLElement {
  return h('section', { class: 'carte' }, h('h3', null, titre), ...enfants)
}
