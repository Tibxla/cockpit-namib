/**
 * Écran Check-lists : protocoles dus en premier avec leur avancement ; un protocole
 * ouvert se coche d’un toucher. Chaque appui passe par appliquerOperation, qui
 * relit la sauvegarde avant d’écrire.
 */
import {
  appliquerOperation, avancement, chargerEtat, PROTOCOLES, protocolesDus, resumerProtocoles,
  type Avancement, type Protocole,
} from '../../domaine/checklists'
import { annoncer } from '../alertes'
import { creerZone, h, icone, pastille } from '../dom'
import { nombre, pluriel } from '../format'
import { tachesCochees } from '../logique'
import { horloge, stockage } from '../navigateur'
import { mesure, type MonterEcran } from './types'

const PERIODICITES = { quotidienne: 'Chaque jour', hebdomadaire: 'Chaque semaine', ponctuelle: 'Une fois' } as const
const CATEGORIES = { médical: 'Médical', technique: 'Technique', survie: 'Survie', camp: 'Camp' } as const

/** Protocole ouvert, conservé quand on change d’écran puis qu’on revient. */
let ouvert: string | null = null

function barre(a: Avancement, libelle: string): HTMLElement {
  return h('div', {
    class: 'barre' + (a.realise ? ' complete' : ''), role: 'progressbar', 'aria-label': libelle,
    'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': a.pourcentage, 'aria-valuetext': `${a.faites} sur ${a.total}`,
  }, h('span', { style: `width:${a.pourcentage}%` }))
}

export const monterChecklists: MonterEcran = (racine, { action }) => {
  const zone = creerZone(racine)
  let etat = chargerEtat(stockage)

  function basculer(protocole: Protocole, tacheId: string, cochee: boolean): void {
    try {
      etat = appliquerOperation(stockage, cochee ? 'cocher' : 'décocher', protocole, tacheId, horloge.maintenant())
    } catch {
      annoncer('Enregistrement impossible : le stockage du téléphone est plein.', true)
      return
    }
    const a = avancement(protocole, etat, horloge.maintenant())
    annoncer(a.realise ? `${protocole.titre} : réalisé.` : `${protocole.titre} : ${a.faites} sur ${a.total}.`)
    dessiner()
  }

  function dessiner(): void {
    const maintenant = horloge.maintenant()
    const protocole = PROTOCOLES.find(p => p.id === ouvert)
    const dus = protocolesDus(etat, maintenant)
    const jour = Math.floor(maintenant / 3_600_000)
    zone(JSON.stringify([ouvert, etat.operations.length, etat.actualiseLe, jour]), () =>
      protocole ? vueProtocole(protocole, maintenant) : vueListe(dus, maintenant))
    if (protocole) {
      const a = avancement(protocole, etat, maintenant)
      const coches = cochees(protocole, maintenant)
      const suivante = protocole.taches.find(t => !coches.has(t.id))
      const autre = dus.find(p => p.id !== protocole.id)
      action(suivante
        ? { libelle: 'Cocher : ' + suivante.libelle, icone: 'coche', surClic: () => basculer(protocole, suivante.id, true) }
        : autre
          ? { libelle: 'Protocole suivant : ' + autre.titre, icone: 'liste', raison: a.realise ? protocole.titre + ' est réalisé.' : null, surClic: () => { ouvert = autre.id; dessiner(); focaliser() } }
          : { libelle: 'Tous les protocoles sont réalisés', icone: 'ok', desactivee: true, raison: 'Rien d’autre à faire pour cette période.', surClic: () => undefined })
    } else {
      const premier = dus[0]
      action(premier
        ? { libelle: 'Continuer : ' + premier.titre, icone: 'liste', surClic: () => { ouvert = premier.id; dessiner(); focaliser() } }
        : { libelle: 'Tous les protocoles sont réalisés', icone: 'ok', desactivee: true, raison: 'Rien d’autre à faire pour cette période.', surClic: () => undefined })
    }
  }

  function focaliser(): void {
    racine.querySelector<HTMLElement>('h3')?.focus()
  }

  const cochees = (protocole: Protocole, maintenant: number) => tachesCochees(protocole, etat, maintenant)

  function vueListe(dus: readonly Protocole[], maintenant: number) {
    const resume = resumerProtocoles(etat, maintenant)
    const realises = PROTOCOLES.filter(p => !dus.includes(p))
    const carte = (p: Protocole) => {
      const a = avancement(p, etat, maintenant)
      return h('li', null, h('button', {
        type: 'button', class: 'protocole', 'data-cle': 'protocole-' + p.id,
        onclick: () => { ouvert = p.id; dessiner(); focaliser() },
      },
      h('span', { class: 'protocole-entete' },
        h('strong', null, p.titre),
        h('span', { class: 'protocole-compte' }, `${a.faites}/${a.total}`)),
      h('span', { class: 'protocole-meta' }, CATEGORIES[p.categorie], ' · ', PERIODICITES[p.periodicite],
        a.critiquesRestantes.length ? [' · ', h('span', { class: 'texte-danger' }, pluriel(a.critiquesRestantes.length, 'critique'), ' à faire')] : null),
      barre(a, 'Avancement de ' + p.titre)))
    }
    return [
      h('div', { class: 'grille-mesures trois' },
        mesure('Dus', 'liste', nombre(resume.dus)),
        mesure('En retard', 'attention', nombre(resume.enRetard)),
        mesure('Réalisés', 'ok', nombre(resume.realises))),
      h('section', { class: 'carte', 'aria-labelledby': 'dus-titre' },
        h('h3', { id: 'dus-titre', tabindex: -1 }, 'À faire maintenant'),
        dus.length ? h('ul', { class: 'protocoles' }, dus.map(carte)) : h('p', { class: 'calme' }, icone('ok'), 'Tout est fait pour cette période.')),
      realises.length ? h('section', { class: 'carte', 'aria-labelledby': 'realises-titre' },
        h('h3', { id: 'realises-titre' }, 'Réalisés'),
        h('ul', { class: 'protocoles' }, realises.map(carte))) : null,
    ]
  }

  function vueProtocole(protocole: Protocole, maintenant: number) {
    const a = avancement(protocole, etat, maintenant)
    const coches = cochees(protocole, maintenant)
    return [
      h('button', { type: 'button', class: 'secondaire retour', 'data-cle': 'retour', onclick: () => { ouvert = null; dessiner(); focaliser() } },
        icone('retour'), 'Tous les protocoles'),
      h('section', { class: 'carte', 'aria-labelledby': 'protocole-titre' },
        h('h3', { id: 'protocole-titre', tabindex: -1 }, protocole.titre),
        h('p', { class: 'protocole-meta' }, CATEGORIES[protocole.categorie], ' · ', PERIODICITES[protocole.periodicite]),
        h('div', { class: 'avancement' },
          h('span', { class: 'chiffre-geant', 'data-testid': 'avancement' }, `${a.faites}/${a.total}`),
          h('span', null, `${a.pourcentage} %`, a.realise ? [' · ', pastille('bon', 'Réalisé')] : null)),
        barre(a, 'Avancement de ' + protocole.titre),
        h('ul', { class: 'taches' }, protocole.taches.map(t => {
          const cochee = coches.has(t.id)
          return h('li', null, h('label', { class: 'tache' + (cochee ? ' cochee' : '') },
            h('input', {
              type: 'checkbox', checked: cochee, 'data-cle': 'tache-' + t.id,
              onchange: (e: Event) => basculer(protocole, t.id, (e.target as HTMLInputElement).checked),
            }),
            h('span', { class: 'case', 'aria-hidden': 'true' }, icone('coche')),
            h('span', { class: 'tache-libelle' }, t.libelle),
            t.critique ? pastille('danger', 'Critique') : null))
        }))),
    ]
  }

  const surStockage = (e: StorageEvent) => {
    if (e.key === null || e.key.startsWith('namib.checklists')) { etat = chargerEtat(stockage); dessiner() }
  }
  window.addEventListener('storage', surStockage)
  const minuterie = setInterval(dessiner, 60_000)
  dessiner()
  return () => { window.removeEventListener('storage', surStockage); clearInterval(minuterie) }
}
