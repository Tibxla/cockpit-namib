/**
 * Écran Sortie : durée, difficulté et mode par boutons, température préremplie
 * depuis la météo, paquetage requis par catégorie, inventaire de démonstration
 * ajustable d’un toucher et verdict verifierPaquetage toujours visible.
 */
import {
  INVENTAIRE_DEMO, paquetageRequis, SORTIE_DEMO, verifierPaquetage,
  type ArticleId, type ArticleRequis, type Inventaire, type Sortie, type StockArticle,
} from '../../domaine/checklists'
import { annoncer } from '../alertes'
import { creerZone, h, icone, pastille } from '../dom'
import { avecUnite, dureeSortie, heure, nombre, pluriel } from '../format'
import type { NomIcone } from '../icones'
import { dureeACouvrir, temperatureSortie } from '../logique'
import { ecrireJson, horloge, lireJson } from '../navigateur'
import { mesure, type MonterEcran } from './types'

const CLE = 'namib.sortie.v1'
const DUREES = [2, 4, 8, 24, 96]
const DIFFICULTES: Sortie['difficulte'][] = ['facile', 'moyenne', 'difficile']
const MODES: Sortie['mode'][] = ['à pied', 'avec la mule']
const CATEGORIES: { id: ArticleRequis['categorie'], libelle: string, icone: NomIcone }[] = [
  { id: 'eau', libelle: 'Eau', icone: 'goutte' },
  { id: 'vivres', libelle: 'Vivres', icone: 'sac' },
  { id: 'communication', libelle: 'Communication', icone: 'antenne' },
  { id: 'sécurité', libelle: 'Sécurité', icone: 'danger' },
  { id: 'technique', libelle: 'Technique', icone: 'position' },
  { id: 'énergie', libelle: 'Énergie', icone: 'batterie' },
]
/** Appareils dont la charge et la connectique comptent dans la vérification. */
const AVEC_CHARGE = new Set<ArticleId>(['radio', 'satellite', 'balise', 'gps', 'frontale', 'batterie'])
const AVEC_CABLE = new Set<ArticleId>(['radio', 'satellite', 'gps', 'frontale'])

interface Preparation {
  sortie: Sortie
  inventaire: Inventaire
  temperatureManuelle: boolean
  valideLe: number | null
}

function charger(): Preparation {
  const lu = lireJson<Partial<Preparation>>(CLE)
  return {
    sortie: { ...SORTIE_DEMO, ...(lu?.sortie ?? {}) },
    inventaire: lu?.inventaire ?? INVENTAIRE_DEMO,
    temperatureManuelle: lu?.temperatureManuelle ?? false,
    valideLe: lu?.valideLe ?? null,
  }
}

function groupe(libelle: string, valeurs: readonly string[], courant: string, rendu: (v: string) => string, choisir: (v: string) => void, cle: string) {
  return h('fieldset', { class: 'choix' }, h('legend', null, libelle),
    h('div', { class: 'segments' }, valeurs.map(v => h('button', {
      type: 'button', 'aria-pressed': String(v === courant), 'data-cle': cle + '-' + v, onclick: () => choisir(v),
    }, rendu(v)))))
}

export const monterSortie: MonterEcran = (racine, { app, action }) => {
  let p = charger()
  const verdictZone = h('div', { class: 'verdict-collant' })
  const corps = h('div')
  racine.append(verdictZone, corps)
  const rendreVerdict = creerZone(verdictZone)
  const rendreCorps = creerZone(corps)

  function modifier(changement: Partial<Preparation>): void {
    p = { ...p, ...changement, valideLe: changement.valideLe ?? null }
    ecrireJson(CLE, p)
    dessiner()
  }

  function stock(id: ArticleId, changement: Partial<StockArticle>): void {
    const avant = p.inventaire[id] ?? { quantite: 0 }
    modifier({ inventaire: { ...p.inventaire, [id]: { ...avant, ...changement } } })
  }

  function ligne(article: ArticleRequis | null, id: ArticleId, libelle: string, s: Sortie): HTMLElement {
    const present = p.inventaire[id] ?? { quantite: 0 }
    const emporte = present.quantite > 0
    const incomplet = emporte && article !== null && present.quantite < article.quantite
    const unite = article?.unite === 'L' ? 'L' : ''
    const requis = article ? `${nombre(article.quantite, article.unite === 'L' ? 1 : 0)} ${article.unite === 'L' ? 'L' : article.quantite > 1 ? article.unite + 's' : article.unite}` : 'facultatif'
    const autonomie = present.chargePourcent !== undefined && present.autonomiePleineHeures !== undefined
      ? present.chargePourcent / 100 * present.autonomiePleineHeures : null
    const besoin = dureeACouvrir(s.dureeHeures)
    return h('li', { class: 'article' + (emporte ? '' : ' absent') },
      h('div', { class: 'article-entete' },
        h('div', null, h('strong', null, libelle),
          h('span', { class: 'article-meta' }, 'Requis : ', requis, article ? ' · porté par ' + (article.porteur === 'mule' ? 'la mule' : 'vous') : '')),
        h('button', {
          type: 'button', class: 'bascule', 'aria-pressed': String(emporte && !incomplet), 'data-cle': 'emporte-' + id,
          'aria-label': libelle + ' emporté',
          onclick: () => stock(id, { quantite: emporte && !incomplet ? 0 : Math.max(present.quantite, article?.quantite ?? 1) }),
        }, icone(emporte && !incomplet ? 'coche' : 'plus'), incomplet ? 'Compléter' : emporte ? 'Emporté' : 'Emporter')),
      emporte ? h('div', { class: 'article-reglages' },
        h('div', { class: 'reglage' },
          h('button', { type: 'button', class: 'pas', 'aria-label': 'Retirer un ' + (unite ? 'litre' : 'exemplaire') + ' : ' + libelle, 'data-cle': 'moins-' + id, onclick: () => stock(id, { quantite: Math.max(0, present.quantite - 1) }) }, icone('moins')),
          h('span', { class: 'reglage-valeur' }, nombre(present.quantite, unite ? 1 : 0), unite ? ' L' : ' ×'),
          h('button', { type: 'button', class: 'pas', 'aria-label': 'Ajouter un ' + (unite ? 'litre' : 'exemplaire') + ' : ' + libelle, 'data-cle': 'plus-' + id, onclick: () => stock(id, { quantite: present.quantite + 1 }) }, icone('plus'))),
        AVEC_CHARGE.has(id) && present.chargePourcent !== undefined ? h('div', { class: 'reglage' },
          h('button', { type: 'button', class: 'pas', 'aria-label': 'Baisser la charge : ' + libelle, 'data-cle': 'decharger-' + id, onclick: () => stock(id, { chargePourcent: Math.max(0, present.chargePourcent! - 10) }) }, icone('moins')),
          h('span', { class: 'reglage-valeur' }, icone('batterie'), `${present.chargePourcent} %`),
          h('button', { type: 'button', class: 'pas', 'aria-label': 'Charger : ' + libelle, 'data-cle': 'charger-' + id, onclick: () => stock(id, { chargePourcent: Math.min(100, present.chargePourcent! + 10) }) }, icone('plus'))) : null,
        AVEC_CABLE.has(id) ? h('button', {
          type: 'button', class: 'bascule', 'aria-pressed': String(present.cableCompatible === true), 'data-cle': 'cable-' + id,
          'aria-label': 'Câble compatible : ' + libelle, onclick: () => stock(id, { cableCompatible: present.cableCompatible !== true }),
        }, icone('cable'), 'Câble') : null) : null,
      emporte && autonomie !== null && id !== 'batterie'
        ? h('p', { class: 'article-autonomie' + (autonomie * (id === 'balise' ? present.quantite : 1) < besoin ? ' texte-danger' : '') },
          'Autonomie ', avecUnite(autonomie * (id === 'balise' ? present.quantite : 1), 'h', 1), ' pour ', avecUnite(besoin, 'h', 1), ' à couvrir')
        : null)
  }

  function prevoirSortie(maintenant: number) {
    const jours = app.store.lire().bulletin?.meteo.journaliere ?? []
    const auto = temperatureSortie(jours, maintenant, p.sortie.dureeHeures)
    const s = p.temperatureManuelle ? p.sortie : { ...p.sortie, temperatureMax: auto }
    return { s, auto, verdict: verifierPaquetage(s, p.inventaire) }
  }

  function dessiner(): void {
    const { s, auto, verdict } = prevoirSortie(horloge.maintenant())
    const requis = paquetageRequis(s)
    const bloquants = verdict.manques.filter(m => m.gravite === 'bloquant')
    const conseilles = verdict.manques.filter(m => m.gravite === 'conseillé')

    rendreVerdict(JSON.stringify([verdict, p.valideLe]), () =>
      h('div', { class: 'verdict ton-' + (verdict.pret ? 'bon' : 'danger'), role: 'status' },
        icone(verdict.pret ? 'ok' : 'danger', 'icone grande'),
        h('div', null,
          h('strong', { class: 'verdict-titre' }, verdict.pret ? (p.valideLe ? 'Départ validé à ' + heure(p.valideLe) : 'Paquetage prêt') : 'Paquetage incomplet'),
          h('span', null, verdict.pret
            ? (conseilles.length ? pluriel(conseilles.length, 'conseil') + ' à lire' : 'Rien ne manque.')
            : pluriel(bloquants.length, 'manque bloquant', 'manques bloquants')))))

    rendreCorps(JSON.stringify([s, p.inventaire, p.temperatureManuelle, auto]), () => {
      const parCategorie = CATEGORIES.map(c => ({ ...c, articles: requis.filter(a => a.categorie === c.id) }))
      const supplementaires = (Object.keys(p.inventaire) as ArticleId[]).filter(id => !requis.some(a => a.id === id))
      return [
        h('section', { class: 'carte', 'aria-labelledby': 'trajet-titre' },
          h('h3', { id: 'trajet-titre' }, 'Trajet prévu'),
          groupe('Durée', DUREES.map(String), String(s.dureeHeures), v => dureeSortie(Number(v)), v => modifier({ sortie: { ...p.sortie, dureeHeures: Number(v) } }), 'duree'),
          groupe('Difficulté', DIFFICULTES, s.difficulte, v => v[0]!.toUpperCase() + v.slice(1), v => modifier({ sortie: { ...p.sortie, difficulte: v as Sortie['difficulte'] } }), 'difficulte'),
          groupe('Mode', MODES, s.mode, v => v[0]!.toUpperCase() + v.slice(1), v => modifier({ sortie: { ...p.sortie, mode: v as Sortie['mode'] } }), 'mode'),
          h('fieldset', { class: 'choix' }, h('legend', null, 'Température maximale prévue'),
            h('div', { class: 'reglage large' },
              h('button', { type: 'button', class: 'pas', 'aria-label': 'Baisser la température prévue', 'data-cle': 'temp-moins', onclick: () => modifier({ temperatureManuelle: true, sortie: { ...s, temperatureMax: (s.temperatureMax ?? 35) - 1 } }) }, icone('moins')),
              h('span', { class: 'reglage-valeur chiffre-grand' }, avecUnite(s.temperatureMax, '°C', 1)),
              h('button', { type: 'button', class: 'pas', 'aria-label': 'Monter la température prévue', 'data-cle': 'temp-plus', onclick: () => modifier({ temperatureManuelle: true, sortie: { ...s, temperatureMax: (s.temperatureMax ?? 35) + 1 } }) }, icone('plus'))),
            h('p', { class: 'note' }, p.temperatureManuelle
              ? h('button', { type: 'button', class: 'lien-bouton', 'data-cle': 'temp-auto', onclick: () => modifier({ temperatureManuelle: false }) },
                auto === undefined ? 'Reprendre le calcul prudent' : 'Reprendre la météo (' + avecUnite(auto, '°C', 1) + ')')
              : auto === undefined ? 'Calcul prudent du paquetage. Prévision incomplète pour la sortie.' : 'Maximum prévu au camp pendant la sortie.'))),
        h('section', { class: 'carte', 'aria-labelledby': 'manques-titre' },
          h('h3', { id: 'manques-titre' }, 'Vérification'),
          h('div', { class: 'grille-mesures' },
            mesure('À couvrir', 'horloge', nombre(dureeACouvrir(s.dureeHeures), 1), 'h'),
            mesure('Bloquants', 'danger', nombre(bloquants.length))),
          verdict.manques.length
            ? h('ul', { class: 'manques' }, verdict.manques.map(m =>
              h('li', null, pastille(m.gravite === 'bloquant' ? 'danger' : 'attention', m.gravite === 'bloquant' ? 'Bloquant' : 'Conseillé'), h('span', null, m.message))))
            : h('p', { class: 'calme' }, icone('ok'), 'Tout le matériel requis est présent et chargé.')),
        ...parCategorie.filter(c => c.articles.length).map(c =>
          h('section', { class: 'carte', 'aria-labelledby': 'cat-' + c.id },
            h('h3', { id: 'cat-' + c.id }, icone(c.icone), c.libelle),
            h('ul', { class: 'articles' }, c.articles.map(a => ligne(a, a.id, a.libelle, s))))),
        supplementaires.length ? h('section', { class: 'carte', 'aria-labelledby': 'cat-plus' },
          h('h3', { id: 'cat-plus' }, icone('batterie'), 'Réserve d’énergie'),
          h('ul', { class: 'articles' }, supplementaires.map(id => ligne(null, id, id === 'batterie' ? 'Batterie externe' : id, s)))) : null,
      ]
    })

    action({
      libelle: p.valideLe && verdict.pret ? 'Départ validé' : 'Valider le départ', icone: 'coche',
      desactivee: !verdict.pret || (p.valideLe !== null),
      raison: !verdict.pret
        ? `Départ bloqué : ${bloquants[0]?.message ?? 'paquetage incomplet.'}${bloquants.length > 1 ? ` (et ${bloquants.length - 1} autre${bloquants.length > 2 ? 's' : ''})` : ''}`
        : p.valideLe ? 'Modifiez la sortie pour en préparer une autre.' : null,
      surClic: () => {
        const maintenant = horloge.maintenant()
        const controle = prevoirSortie(maintenant).verdict
        if (!controle.pret) {
          dessiner()
          annoncer('Départ bloqué. ' + controle.manques[0]!.message)
          return
        }
        modifier({ valideLe: maintenant })
        annoncer('Départ validé à ' + heure(maintenant) + '. Bonne sortie.')
      },
    })
  }

  const desabonner = app.store.abonner(etat => { if (etat.bulletin) dessiner() })
  dessiner()
  return desabonner
}
