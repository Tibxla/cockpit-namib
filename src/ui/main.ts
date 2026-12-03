import './styles.css'
import { creerSuperposition, type ContenuSuperposition } from './alertes'
import { creerApplication } from './application'
import { h, icone, texte } from './dom'
import { monterChecklists } from './ecrans/checklists'
import { monterCockpit } from './ecrans/cockpit'
import { monterJury } from './ecrans/jury'
import { monterQG } from './ecrans/qg'
import { monterSortie } from './ecrans/sortie'
import type { ActionPrincipale, MonterEcran } from './ecrans/types'
import { monterVigilance } from './ecrans/vigilance'
import { compteARebours, gravite, heure, ordre as libelleOrdre } from './format'
import type { NomIcone } from './icones'
import { aAcquitter } from './logique'
import { horloge } from './navigateur'
import { ecrans, lireRoute, type Route } from './routeur'

const app = creerApplication()
const { store } = app

const navigation = document.querySelector<HTMLElement>('.navigation')!
const titre = document.querySelector<HTMLHeadingElement>('#titre')!
const description = document.querySelector<HTMLParagraphElement>('#description')!
const conteneur = document.querySelector<HTMLElement>('#ecran')!
const boutonTheme = document.querySelector<HTMLButtonElement>('#theme')!
const boutonSon = document.querySelector<HTMLButtonElement>('#son')!
const boutonAction = document.querySelector<HTMLButtonElement>('#action')!
const raisonAction = document.querySelector<HTMLParagraphElement>('#action-raison')!
const barreSollicitation = document.querySelector<HTMLElement>('#sollicitation')!
const bandeauRapatriement = document.querySelector<HTMLElement>('#bandeau-rapatriement')!
const preferenceNuit = window.matchMedia('(prefers-color-scheme: dark)')

const MONTAGES: Record<Route, MonterEcran> = {
  cockpit: monterCockpit, checklists: monterChecklists, sortie: monterSortie,
  vigilance: monterVigilance, qg: monterQG, jury: monterJury,
}
const ICONES: Record<Route, NomIcone> = {
  cockpit: 'cockpit', checklists: 'liste', sortie: 'sac', vigilance: 'pouls', qg: 'antenne', jury: 'etoile',
}

// Navigation basse : le nom accessible de chaque lien reste le titre de l’écran.
// La pastille d’alerte est un attribut rendu par la feuille de style, décrit à part.
const descriptionsPastilles = h('div', { class: 'sr' })
navigation.after(descriptionsPastilles)
const liens = new Map<Route, HTMLAnchorElement>()
for (const [route, ecran] of Object.entries(ecrans) as [Route, typeof ecrans[Route]][]) {
  const lien = h('a', { href: '#/' + route }, icone(ICONES[route]), h('span', null, ecran.titre))
  navigation.append(lien)
  liens.set(route, lien)
}

function pastiller(route: Route, nombre: number, libelle: string): void {
  const lien = liens.get(route)!
  const id = 'pastille-' + route
  let descriptionPastille = document.getElementById(id)
  if (nombre > 0) {
    lien.dataset.pastille = String(nombre)
    if (!descriptionPastille) {
      descriptionPastille = h('span', { id })
      descriptionsPastilles.append(descriptionPastille)
    }
    texte(descriptionPastille, libelle)
    lien.setAttribute('aria-describedby', id)
  } else {
    delete lien.dataset.pastille
    lien.removeAttribute('aria-describedby')
    descriptionPastille?.remove()
  }
}

// Action principale : un seul bouton, mis à jour sur place pour ne jamais être recréé sous le doigt.
let surAction: (() => void) | null = null
let iconeAction: NomIcone | null = null
boutonAction.addEventListener('click', () => surAction?.())

function action(a: ActionPrincipale | null): void {
  surAction = a && !a.desactivee ? a.surClic : null
  boutonAction.hidden = !a
  raisonAction.hidden = !a?.raison
  texte(raisonAction, a?.raison ?? '')
  if (!a) return
  if (a.icone !== iconeAction) {
    boutonAction.querySelector('svg')?.remove()
    boutonAction.prepend(icone(a.icone))
    iconeAction = a.icone
  }
  texte(boutonAction.querySelector('span'), a.libelle)
  boutonAction.disabled = !!a.desactivee
  boutonAction.classList.toggle('ton-danger', a.ton === 'danger')
}

let demonter: (() => void) | null = null
let routeCourante: Route = 'cockpit'

function afficherEcran(): void {
  const route = lireRoute(window.location.hash)
  routeCourante = route
  const ecran = ecrans[route]
  titre.textContent = ecran.titre
  description.textContent = ecran.description
  document.title = ecran.titre + ' · Cockpit Namib'
  for (const [nom, lien] of liens) {
    if (nom === route) lien.setAttribute('aria-current', 'page')
    else lien.removeAttribute('aria-current')
  }
  demonter?.()
  conteneur.replaceChildren()
  action(null)
  // Un onglet ouvert directement sur le QG ne prend pas le rôle d’explorateur.
  if (route !== 'qg') app.devenirExplorateur()
  demonter = MONTAGES[route](conteneur, { app, action })
  majBarres()
}

function actualiserTheme(): void {
  const theme = document.documentElement.dataset.theme
  const nuit = theme ? theme === 'dark' : preferenceNuit.matches
  boutonTheme.setAttribute('aria-pressed', String(nuit))
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', nuit ? '#0d0705' : '#f3ede0')
}

boutonTheme.prepend(icone('lune'))
boutonTheme.addEventListener('click', () => {
  const nuit = boutonTheme.getAttribute('aria-pressed') === 'true'
  document.documentElement.dataset.theme = nuit ? 'light' : 'dark'
  actualiserTheme()
})
preferenceNuit.addEventListener('change', actualiserTheme)
actualiserTheme()

boutonSon.prepend(icone('son'))
boutonSon.addEventListener('click', () => { void app.son.activer() })
document.querySelector('#sollicitation-bouton')!.addEventListener('click', () => app.veille.repondre())

// Superposition plein écran : proposition de rapatriement, sinon danger non acquitté.
const superposition = creerSuperposition(document.querySelector<HTMLElement>('#superposition')!,
  [...document.querySelectorAll<HTMLElement>('body > header, body > main, body > footer, body > .evitement')])

function contenuSuperposition(): ContenuSuperposition | null {
  const etat = store.lire()
  const o = etat.ordre
  if (o.status === 'propose') {
    return {
      cle: 'rapatriement-' + o.proposedAt, signature: o.reason, ton: 'danger',
      construire: () => [
        icone('mule', 'icone geante'),
        h('p', { class: 'surtitre' }, 'Danger'),
        h('h2', { id: 'superposition-titre' }, 'Rapatriement proposé'),
        h('p', { class: 'superposition-texte' }, o.reason === 'Absence de réponse.' ? 'Vous n’avez pas répondu aux contrôles.' : 'Votre éveil reste critique.',
          ' La mule partira ', o.destination === 'camp' ? 'vers le camp' : 'vers l’hélisurface', ' sans réponse de votre part.'),
        h('p', { class: 'superposition-compte' }, 'Départ automatique dans ', h('strong', { id: 'superposition-compte' }, compteARebours(o.proposedAt + 120_000 - horloge.maintenant()))),
        h('button', { type: 'button', class: 'principal geant', 'data-cle': 'je-vais-bien', onclick: () => app.veille.jeVaisBien() }, icone('main'), 'Je vais bien'),
      ],
    }
  }
  const danger = aAcquitter(etat.alertes).find(e => e.alerte.gravite === 'danger')
  if (!danger) return null
  const autres = aAcquitter(etat.alertes).filter(e => e.alerte.gravite !== 'info').length - 1
  const a = danger.alerte
  return {
    cle: 'alerte-' + a.id + '-' + a.horodatage, signature: a.titre + autres, ton: 'danger',
    construire: () => [
      icone('danger', 'icone geante'),
      h('p', { class: 'surtitre' }, gravite(a.gravite).libelle, ' · ', heure(a.horodatage)),
      h('h2', { id: 'superposition-titre' }, a.titre),
      h('p', { class: 'superposition-texte' }, a.consigne),
      autres > 0 ? h('p', null, autres > 1 ? `${autres} autres alertes attendent.` : 'Une autre alerte attend.') : null,
      h('button', { type: 'button', class: 'principal geant', 'data-cle': 'acquitter', onclick: () => app.mission.acquitter(a.id) }, icone('coche'), 'Acquitter l’alerte'),
    ],
  }
}

function majBarres(): void {
  const etat = store.lire()
  const maintenant = horloge.maintenant()
  const p = etat.sollicitation
  barreSollicitation.hidden = !p || routeCourante === 'vigilance'
  if (p) texte(document.querySelector('#sollicitation-compte'), compteARebours(p.deadlineAt - maintenant) + ' pour répondre')
  const enRoute = etat.ordre.status === 'en route' || etat.ordre.status === 'confirme'
  bandeauRapatriement.hidden = !enRoute
  if (enRoute) texte(bandeauRapatriement, libelleOrdre(etat.ordre).libelle + '. Restez sur place.')
  if (etat.ordre.status === 'propose') texte(document.querySelector('#superposition-compte'), compteARebours(etat.ordre.proposedAt + 120_000 - maintenant))
  boutonSon.hidden = etat.son !== 'inactif'
}

store.abonner(etat => {
  superposition(contenuSuperposition())
  const cockpit = aAcquitter(etat.alertes).filter(e => e.alerte.gravite !== 'info').length
  pastiller('cockpit', cockpit, cockpit > 1 ? `${cockpit} alertes à acquitter` : 'Une alerte à acquitter')
  majBarres()
})
app.qg.store.abonner(({ vue }) => {
  const n = vue.alerts.length
  pastiller('qg', n, n > 1 ? `${n} alertes au QG` : 'Une alerte au QG')
})
setInterval(majBarres, 1000)

document.querySelector('.evitement')!.addEventListener('click', evenement => {
  evenement.preventDefault()
  titre.focus()
})

window.addEventListener('hashchange', () => {
  afficherEcran()
  titre.focus()
})
afficherEcran()
superposition(contenuSuperposition())

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(new URL('sw.js', document.baseURI), { type: 'module', updateViaCache: 'none' })
    .then((registration) => {
      if (registration.active) return registration.update()
    })
    .catch((erreur: unknown) => console.warn('Installation hors ligne indisponible.', erreur))
}
