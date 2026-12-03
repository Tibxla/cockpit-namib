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
  zones.note.append(h('p', { class: 'carte note' }, icone('lien'),
    'Démo : cette vue lit les onglets de ce navigateur. En mission, le lien passerait par le satellite.'))
  const rendreEtat = creerZone(zones.etat)
  const rendrePosition = creerZone(zones.position)
  const rendreOrdre = creerZone(zones.ordre)
  const compteur = h('span', { class: 'compteur' })
  const alertes = h('ul', { class: 'alertes', 'aria-live': 'assertive', 'aria-relevant': 'additions' })
  const calme = h('p', { class: 'calme' }, icone('ok'), 'Aucune alerte.')
  const attente = h('p', { class: 'note' })
  zones.alertes.append(h('section', { class: 'carte', 'aria-labelledby': 'alertes-qg-titre' },
    h('div', { class: 'carte-titre' }, h('h3', { id: 'alertes-qg-titre' }, 'Alertes reçues'), compteur), alertes, calme, attente))
  const affichees = new Map<string, HTMLElement>()
  const messages = h('div')
  zones.journal.append(h('section', { class: 'carte', 'aria-labelledby': 'journal-titre' },
    h('h3', { id: 'journal-titre' }, 'Journal des messages'), messages))
  const rendreMessages = creerZone(messages)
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

    const v = vue.vigilance
    const etat = vue.state
    rendreEtat(JSON.stringify([v, etat?.medianReactionMs, etat?.activityIndex, vue.lastMessageAgeMs === null ? null : Math.floor(vue.lastMessageAgeMs / 5000), debut]), () => {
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

    // Chaque message a son identifiant, même quand deux dangers ont le même texte.
    // Les alertes calculées par le QG (silence, vigilance) durent tant que leur cause persiste.
    const actives = new Map(enAttente.map(a => [a.id, a.texte]))
    const recues = new Set(actives.values())
    for (const texte of vue.alerts) {
      if (!recues.has(texte)) actives.set(texte, texte)
    }
    for (const [cle, ligne] of affichees) {
      if (actives.has(cle)) continue
      ligne.remove()
      affichees.delete(cle)
    }
    for (const [cle, texte] of actives) {
      if (affichees.has(cle)) continue
      const ligne = h('li', { class: 'alerte ton-danger' }, pastille('danger', 'Alerte'), h('div', { class: 'alerte-texte' }, h('strong', null, texte)))
      alertes.append(ligne)
      affichees.set(cle, ligne)
    }
    compteur.textContent = String(actives.size)
    calme.hidden = actives.size > 0
    attente.hidden = !enAttente.length
    attente.textContent = enAttente.length === 1 ? 'Une alerte attend votre accusé de réception.' : `${enAttente.length} alertes attendent votre accusé de réception.`

    const position = etat?.position
    rendrePosition(JSON.stringify(position), () => h('section', { class: 'carte', 'aria-labelledby': 'position-qg-titre' },
      h('h3', { id: 'position-qg-titre' }, 'Position transmise'),
      position
        ? [h('p', { class: 'fort' }, icone('position'), coordonnee(position.latitude, 'lat'), ' · ', coordonnee(position.longitude, 'lon')),
          h('p', null, 'À ', h('strong', null, distance(retourAuCamp(position).distanceMetres)), ' du camp.')]
        : h('p', null, 'Position inconnue.')))

    const lo = libelleOrdre(ordre)
    const reception = ordre.status === 'confirme' ? 'En attente de réception par l’explorateur.' : 'La mule a reçu l’ordre.'
    rendreOrdre(JSON.stringify([ordre, arme, enAttente.length > 0]), () => h('section', { class: 'carte', 'aria-labelledby': 'ordre-titre' },
      h('h3', { id: 'ordre-titre' }, 'Ordre de rapatriement'),
      h('p', null, pastille(lo.ton, lo.libelle)),
      ordre.status === 'confirme' && enAttente.length > 0 ? h('p', null, reception) : null,
      'reason' in ordre ? h('p', { class: 'note' }, 'Motif : ', ordre.reason.toLowerCase().replace(/\.$/, ''),
        'confirmedBy' in ordre ? ', confirmé ' + auteurOrdre(ordre.confirmedBy) : '', '.') : null,
      enAttente.length && !lance ? h('button', {
        type: 'button', class: 'secondaire' + (arme ? ' arme' : ''), 'data-cle': 'ordonner', onclick: ordonner,
      }, icone('mule'), arme ? 'Confirmer l’ordre de rapatriement' : 'Ordonner le rapatriement') : null))

    rendreMessages(JSON.stringify(journal.slice(-12).map(m => m.id)), () =>
      journal.length
        ? h('ol', { class: 'journal', reversed: true }, [...journal].slice(-12).reverse().map(m =>
          h('li', null, h('span', { class: 'journal-heure' }, heure(m.at)), h('span', { class: 'journal-de' }, m.from === 'qg' ? 'QG' : 'Explorateur'), h('span', null, resumeMessage(m)))))
        : h('p', null, 'Aucun message pour l’instant.'))

    if (enAttente.length) {
      action({ libelle: `Accuser réception (${enAttente.length})`, icone: 'coche', surClic: () => { qg.accuser() } })
    } else if (lance) {
      action({ libelle: ordre.status === 'confirme' ? 'Ordre transmis' : 'Rapatriement lancé',
        icone: 'mule', ton: 'danger', desactivee: true, raison: reception, surClic: ordonner })
    } else {
      action({ libelle: arme ? 'Confirmer l’ordre de rapatriement' : 'Ordonner le rapatriement',
        icone: 'mule', ton: 'danger', raison: arme ? 'Touchez encore pour transmettre l’ordre.' : null, surClic: ordonner })
    }
  }

  qg.actualiser()
  const desabonner = qg.store.abonner(dessiner)
  dessiner()
  return () => { desabonner(); clearTimeout(desarmement) }
}
