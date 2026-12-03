/**
 * Règles propres à l’interface, pures et testées : verrouillage des alertes jusqu’à
 * acquittement, cadence des requêtes météo, scénario de baisse de vigilance et
 * lecture du journal côté QG. Les règles métier restent dans src/domaine.
 */
import { avancement, decocherTache, type EtatChecklists, type Protocole } from '../domaine/checklists'
import type { Alerte, BulletinMeteo, Gravite, PrevisionJour } from '../domaine/cockpit'
import { transitionRapatriement, type Message, type Prompt, type ReturnOrder } from '../domaine/teleassistance'
import { expandJournal } from '../domaine/teleassistance/journal'

const RANG: Record<Gravite, number> = { danger: 2, attention: 1, info: 0 }

export interface EntreeAlerte {
  readonly alerte: Alerte
  /** Une alerte d’information n’attend jamais d’acquittement. */
  readonly acquittee: boolean
}

function trier(entrees: EntreeAlerte[]): EntreeAlerte[] {
  return entrees.sort((a, b) => RANG[b.alerte.gravite] - RANG[a.alerte.gravite] || b.alerte.horodatage - a.alerte.horodatage)
}

/**
 * Fusionne la dernière évaluation dans le registre. Une alerte danger ou attention
 * reste affichée jusqu’à son acquittement, même si sa cause disparaît (un serpent
 * signalé pendant un seul relevé). Elle n’est signalée qu’à son apparition ou quand
 * sa gravité augmente. Une alerte acquittée disparaît avec sa cause et peut revenir.
 */
export function fusionnerAlertes(registre: readonly EntreeAlerte[], evaluees: readonly Alerte[]) {
  const precedentes = new Map(registre.map(entree => [entree.alerte.id, entree]))
  const vues = new Set<string>()
  const suivant: EntreeAlerte[] = []
  const nouvelles: Alerte[] = []
  for (const alerte of evaluees) {
    if (vues.has(alerte.id)) continue
    vues.add(alerte.id)
    const avant = precedentes.get(alerte.id)
    const info = alerte.gravite === 'info'
    if (!avant || RANG[alerte.gravite] > RANG[avant.alerte.gravite]) {
      suivant.push({ alerte, acquittee: info })
      if (!info) nouvelles.push(alerte)
    } else if (!avant.acquittee && RANG[avant.alerte.gravite] > RANG[alerte.gravite]) {
      suivant.push(avant)
    } else {
      suivant.push({ alerte, acquittee: avant.acquittee || info })
    }
  }
  for (const entree of registre) {
    if (!vues.has(entree.alerte.id) && !entree.acquittee) suivant.push(entree)
  }
  return { registre: trier(suivant), nouvelles }
}

/** Acquitte l’alerte donnée, ou la plus grave encore en attente. */
export function acquitterAlerte(registre: readonly EntreeAlerte[], id?: string): EntreeAlerte[] {
  const cible = id ?? aAcquitter(registre)[0]?.alerte.id
  return registre.map(entree => entree.alerte.id === cible ? { ...entree, acquittee: true } : entree)
}

export function aAcquitter(registre: readonly EntreeAlerte[]): EntreeAlerte[] {
  return trier(registre.filter(entree => !entree.acquittee))
}

export const INTERVALLE_METEO_MS = 15 * 60_000

/** Maximum des journées traversées au camp (UTC+2). Une journée manquante laisse le domaine appliquer son barème prudent. */
export function temperatureSortie(jours: readonly PrevisionJour[], depart: number, dureeHeures: number): number | undefined {
  const heure = 3_600_000
  const jour = 24 * heure
  const debutLocal = depart + 2 * heure
  const premier = Math.floor(debutLocal / jour)
  const dernier = Math.floor((debutLocal + dureeHeures * heure - 1) / jour)
  let maximum = -Infinity
  for (let i = premier; i <= dernier; i++) {
    const date = new Date(i * jour).toISOString().slice(0, 10)
    const valeur = jours.find(j => j.date === date)?.temperatureMax
    if (valeur == null || !Number.isFinite(valeur)) return undefined
    maximum = Math.max(maximum, valeur)
  }
  return Number.isFinite(maximum) ? maximum : undefined
}

/**
 * Au plus une requête Open-Meteo toutes les 15 minutes. Au démarrage, seulement si
 * le cache manque ou est périmé ; ensuite, quand le bulletin a plus de 15 minutes,
 * ou sur demande explicite de l’explorateur.
 */
export function doitInterrogerMeteo(options: {
  bulletin: BulletinMeteo | null
  derniereRequete: number | null
  maintenant: number
  motif: 'demarrage' | 'periodique' | 'demande'
}): boolean {
  const { bulletin, derniereRequete, maintenant, motif } = options
  if (derniereRequete !== null && maintenant >= derniereRequete && maintenant - derniereRequete < INTERVALLE_METEO_MS) return false
  if (!bulletin || bulletin.perime) return true
  if (motif === 'demande') return true
  if (motif === 'demarrage') return false
  return bulletin.ageMs >= INTERVALLE_METEO_MS
}

export type PromptSimule = Prompt & { readonly simule?: true }

/**
 * Sollicitations datées dans le passé qui reproduisent une baisse de vigilance :
 * trois réponses rapides de calibrage si la référence manque, deux réponses
 * lentes, puis deux sollicitations manquées après le dernier contact de
 * l’explorateur. Toutes sont closes à l’instant donné, dans la fenêtre de
 * 15 minutes du domaine, pour déclencher la chaîne complète jusqu’au rapatriement.
 */
export function genererBaisse(maintenant: number, dernierContact: number | null, calibrer: boolean): PromptSimule[] {
  const delais = [...(calibrer ? [450, 520, 480] : []), 2600, 3100]
  const debut = maintenant - 150_000
  const reponses: PromptSimule[] = delais.map((delai, i) => {
    const appearedAt = debut + i * 15_000
    return { appearedAt, deadlineAt: appearedAt + 15_000, answeredAt: appearedAt + delai, simule: true }
  })
  const derniereReponse = Math.max(...reponses.map(p => p.answeredAt!))
  const depart = Math.max(maintenant - 60_000, (dernierContact ?? -Infinity) + 1, derniereReponse + 1)
  const pas = Math.max(1, (maintenant - depart) / 2)
  const manques = [0, 1].map(i => {
    const appearedAt = Math.floor(depart + i * pas)
    return { appearedAt, deadlineAt: appearedAt + Math.max(1, Math.floor(pas * 0.9)), answeredAt: null, simule: true as const }
  })
  return [...reponses, ...manques]
}

function chronologique(a: Message, b: Message): number {
  return a.at - b.at || a.sequence - b.sequence || a.from.localeCompare(b.from)
}

/** Alertes de l’explorateur que le QG n’a pas encore accusées, avec leur identifiant. */
export function alertesEnAttente(journal: readonly Message[], debut = -Infinity, fin = Infinity): { id: string, texte: string, at: number }[] {
  const attente = new Map<string, { id: string, texte: string, at: number }>()
  for (const { id, from, at, payload } of expandJournal(journal)) {
    if (at < debut || at > fin) continue
    if (from === 'explorateur' && payload.type === 'alerte') attente.set(id, { id, texte: payload.text, at })
    if (from === 'qg' && payload.type === 'accuse') attente.delete(payload.messageId)
  }
  return [...attente.values()]
}

export function dernierOrdre(journal: readonly Message[]): ReturnOrder {
  let ordre: ReturnOrder = { status: 'aucun' }
  for (const { payload } of [...journal].sort(chronologique)) {
    if (payload.type === 'rapatriement') ordre = payload.order
  }
  return ordre
}

/**
 * Ordre donné par le QG : il confirme la proposition en cours, ou en crée une
 * directement confirmée vers le camp. Rend null si un rapatriement est déjà lancé.
 */
export function ordreDuQG(actuel: ReturnOrder, maintenant: number, silencieux: boolean): ReturnOrder | null {
  if (actuel.status === 'confirme' || actuel.status === 'en route') return null
  if (actuel.status === 'propose') {
    return transitionRapatriement(actuel, { type: 'confirmer', by: 'qg' }, Math.max(maintenant, actuel.at))
  }
  return {
    status: 'confirme', confirmedBy: 'qg', destination: 'camp',
    reason: silencieux ? 'Absence de réponse.' : 'Vigilance critique persistante.',
    proposedAt: maintenant, at: maintenant,
  }
}

/** Côté explorateur : un ordre confirmé reçu du QG fait partir la mule, sauf si elle est déjà partie. */
export function adopterOrdre(local: ReturnOrder, recu: ReturnOrder, maintenant: number): ReturnOrder | null {
  if (recu.status !== 'confirme' || local.status === 'confirme' || local.status === 'en route') return null
  if (local.status !== 'aucun' && (recu.proposedAt < local.proposedAt ||
    (recu.proposedAt === local.proposedAt && local.status !== 'propose'))) return null
  return transitionRapatriement(recu, { type: 'partir' }, Math.max(maintenant, recu.at))
}

/** Durée que le matériel doit couvrir : la sortie plus 25 % de marge, au moins 1 h (règle du domaine). */
export function dureeACouvrir(heures: number): number {
  return heures + Math.max(1, heures * 0.25)
}

/**
 * Tâches cochées d’un protocole à l’instant donné, sans réécrire la règle des
 * périodes : une tâche est cochée si la décocher ferait baisser l’avancement.
 */
export function tachesCochees(protocole: Protocole, etat: EtatChecklists, maintenant: number): Set<string> {
  const faites = avancement(protocole, etat, maintenant).faites
  return new Set(protocole.taches
    .filter(t => avancement(protocole, decocherTache(etat, protocole, t.id, maintenant), maintenant).faites < faites)
    .map(t => t.id))
}
