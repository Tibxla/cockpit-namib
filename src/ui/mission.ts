/**
 * Service du cockpit : météo Open-Meteo (au plus une requête toutes les 15 min),
 * simulateur des capteurs et registre des alertes. Il ne tourne que dans l’onglet
 * qui tient le rôle d’explorateur.
 */
import {
  chargerMeteo, creerSimulateur, evaluerAlertes, meteoPerimee,
  type Alerte, type BulletinMeteo, type Capteurs, type EtatMule, type Scenario,
} from '../domaine/cockpit'
import { signalerAlerte, type Son } from './alertes'
import type { EtatApp } from './etat'
import { heure } from './format'
import { acquitterAlerte, doitInterrogerMeteo, fusionnerAlertes, INTERVALLE_METEO_MS, type EntreeAlerte } from './logique'
import { ecrireJson, fetchHorsLigne, fetchMeteo, horloge, lireJson, stockage } from './navigateur'
import type { Store } from './store'

const CLE_REQUETE = 'namib.meteo.derniere-requete'
export const CLE_ALERTES = 'namib.alertes.v1'
/** Graine choisie pour qu’aucun serpent aléatoire ne surgisse dans les vingt premières minutes. */
const GRAINE = 2026
const PAS_NORMAL_MS = 20_000
const PAS_RAPATRIEMENT_MS = 5_000
const RELANCE_MS = 60_000

/** Âge et péremption recalculés à l’instant donné, pour l’affichage. */
export function bulletinA(bulletin: BulletinMeteo, maintenant: number): BulletinMeteo {
  const reference = bulletin.meteo.instantReference
  return reference === undefined ? bulletin
    : { ...bulletin, ageMs: Math.max(0, maintenant - reference), perime: meteoPerimee(bulletin.meteo, maintenant) }
}

export interface LiensMission {
  surNouvelleAlerte(alerte: Alerte): void
  etatMule(): EtatMule | undefined
  surPas(capteurs: Capteurs): void
}

export function creerMission(store: Store<EtatApp>, son: Son, liens: LiensMission) {
  const simulateur = creerSimulateur({ graine: GRAINE, horloge })
  let dernierPas = 0
  let minuterie: ReturnType<typeof setInterval> | undefined
  let requete: Promise<boolean> | null = null
  let derniereTentative = -Infinity

  function derniereRequete(): number | null {
    const valeur = Number(stockage.lire(CLE_REQUETE))
    return Number.isFinite(valeur) && valeur > 0 ? valeur : null
  }

  async function lireCache(): Promise<void> {
    try {
      const bulletin = await chargerMeteo({ fetch: fetchHorsLigne, stockage, horloge })
      store.maj({ bulletin })
    } catch { /* Aucun bulletin en cache. */ }
  }

  /** Interroge Open-Meteo si la cadence le permet. Rend true si une requête est partie. */
  function actualiserMeteo(motif: 'demarrage' | 'periodique' | 'demande'): Promise<boolean> {
    if (requete) return requete
    const maintenant = horloge.maintenant()
    const { bulletin } = store.lire()
    const avant = derniereRequete()
    if (maintenant - derniereTentative < RELANCE_MS
      || !doitInterrogerMeteo({ bulletin: bulletin && bulletinA(bulletin, maintenant), derniereRequete: avant, maintenant, motif })) {
      return Promise.resolve(false)
    }
    derniereTentative = maintenant
    store.maj({ meteoChargement: true })
    requete = chargerMeteo({ fetch: fetchMeteo, stockage, horloge })
      .then(nouveau => {
        // Seule une réponse du réseau ouvre la fenêtre de 15 minutes ; un échec se retente après une minute.
        if (nouveau.source === 'reseau') {
          try { stockage.ecrire(CLE_REQUETE, String(maintenant)) } catch { /* Cadence tenue en mémoire. */ }
          store.maj({ derniereRequeteMeteo: maintenant })
        }
        store.maj({ bulletin: nouveau, meteoErreur: null })
      })
      .catch(() => { store.maj({ meteoErreur: 'Météo indisponible : aucun bulletin en cache pour le camp.' }) })
      .then(() => {
        requete = null
        store.maj({ meteoChargement: false })
        evaluer()
        return true
      })
    return requete
  }

  function enregistrerAlertes(alertes: EntreeAlerte[]): void {
    ecrireJson(CLE_ALERTES, alertes)
    store.maj({ alertes })
  }

  function evaluer(): void {
    const { bulletin, capteurs, alertes } = store.lire()
    const evaluees = evaluerAlertes({ horodatage: horloge.maintenant(), meteo: bulletin?.meteo ?? null, capteurs: capteurs ?? undefined })
    const { registre, nouvelles } = fusionnerAlertes(alertes, evaluees)
    enregistrerAlertes(registre)
    for (const alerte of nouvelles) {
      signalerAlerte(alerte, son)
      liens.surNouvelleAlerte(alerte)
    }
  }

  function pas(scenario?: Scenario): void {
    const maintenant = horloge.maintenant()
    const { bulletin } = store.lire()
    const air = bulletin && !meteoPerimee(bulletin.meteo, maintenant) ? bulletin.meteo.actuelle?.temperatureAir ?? undefined : undefined
    const capteurs = simulateur.pas({ temperatureAir: air, scenario, etatMule: liens.etatMule() })
    dernierPas = maintenant
    store.maj({ capteurs, ...(scenario ? { dernierScenario: { scenario, at: maintenant } } : {}) })
    liens.surPas(capteurs)
    evaluer()
  }

  function battement(): void {
    const maintenant = horloge.maintenant()
    const cadence = store.lire().ordre.status === 'en route' ? PAS_RAPATRIEMENT_MS : PAS_NORMAL_MS
    if (maintenant - dernierPas >= cadence - 100) pas()
    void actualiserMeteo('periodique')
  }

  return {
    async demarrer(): Promise<void> {
      const registre = lireJson<EntreeAlerte[]>(CLE_ALERTES)
      if (Array.isArray(registre)) {
        store.maj({ alertes: registre.filter(e => typeof e?.acquittee === 'boolean' &&
          ['danger', 'attention', 'info'].includes(e.alerte?.gravite) && Number.isFinite(e.alerte.horodatage) &&
          typeof e.alerte.id === 'string' && typeof e.alerte.titre === 'string' && typeof e.alerte.consigne === 'string') })
      }
      await lireCache()
      pas()
      void actualiserMeteo('demarrage')
      minuterie = setInterval(battement, PAS_RAPATRIEMENT_MS)
    },
    arreter(): void { clearInterval(minuterie) },
    pas,
    /** Action « Actualiser » : nouveaux relevés et météo si la cadence le permet. */
    async actualiser(): Promise<string> {
      pas()
      const partie = await actualiserMeteo('demande')
      if (partie) {
        const { meteoErreur, bulletin } = store.lire()
        return meteoErreur ?? (bulletin?.source === 'reseau' ? 'Relevés et météo actualisés.' : 'Réseau indisponible : météo relue dans le cache.')
      }
      const derniere = derniereRequete()
      return derniere && horloge.maintenant() - derniere < INTERVALLE_METEO_MS
        ? `Relevés actualisés. Météo déjà demandée à ${heure(derniere)} : prochaine requête à ${heure(derniere + INTERVALLE_METEO_MS)}.`
        : 'Relevés actualisés.'
    },
    acquitter(id?: string): void {
      enregistrerAlertes(acquitterAlerte(store.lire().alertes, id))
    },
  }
}

export type Mission = ReturnType<typeof creerMission>
