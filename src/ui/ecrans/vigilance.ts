/**
 * Écran Vigilance : score évalué automatiquement, sollicitation « Je suis là »,
 * statut de l’accéléromètre, transmission au QG, rapatriement et démonstration
 * d’une baisse de vigilance.
 */
import { creerZone, h, icone, pastille, texte } from '../dom'
import { anciennete, auteurOrdre, compteARebours, heure, niveau, nombre, ordre as libelleOrdre, tendance } from '../format'
import { horloge } from '../navigateur'
import type { StatutMouvement } from '../navigateur'
import { attenteExplorateur, mesure, type MonterEcran } from './types'

const MOUVEMENT: Record<StatutMouvement, { libelle: string, detail: string, ton: 'bon' | 'info' | 'attention' }> = {
  recherche: { libelle: 'Recherche du capteur', detail: 'Écoute de l’accéléromètre en cours.', ton: 'info' },
  autorisation: { libelle: 'Autorisation requise', detail: 'Le téléphone demande votre accord pour lire ses mouvements.', ton: 'attention' },
  actif: { libelle: 'Accéléromètre actif', detail: 'Vos mouvements comptent dans le score.', ton: 'bon' },
  absent: { libelle: 'Aucun accéléromètre', detail: 'Capteur absent sur cet appareil : il est ignoré, les réactions suffisent.', ton: 'info' },
  refuse: { libelle: 'Accès refusé', detail: 'Capteur ignoré : les réactions suffisent.', ton: 'attention' },
}

export const monterVigilance: MonterEcran = (racine, { app, action }) => {
  const { store, veille } = app
  const zones = { score: h('div'), controle: h('div'), facteurs: h('div'), capteurs: h('div'), liaison: h('div'), demo: h('div') }
  racine.append(...Object.values(zones))
  const rendre = Object.fromEntries(Object.entries(zones).map(([k, v]) => [k, creerZone(v)])) as Record<keyof typeof zones, ReturnType<typeof creerZone>>

  function dessiner(): void {
    const etat = store.lire()
    const maintenant = horloge.maintenant()
    if (!etat.explorateur) {
      rendre.score('attente', () => attenteExplorateur())
      action(null)
      return
    }
    const v = etat.vigilance
    rendre.score(JSON.stringify(v && [v.score, v.level, v.trend]), () => {
      if (!v) return h('section', { class: 'carte' }, h('p', null, 'Première évaluation en cours…'))
      const n = niveau(v.level)
      const t = tendance(v.trend)
      return h('section', { class: 'carte score ton-' + n.ton, 'aria-labelledby': 'score-titre' },
        h('div', { class: 'carte-titre' }, h('h3', { id: 'score-titre' }, 'Score d’éveil'), pastille(n.ton, n.libelle)),
        h('p', { class: 'score-valeur' }, h('span', { class: 'chiffre-geant', 'data-testid': 'score' }, String(v.score)), h('span', { class: 'unite' }, ' / 100')),
        h('div', { class: 'jauge', role: 'meter', 'aria-label': 'Score d’éveil', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': v.score, 'aria-valuetext': `${v.score} sur 100, ${n.libelle.toLowerCase()}` },
          h('span', { class: 'jauge-remplie', style: `width:${v.score}%` }),
          h('span', { class: 'jauge-seuil', style: 'left:45%' }), h('span', { class: 'jauge-seuil', style: 'left:80%' })),
        h('p', { class: 'jauge-legende' }, h('span', null, 'Critique'), h('span', null, 'En baisse'), h('span', null, 'Bonne')),
        h('p', { class: 'tendance' }, h('span', { 'aria-hidden': 'true', class: 'fleche' }, t.fleche), t.libelle))
    })

    const p = etat.sollicitation
    rendre.controle(JSON.stringify([p, etat.prochaineSollicitation]), () =>
      h('section', { class: 'carte' + (p ? ' controle-actif' : ''), 'aria-labelledby': 'controle-titre' },
        h('h3', { id: 'controle-titre' }, 'Contrôle de réaction'),
        p
          ? h('p', { class: 'controle-message' }, icone('main', 'icone grande'), 'Touchez « Je suis là » ', h('strong', { id: 'controle-compte' }, ''))
          : h('p', null, icone('horloge'), etat.prochaineSollicitation
            ? ['Prochain contrôle automatique à ', h('strong', null, heure(etat.prochaineSollicitation)), ' ', h('span', { id: 'controle-compte' }, '')]
            : 'Planification du prochain contrôle…'),
        h('p', { class: 'note' }, 'Les contrôles reviennent toutes les 10 min si tout va bien, 3 min si l’éveil baisse, 1 min s’il est critique, deux fois plus souvent dès 40 °C.')))
    majComptes()

    rendre.facteurs(JSON.stringify(v && [v.factors, v.reactions.medianMs, v.reactions.baselineMs, v.reactions.missedFraction]), () => v && h('section', { class: 'carte', 'aria-labelledby': 'facteurs-titre' },
      h('h3', { id: 'facteurs-titre' }, 'Ce qui compte'),
      h('ul', { class: 'facteurs' }, v.factors.map(f => h('li', null, f))),
      h('div', { class: 'grille-mesures trois' },
        mesure('Réaction', 'horloge', v.reactions.medianMs === null ? '–' : nombre(v.reactions.medianMs / 1000, 1), 's'),
        mesure('Référence', 'ok', v.reactions.baselineMs === null ? '–' : nombre(v.reactions.baselineMs / 1000, 1), 's'),
        mesure('Manqués', 'attention', v.reactions.missedFraction === null ? '–' : nombre(v.reactions.missedFraction * 100), '%'))))

    const m = MOUVEMENT[etat.mouvement]
    const activite = v?.activity
    rendre.capteurs(JSON.stringify([etat.mouvement, activite?.index, activite?.immobile]), () => h('section', { class: 'carte', 'aria-labelledby': 'mouvement-titre' },
      h('div', { class: 'carte-titre' }, h('h3', { id: 'mouvement-titre' }, 'Mouvement'), pastille(m.ton, m.libelle)),
      h('p', null, m.detail),
      activite ? h('p', null, 'Activité ', h('strong', null, `${activite.index}/100`), activite.immobile ? ' · immobile depuis 3 min' : '') : null,
      etat.mouvement === 'autorisation'
        ? h('button', { type: 'button', class: 'secondaire', 'data-cle': 'autoriser', onclick: () => { void veille.autoriserMouvement() } }, icone('main'), 'Autoriser l’accéléromètre')
        : null))

    const o = etat.ordre
    const lo = libelleOrdre(o)
    rendre.liaison(JSON.stringify([etat.dernierBilan, etat.dernierAccuse, o, Math.floor(maintenant / 30_000)]), () => h('section', { class: 'carte', 'aria-labelledby': 'liaison-titre' },
      h('h3', { id: 'liaison-titre' }, 'Transmission et rapatriement'),
      h('p', null, icone('antenne'), etat.dernierBilan ? ['Dernier bilan transmis ', h('strong', null, anciennete(maintenant - etat.dernierBilan)), ' (', heure(etat.dernierBilan), ').'] : 'Aucun bilan transmis.'),
      etat.dernierAccuse ? h('p', null, icone('ok'), 'Accusé de réception du QG à ', heure(etat.dernierAccuse), '.') : null,
      h('p', null, icone('mule'), 'Rapatriement : ', pastille(lo.ton, lo.libelle)),
      o.status !== 'aucun' && 'confirmedBy' in o ? h('p', { class: 'note' }, 'Confirmé ', auteurOrdre(o.confirmedBy), '.') : null,
      h('p', { class: 'note' }, 'Pour voir la réception, ouvrez l’écran du quartier général dans un second onglet.')))

    rendre.demo('fixe', () => h('section', { class: 'carte demo', 'aria-labelledby': 'demo-titre' },
      h('h3', { id: 'demo-titre' }, 'Démonstration et journal'),
      h('p', { class: 'note' }, 'La simulation ajoute des réactions lentes et deux contrôles manqués, comme un explorateur épuisé.'),
      h('div', { class: 'grille-boutons' },
        h('button', { type: 'button', class: 'secondaire', 'data-cle': 'simuler', onclick: () => veille.simulerBaisse() }, icone('pouls'), 'Simuler une baisse de vigilance'),
        h('button', { type: 'button', class: 'secondaire', 'data-cle': 'exporter', onclick: () => veille.exporterJournal() }, icone('telecharger'), 'Exporter le journal'))))

    action(p
      ? { libelle: 'Je suis là', icone: 'main', ton: 'danger', surClic: () => veille.repondre() }
      : { libelle: 'Me tester maintenant', icone: 'main', surClic: () => veille.testerMaintenant() })
  }

  function majComptes(): void {
    const etat = store.lire()
    const maintenant = horloge.maintenant()
    const compte = racine.querySelector('#controle-compte')
    if (etat.sollicitation) texte(compte, `(${compteARebours(etat.sollicitation.deadlineAt - maintenant)} restantes)`)
    else if (etat.prochaineSollicitation) texte(compte, `(dans ${compteARebours(etat.prochaineSollicitation - maintenant)})`)
  }

  const desabonner = store.abonner(dessiner)
  const minuterie = setInterval(majComptes, 1000)
  dessiner()
  return () => { desabonner(); clearInterval(minuterie) }
}
