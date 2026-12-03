/**
 * Écran Cockpit : décision de départ, alertes actives, scénarios de démonstration,
 * météo réelle et prévision, position, robots et physiologie simulés.
 */
import { conseilDepart, type Capteurs, type Meteo, type Scenario } from '../../domaine/cockpit'
import { creerZone, h, icone, marqueSimule, pastille, section } from '../dom'
import {
  avecUnite, cap, codeMeteo, coordonnee, DECISIONS, distance, ETATS_MULE, gravite, heure, jourCourt, nombre, sourceMeteo,
} from '../format'
import type { NomIcone } from '../icones'
import { aAcquitter } from '../logique'
import { bulletinA } from '../mission'
import { horloge } from '../navigateur'
import { attenteExplorateur, mesure, type MonterEcran } from './types'

const SCENARIOS: { id: Scenario, libelle: string, icone: NomIcone }[] = [
  { id: 'serpent', libelle: 'Serpent', icone: 'serpent' },
  { id: 'orage', libelle: 'Orage', icone: 'orage' },
  { id: 'coupChaleur', libelle: 'Coup de chaleur', icone: 'thermometre' },
  { id: 'batterieMuleFaible', libelle: 'Batterie de la mule', icone: 'batterie' },
]

function titreSimule(titre: string): HTMLElement {
  return h('div', { class: 'carte-titre' }, h('h3', null, titre), marqueSimule())
}

function carteMeteo(meteo: Meteo, source: { libelle: string, ton: 'danger' | 'attention' | 'info' | 'bon' }, fuseau?: string): HTMLElement {
  const actuelle = meteo.actuelle
  const ciel = codeMeteo(actuelle?.codeMeteo ?? null)
  return h('section', { class: 'carte' },
    h('div', { class: 'carte-titre' }, h('h3', null, 'Météo du camp'), pastille(source.ton, source.libelle)),
    actuelle
      ? h('div', { class: 'meteo-actuelle' },
        h('div', { class: 'meteo-temperature' }, icone(ciel.icone, 'icone grande'),
          h('span', { class: 'chiffre-geant' }, nombre(actuelle.temperatureAir), h('span', { class: 'unite' }, ' °C')),
          h('span', { class: 'meteo-ciel' }, ciel.libelle, h('br'), h('small', null, 'Observé à ' + heure(actuelle.horodatage, fuseau)))),
        h('div', { class: 'grille-mesures trois' },
          mesure('Hygrométrie', 'goutte', nombre(actuelle.hygrometrie), '%'),
          mesure('Vent', 'vent', nombre(actuelle.vent), 'km/h'),
          mesure('Rafales', 'vent', nombre(actuelle.rafales), 'km/h')))
      : h('p', null, 'Conditions actuelles indisponibles.'),
    meteo.journaliere.length
      ? h('table', { class: 'previsions' },
        h('caption', null, 'Prévision sur ' + meteo.journaliere.length + ' jours'),
        h('thead', null, h('tr', null,
          h('th', { scope: 'col' }, 'Jour'), h('th', { scope: 'col' }, 'Ciel'),
          h('th', { scope: 'col' }, 'Jour'), h('th', { scope: 'col' }, 'Nuit'), h('th', { scope: 'col' }, 'Vent'))),
        h('tbody', null, meteo.journaliere.map(jour => {
          const c = codeMeteo(jour.codeMeteo)
          return h('tr', null,
            h('th', { scope: 'row' }, jourCourt(jour.date)),
            h('td', null, icone(c.icone), h('span', { class: 'sr' }, c.libelle)),
            h('td', { class: 'chaud' }, avecUnite(jour.temperatureMax, '°')),
            h('td', null, avecUnite(jour.temperatureMin, '°')),
            h('td', null, avecUnite(jour.ventMax, 'km/h')))
        })))
      : null,
    meteo.horaire.length && meteo.horaire.some(x => x.hygrometrie !== null)
      ? h('p', { class: 'note' }, icone('goutte'), h('span', null, 'Hygrométrie des prochaines 24 h : de ',
        nombre(Math.min(...meteo.horaire.flatMap(x => x.hygrometrie ?? []))), ' à ',
        nombre(Math.max(...meteo.horaire.flatMap(x => x.hygrometrie ?? []))), ' %.'))
      : null,
    h('p', { class: 'note' }, 'Source : ',
      h('a', { href: 'https://open-meteo.com/', rel: 'noopener' }, 'Open-Meteo.com'),
      ' (données sous licence ',
      h('a', { href: 'https://creativecommons.org/licenses/by/4.0/deed.fr', rel: 'noopener' }, 'CC BY 4.0'),
      '), gardée en cache pour le hors ligne.'))
}

function cartePosition(capteurs: Capteurs): HTMLElement {
  const { position, retour } = capteurs.explorateur
  const direction = cap(retour.capDegres)
  const fleche = icone('fleche', 'icone boussole')
  fleche.style.transform = `rotate(${Math.round(retour.capDegres ?? 0)}deg)`
  return h('section', { class: 'carte' }, titreSimule('Position et retour au camp'),
    h('div', { class: 'retour' }, fleche,
      h('div', null,
        h('span', { class: 'chiffre-geant' }, distance(retour.distanceMetres)),
        h('p', { class: 'retour-cap' }, 'Cap vers le camp : ', h('strong', null, direction.libelle)))),
    h('p', { class: 'note' }, icone('position'), coordonnee(position.latitude, 'lat'), ' · ', coordonnee(position.longitude, 'lon')))
}

function carteRobots(capteurs: Capteurs): HTMLElement {
  const { mule, sentinelle, environnement } = capteurs
  const serpent = sentinelle.evenements.find(e => e.type === 'serpent')
  const orage = sentinelle.evenements.some(e => e.type === 'orage')
  const signalement = serpent && serpent.type === 'serpent' ? `Serpent à ${serpent.distanceMetres} m` : orage ? 'Orage détecté' : 'Rien à signaler'
  return h('section', { class: 'carte' }, titreSimule('Mule et sentinelle'),
    h('div', { class: 'robot' }, icone('mule', 'icone grande'),
      h('div', null, h('h4', null, 'Mule'), h('p', { class: 'fort' }, ETATS_MULE[mule.etat]),
        h('p', null, 'Batterie ', h('strong', { class: mule.batterie.valeur <= 20 ? 'texte-danger' : '' }, avecUnite(mule.batterie.valeur, '%')),
          ' · charge ', avecUnite(mule.chargeKg, 'kg')))),
    h('div', { class: 'robot' }, icone('radar', 'icone grande'),
      h('div', null, h('h4', null, 'Sentinelle'), h('p', { class: 'fort' }, signalement),
        h('p', null, 'Batterie ', h('strong', null, avecUnite(sentinelle.batterie.valeur, '%')),
          ' · air ', avecUnite(environnement.temperatureAir.valeur, '°C', 1), ' · sol ', avecUnite(environnement.temperatureSol.valeur, '°C', 1)))))
}

function cartePhysio(capteurs: Capteurs): HTMLElement {
  const p = capteurs.physio
  return h('section', { class: 'carte' }, titreSimule('Physiologie'),
    h('div', { class: 'grille-mesures' },
      mesure('Cœur', 'coeur', nombre(p.frequenceCardiaque.valeur), 'bpm'),
      mesure('Corps', 'thermometre', nombre(p.temperatureCorporelle.valeur, 1), '°C'),
      mesure('Hydratation', 'goutte', nombre(p.hydratation.valeur), '%'),
      mesure('Pas', 'pouls', nombre(p.pas))))
}

export const monterCockpit: MonterEcran = (racine, { app, action }) => {
  const { store, mission } = app
  const zones = {
    decision: h('div'), alertes: h('div'), scenarios: h('div'), meteo: h('div'), position: h('div'), robots: h('div'), physio: h('div'),
  }
  racine.append(...Object.values(zones))
  const rendre = {
    decision: creerZone(zones.decision), alertes: creerZone(zones.alertes), scenarios: creerZone(zones.scenarios),
    meteo: creerZone(zones.meteo), position: creerZone(zones.position), robots: creerZone(zones.robots), physio: creerZone(zones.physio),
  }

  function dessiner(): void {
    const etat = store.lire()
    const maintenant = horloge.maintenant()
    const minute = Math.floor(maintenant / 60_000)
    if (!etat.explorateur) {
      rendre.decision('attente', () => attenteExplorateur())
      action(null)
      return
    }
    const bulletin = etat.bulletin && bulletinA(etat.bulletin, maintenant)
    const meteo = bulletin?.meteo ?? null
    const fuseau = meteo?.fuseau ?? undefined
    const capteurs = etat.capteurs

    const conseil = capteurs ? conseilDepart(meteo, null, horloge, capteurs) : null
    rendre.decision(JSON.stringify([conseil, minute]), () => {
      if (!conseil) return h('section', { class: 'carte decision' }, h('p', null, 'Lecture des capteurs…'))
      const d = DECISIONS[conseil.decision]
      const creneau = conseil.prochainCreneau
      return h('section', { class: 'carte decision ton-' + d.ton, 'aria-labelledby': 'decision-titre' },
        h('p', { class: 'surtitre' }, 'Décision de départ'),
        h('h3', { id: 'decision-titre', class: 'decision-titre' }, icone(d.ton === 'bon' ? 'ok' : d.ton === 'attention' ? 'attention' : 'danger', 'icone grande'), d.titre),
        h('ul', { class: 'raisons' }, conseil.raisons.map(r => h('li', null, r))),
        h('p', { class: 'creneau' }, icone('horloge'), creneau
          ? h('span', null, 'Prochain créneau favorable : ', h('strong', null, heure(creneau.horodatage, fuseau)), ', ', avecUnite(creneau.temperatureAir, '°C'), '.')
          : h('span', null, 'Aucun créneau favorable connu dans les 24 h.')))
    })

    const registre = etat.alertes
    rendre.alertes(JSON.stringify([registre.map(e => [e.alerte.id, e.alerte.gravite, e.alerte.titre, e.acquittee, e.alerte.horodatage]), fuseau]), () =>
      h('section', { class: 'carte', 'aria-labelledby': 'alertes-titre' },
        h('div', { class: 'carte-titre' }, h('h3', { id: 'alertes-titre' }, 'Alertes actives'),
          h('span', { class: 'compteur' }, String(aAcquitter(registre).filter(e => e.alerte.gravite !== 'info').length), ' à acquitter')),
        registre.length
          ? h('ul', { class: 'alertes' }, registre.map(({ alerte, acquittee }) => {
            const g = gravite(alerte.gravite)
            return h('li', { class: 'alerte ton-' + g.ton + (acquittee ? ' acquittee' : '') },
              pastille(g.ton, g.libelle),
              h('div', { class: 'alerte-texte' },
                h('strong', null, alerte.titre), h('span', null, alerte.consigne),
                h('small', null, heure(alerte.horodatage, fuseau), acquittee && alerte.gravite !== 'info' ? ' · acquittée' : '')),
              !acquittee ? h('button', { type: 'button', class: 'secondaire', 'data-cle': 'acq-' + alerte.id, onclick: () => mission.acquitter(alerte.id) }, 'Acquitter') : null)
          }))
          : h('p', { class: 'calme' }, icone('ok'), 'Aucune alerte. Conditions sous contrôle.')))

    rendre.scenarios('fixe', () =>
      h('section', { class: 'carte demo', 'aria-labelledby': 'scenarios-titre' },
        h('div', { class: 'carte-titre' }, h('h3', { id: 'scenarios-titre' }, 'Scénarios de démonstration'), marqueSimule()),
        h('p', { class: 'note' }, 'Forcez un relevé simulé pour voir l’alerte vibrer et sonner.'),
        h('div', { class: 'grille-boutons' }, SCENARIOS.map(s =>
          h('button', { type: 'button', class: 'secondaire', 'data-cle': 'scenario-' + s.id, onclick: () => mission.pas(s.id) }, icone(s.icone), s.libelle)))))

    const source = bulletin && sourceMeteo(bulletin, maintenant, fuseau)
    rendre.meteo(JSON.stringify([meteo, source, etat.meteoErreur, etat.meteoChargement]), () => {
      if (source && meteo) return carteMeteo(meteo, source, fuseau)
      return h('section', { class: 'carte' }, h('div', { class: 'carte-titre' }, h('h3', null, 'Météo du camp')),
        h('p', null, etat.meteoChargement ? 'Chargement de la météo…' : etat.meteoErreur ?? 'Météo en attente.'))
    })

    if (capteurs) {
      rendre.position(JSON.stringify([capteurs.explorateur]), () => cartePosition(capteurs))
      rendre.robots(JSON.stringify([capteurs.mule, capteurs.sentinelle, capteurs.environnement]), () => carteRobots(capteurs))
      rendre.physio(JSON.stringify(capteurs.physio), () => cartePhysio(capteurs))
    }

    const premiere = aAcquitter(registre).find(e => e.alerte.gravite !== 'info')
    action(premiere
      ? { libelle: 'Acquitter l’alerte', icone: 'coche', ton: premiere.alerte.gravite === 'danger' ? 'danger' : 'normal', raison: premiere.alerte.titre, surClic: () => mission.acquitter(premiere.alerte.id) }
      : { libelle: 'Actualiser', icone: 'actualiser', surClic: () => { void mission.actualiser().then(message => app.annoncer(message)) } })
  }

  const desabonner = store.abonner(dessiner)
  const minuterie = setInterval(dessiner, 15_000)
  dessiner()
  return () => { desabonner(); clearInterval(minuterie) }
}
