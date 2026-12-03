/**
 * Service de la vue QG : liaison au rôle « qg », projection du journal par le
 * domaine (etatVuParQG), accusés de réception et ordre de rapatriement. Il tourne
 * dans chaque onglet pour tenir la pastille du QG à jour.
 */
import { creerLiaisonQG, etatVuParQG, type HeadquartersView, type Message, type ReturnOrder } from '../domaine/teleassistance'
import { annoncer } from './alertes'
import { alertesEnAttente, dernierOrdre, ordreDuQG } from './logique'
import { horloge, ouvrirCanal, stockage } from './navigateur'
import { creerStore } from './store'
import { lireDebutVeille, NOM_CANAL } from './veille'

const CLE_DEBUT_QG = 'namib.qg.debut'

export interface EtatQG {
  vue: HeadquartersView
  journal: Message[]
  enAttente: { id: string, texte: string, at: number }[]
  ordre: ReturnOrder
  debut: number
  maintenant: number
}

function debutDeVeille(maintenant: number): number {
  let propre = Number(stockage.lire(CLE_DEBUT_QG))
  if (!Number.isFinite(propre) || propre <= 0 || propre > maintenant) {
    propre = maintenant
    try { stockage.ecrire(CLE_DEBUT_QG, String(propre)) } catch { /* Gardé en mémoire. */ }
  }
  const explorateur = lireDebutVeille()
  return explorateur !== null && explorateur <= maintenant ? Math.min(explorateur, propre) : propre
}

export function creerServiceQG() {
  const liaison = creerLiaisonQG({ canal: ouvrirCanal(NOM_CANAL), stockage, horloge, role: 'qg' })

  function projeter(): EtatQG {
    const maintenant = horloge.maintenant()
    const journal = liaison.journal()
    const debut = debutDeVeille(maintenant)
    return {
      vue: etatVuParQG(journal, horloge, debut), journal,
      enAttente: alertesEnAttente(journal, debut, maintenant), ordre: dernierOrdre(journal.filter(m => m.at >= debut && m.at <= maintenant)),
      debut, maintenant,
    }
  }

  const store = creerStore<EtatQG>(projeter())
  const actualiser = () => store.maj(projeter())
  liaison.abonner(actualiser)
  // Les messages de l’onglet explorateur arrivent par le canal ; le minuteur suit
  // l’ancienneté du dernier contact et détecte le silence.
  setInterval(actualiser, 5000)

  return {
    store,
    actualiser,
    accuser(): number {
      const ids = store.lire().enAttente.map(a => a.id)
      for (const id of ids) {
        try { liaison.emettre({ type: 'accuse', messageId: id }) } catch { /* Journal saturé. */ }
      }
      if (ids.length) annoncer(ids.length > 1 ? `${ids.length} alertes accusées.` : 'Alerte accusée.')
      return ids.length
    },
    ordonner(): boolean {
      const etat = store.lire()
      const silencieux = etat.vue.alerts.some(a => a.startsWith('Explorateur silencieux'))
      const ordre = ordreDuQG(etat.ordre, horloge.maintenant(), silencieux)
      if (!ordre) return false
      try {
        liaison.emettre({ type: 'rapatriement', order: ordre })
      } catch { return false }
      annoncer('Ordre de rapatriement transmis à l’explorateur.', true)
      return true
    },
  }
}

export type ServiceQG = ReturnType<typeof creerServiceQG>
