/**
 * Espace jury : les trois volets du sujet, ce qui est réel et ce qui est simulé,
 * les choix d’éco-conception et un mode d’emploi pour faire le tour en une minute.
 */
import { h, icone } from '../dom'
import type { NomIcone } from '../icones'
import { CLE_ALERTES } from '../mission'
import { stockage } from '../navigateur'
import { CLE_VEILLE } from '../veille'
import type { MonterEcran } from './types'

const CLES_DEMO = [
  CLE_VEILLE, CLE_ALERTES, 'namib.checklists.v2', 'namib.checklists.v1', 'namib.sortie.v1', 'namib.qg.debut',
  'namib.teleassistance.v1.explorateur', 'namib.teleassistance.v1.qg',
]

function lien(route: string, texte: string): HTMLElement {
  return h('a', { href: '#/' + route, class: 'lien-ecran' }, texte, icone('retour', 'icone fleche-lien'))
}

function volet(nom: NomIcone, titre: string, texte: string, ...liens: HTMLElement[]): HTMLElement {
  return h('li', { class: 'volet' },
    h('h4', null, icone(nom), titre),
    h('p', null, texte),
    h('p', { class: 'liens' }, ...liens))
}

export const monterJury: MonterEcran = (racine, { action }) => {
  racine.append(
    h('section', { class: 'carte', 'aria-labelledby': 'tour-titre' },
      h('h3', { id: 'tour-titre' }, 'Le tour en une minute'),
      h('ol', { class: 'etapes' },
        h('li', null, h('span', null, 'Au cockpit, lisez la décision de départ puis touchez ', h('strong', null, 'Serpent'), ' : le téléphone vibre et sonne. Acquittez.')),
        h('li', null, h('span', null, 'Aux check-lists, ouvrez un protocole et cochez ses tâches. Rechargez : tout est gardé.')),
        h('li', null, h('span', null, 'À la sortie, le paquetage est bloqué par la radio. Touchez ', h('strong', null, 'Câble'), ' sur la radio : le départ se valide.')),
        h('li', null, h('span', null, 'Ouvrez l’écran du quartier général dans un second onglet, puis touchez ', h('strong', null, 'Simuler une baisse de vigilance'), ' : l’alerte arrive et la mule part.')))),
    h('section', { class: 'carte', 'aria-labelledby': 'volets-titre' },
      h('h3', { id: 'volets-titre' }, 'Les trois volets du sujet'),
      h('ul', { class: 'volets' },
        volet('liste', 'Check-list, planification, suivi',
          'Sept protocoles de mission avec leur périodicité et leur avancement. Le paquetage d’une sortie est calculé selon sa durée, sa difficulté et la chaleur, batteries et câbles compris.',
          lien('checklists', 'Voir les check-lists'), lien('sortie', 'Préparer une sortie')),
        volet('cockpit', 'Cockpit numérique',
          'Décision de départ, météo réelle et prévision sur sept jours, position et cap vers le camp, mule, sentinelle et physiologie. Alertes vibrantes et sonores : chaleur, orage, serpent.',
          lien('cockpit', 'Voir le cockpit')),
        volet('pouls', 'Télé-assistance vie',
          'Vigilance évaluée sans saisie : temps de réaction aux contrôles, régularité, mouvement. Bilans transmis au QG, alerte si l’éveil baisse, rapatriement par la mule.',
          lien('vigilance', 'Voir la vigilance'), lien('qg', 'Ouvrir la vue du quartier général')))),
    h('section', { class: 'carte', 'aria-labelledby': 'reel-titre' },
      h('h3', { id: 'reel-titre' }, 'Réel ou simulé'),
      h('div', { class: 'deux-colonnes' },
        h('div', null, h('h4', null, icone('ok'), 'Réel'),
          h('ul', null,
            h('li', null, 'Météo Open-Meteo, mise en cache'),
            h('li', null, 'Fonctionnement hors ligne'),
            h('li', null, 'Vibrations et bip WebAudio'),
            h('li', null, 'Accéléromètre s’il existe'),
            h('li', null, 'Liaison entre onglets'))),
        h('div', null, h('h4', null, icone('robot'), 'Simulé'),
          h('ul', null,
            h('li', null, 'Capteurs de la sentinelle'),
            h('li', null, 'Mule et sa batterie'),
            h('li', null, 'Cœur, température, hydratation'),
            h('li', null, 'Scénarios de démonstration'))))),
    h('section', { class: 'carte', 'aria-labelledby': 'eco-titre' },
      h('h3', { id: 'eco-titre' }, 'Éco-conception'),
      h('ul', { class: 'puces' },
        h('li', null, 'Aucune dépendance d’exécution : TypeScript et DOM natifs.'),
        h('li', null, 'Application complète sous 120 Kio, polices du système.'),
        h('li', null, 'Aucune image matricielle : pictogrammes SVG en ligne.'),
        h('li', null, 'Tout reste en cache : l’application s’ouvre sans réseau.'),
        h('li', null, 'Au plus une requête météo toutes les 15 minutes.'))),
    h('section', { class: 'carte', 'aria-labelledby': 'code-titre' },
      h('h3', { id: 'code-titre' }, 'Code et défi'),
      h('p', { class: 'liens' },
        h('a', { href: 'https://github.com/Tibxla/cockpit-namib', class: 'lien-ecran', rel: 'noopener' }, 'Dépôt Cockpit Namib', icone('lien', 'icone fleche-lien')),
        h('a', { href: 'https://github.com/Tibxla/greenskill', class: 'lien-ecran', rel: 'noopener' }, 'Défi GreenSkill', icone('lien', 'icone fleche-lien')))),
  )
  let armeLe = 0
  const reinitialiser = h('button', {
    type: 'button', class: 'secondaire', 'data-cle': 'reinitialiser',
    onclick: () => {
      if (Date.now() - armeLe > 6000) {
        armeLe = Date.now()
        reinitialiser.lastChild!.textContent = 'Toucher encore pour tout effacer'
        return
      }
      for (const cle of CLES_DEMO) stockage.supprimer(cle)
      window.location.hash = '#/cockpit'
      window.location.reload()
    },
  }, icone('actualiser'), h('span', null, 'Réinitialiser la démonstration'))
  racine.append(h('section', { class: 'carte', 'aria-labelledby': 'zero-titre' },
    h('h3', { id: 'zero-titre' }, 'Remise à zéro'),
    h('p', { class: 'note' }, 'Efface les coches, la sortie, la veille et le journal de ce navigateur. La météo en cache est gardée.'),
    reinitialiser))
  action({ libelle: 'Commencer par le cockpit', icone: 'cockpit', surClic: () => { window.location.hash = '#/cockpit' } })
  return () => undefined
}
