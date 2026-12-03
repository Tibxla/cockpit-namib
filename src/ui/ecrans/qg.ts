/**
 * Écran QG : ce que reçoit le quartier général. Dernier état, ancienneté du
 * dernier message, alertes, position, ordre de rapatriement et journal. Les
 * actions « Accuser réception » et « Ordonner le rapatriement » (en deux temps)
 * repartent vers l’explorateur par la même liaison.
 */
import { retourAuCamp } from '../../domaine/cockpit'
import type { Message } from '../../domaine/teleassistance'
import { creerZone, h, icone, pastille } from '../dom'
import { anciennete, auteurOrdre, coordonnee, distance, heure, niveau, nombre, ordre as libelleOrdre, tendance } from '../format'
import { horloge } from '../navigateur'
import type { MonterEcran } from './types'

const ARMEMENT_MS = 6000

function resumeMessage(m: Message): string {
  const p = m.payload
  switch (p.type) {
    case 'etat': return `Bilan : éveil ${p.vigilance.score}/100, ${niveau(p.vigilance.level).libelle.toLowerCase()}`
    case 'alerte': return 'Alerte : ' + p.text
    case 'accuse': return 'Accusé de réception'
    case 'rapatriement': return 'Rapatriement : ' + libelleOrdre(p.order).libelle.toLowerCase()
  }
}

export const monterQG: MonterEcran = (racine, { app, action }) => {
  const { qg } = app
  const zones = { note: h('div'), etat: h('div'), alertes: h('div'), position: h('div'), ordre: h('div'), journal: h('div') }
  racine.append(...Object.values(zones))
  const rendre = Object.fromEntries(Object.entries(zones).map(([k, v]) => [k, creerZone(v)])) as Record<keyof typeof zones, ReturnType<typeof creerZone>>
  let armeLe: number | null = null
  let desarmement: ReturnType<typeof setTimeout> | undefined

  function ordonner(): void {
    const maintenant = horloge.maintenant()
    if (armeLe === null || maintenant - armeLe > ARMEMENT_MS) {
      armeLe = maintenant
      app.annoncer('Touchez de nouveau pour confirmer l’ordre de rapatriement.', true)
      clearTimeout(desarmement)
      desarmement = setTimeout(() => { armeLe = null; dessiner() }, ARMEMENT_MS)
    } else {
      armeLe = null
      clearTimeout(desarmement)
      qg.ordonner()
    }
    dessiner()
  }

  function dessiner(): void {
    const { vue, enAttente, ordre, journal, debut } = qg.store.lire()
    const arme = armeLe !== null
    const lance = ordre.status === 'confirme' || ordre.status === 'en route'

    rendre.note('fixe', () => h('p', { class: 'carte note' }, icone('lien'),
      'Démo : cette vue lit les onglets de ce navigateur. En mission, le lien passerait par le satellite.'))

    const v = vue.vigilance
    const etat = vue.state
    rendre.etat(JSON.stringify([v, etat?.medianReactionMs, etat?.activityIndex, vue.lastMessageAgeMs === null ? null : Math.floor(vue.lastMessageAgeMs / 5000), debut]), () => {
      const n = v && niveau(v.level)
      const t = v && tendance(v.trend)
      return h('section', { class: 'carte' + (n ? ' score ton-' + n.ton : ''), 'aria-labelledby': 'recu-titre' },
        h('div', { class: 'carte-titre' }, h('h3', { id: 'recu-titre' }, 'Dernier état reçu'), n ? pastille(n.ton, n.libelle) : null),
        h('p', { class: 'fort', 'data-testid': 'anciennete' }, icone('horloge'), vue.lastMessageAgeMs === null
          ? 'Aucun message de l’explorateur depuis ' + heure(debut) + '.'
          : 'Dernier message ' + anciennete(vue.lastMessageAgeMs) + '.'),
        v && t ? [
          h('p', { class: 'score-valeur' }, h('span', { class: 'chiffre-geant', 'data-testid': 'score-qg' }, String(v.score)), h('span', { class: 'unite' }, ' / 100'),
            h('span', { class: 'tendance' }, h('span', { 'aria-hidden': 'true', class: 'fleche' }, t.fleche), t.libelle)),
          h('p', null, 'Réaction médiane ', h('strong', null, etat?.medianReactionMs == null ? '–' : nombre(etat.medianReactionMs / 1000, 1) + ' s'),
            ' · activité ', h('strong', null, etat?.activityIndex == null ? 'non mesurée' : `${etat.activityIndex}/100`)),
        ] : null)
    })

    rendre.alertes(JSON.stringify([vue.alerts, enAttente.map(a => a.id)]), () => h('section', { class: 'carte', 'aria-labelledby': 'alertes-qg-titre' },
      h('div', { class: 'carte-titre' }, h('h3', { id: 'alertes-qg-titre' }, 'Alertes reçues'), h('span', { class: 'compteur' }, String(vue.alerts.length))),
      vue.alerts.length
        ? h('ul', { class: 'alertes' }, vue.alerts.map(a => h('li', { class: 'alerte ton-danger' }, pastille('danger', 'Alerte'), h('div', { class: 'alerte-texte' }, h('strong', null, a)))))
        : h('p', { class: 'calme' }, icone('ok'), 'Aucune alerte.'),
      enAttente.length ? h('p', { class: 'note' }, `${enAttente.length} alerte${enAttente.length > 1 ? 's' : ''} attend${enAttente.length > 1 ? 'ent' : ''} votre accusé de réception.`) : null))

    const position = etat?.position
    rendre.position(JSON.stringify(position), () => h('section', { class: 'carte', 'aria-labelledby': 'position-qg-titre' },
      h('h3', { id: 'position-qg-titre' }, 'Position transmise'),
      position
        ? [h('p', { class: 'fort' }, icone('position'), coordonnee(position.latitude, 'lat'), ' · ', coordonnee(position.longitude, 'lon')),
          h('p', null, 'À ', h('strong', null, distance(retourAuCamp(position).distanceMetres)), ' du camp.')]
        : h('p', null, 'Position inconnue.')))

    const lo = libelleOrdre(ordre)
    rendre.ordre(JSON.stringify([ordre, arme, enAttente.length > 0]), () => h('section', { class: 'carte', 'aria-labelledby': 'ordre-titre' },
      h('h3', { id: 'ordre-titre' }, 'Ordre de rapatriement'),
      h('p', null, pastille(lo.ton, lo.libelle)),
      'reason' in ordre ? h('p', { class: 'note' }, 'Motif : ', ordre.reason.toLowerCase().replace(/\.$/, ''),
        'confirmedBy' in ordre ? ', confirmé ' + auteurOrdre(ordre.confirmedBy) : '', '.') : null,
      enAttente.length && !lance ? h('button', {
        type: 'button', class: 'secondaire' + (arme ? ' arme' : ''), 'data-cle': 'ordonner', onclick: ordonner,
      }, icone('mule'), arme ? 'Confirmer l’ordre de rapatriement' : 'Ordonner le rapatriement') : null))

    rendre.journal(JSON.stringify(journal.slice(-12).map(m => m.id)), () => h('section', { class: 'carte', 'aria-labelledby': 'journal-titre' },
      h('h3', { id: 'journal-titre' }, 'Journal des messages'),
      journal.length
        ? h('ol', { class: 'journal', reversed: true }, [...journal].slice(-12).reverse().map(m =>
          h('li', null, h('span', { class: 'journal-heure' }, heure(m.at)), h('span', { class: 'journal-de' }, m.from === 'qg' ? 'QG' : 'Explorateur'), h('span', null, resumeMessage(m)))))
        : h('p', null, 'Aucun message pour l’instant.')))

    action(enAttente.length
      ? { libelle: `Accuser réception (${enAttente.length})`, icone: 'coche', surClic: () => { qg.accuser() } }
      : { libelle: lance ? 'Rapatriement lancé' : arme ? 'Confirmer l’ordre de rapatriement' : 'Ordonner le rapatriement', icone: 'mule', ton: 'danger',
        desactivee: lance, raison: lance ? 'La mule a reçu l’ordre.' : arme ? 'Touchez encore pour transmettre l’ordre.' : null, surClic: ordonner })
  }

  qg.actualiser()
  const desabonner = qg.store.abonner(dessiner)
  dessiner()
  return () => { desabonner(); clearTimeout(desarmement) }
}
