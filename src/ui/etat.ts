import type { BulletinMeteo, Capteurs, Scenario } from '../domaine/cockpit'
import type { ReturnOrder, Vigilance } from '../domaine/teleassistance'
import type { EtatSon } from './alertes'
import type { EntreeAlerte, PromptSimule } from './logique'
import type { StatutMouvement } from './navigateur'

/** État partagé par les écrans de l’onglet. Les services le mettent à jour, les écrans s’y abonnent. */
export interface EtatApp {
  /** Cet onglet tient le rôle d’explorateur : il simule les capteurs et émet vers le QG. */
  explorateur: boolean
  bulletin: BulletinMeteo | null
  meteoChargement: boolean
  meteoErreur: string | null
  derniereRequeteMeteo: number | null
  capteurs: Capteurs | null
  dernierScenario: { scenario: Scenario, at: number } | null
  alertes: EntreeAlerte[]
  vigilance: Vigilance | null
  sollicitation: PromptSimule | null
  prochaineSollicitation: number | null
  mouvement: StatutMouvement
  ordre: ReturnOrder
  dernierContact: number | null
  dernierBilan: number | null
  dernierAccuse: number | null
  son: EtatSon
}

export const ETAT_INITIAL: EtatApp = {
  explorateur: false,
  bulletin: null,
  meteoChargement: false,
  meteoErreur: null,
  derniereRequeteMeteo: null,
  capteurs: null,
  dernierScenario: null,
  alertes: [],
  vigilance: null,
  sollicitation: null,
  prochaineSollicitation: null,
  mouvement: 'recherche',
  ordre: { status: 'aucun' },
  dernierContact: null,
  dernierBilan: null,
  dernierAccuse: null,
  son: 'inactif',
}
