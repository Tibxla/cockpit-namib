/**
 * Service de télé-assistance côté explorateur : sollicitations « Je suis là »
 * planifiées par le domaine, accéléromètre, évaluation de la vigilance, bilans
 * transmis au QG et ordre de rapatriement. L’historique est conservé dans
 * localStorage pour survivre à un rechargement.
 */
import { POSITION_CAMP, retourAuCamp, type Capteurs, type EtatMule, type Position } from '../domaine/cockpit'
import {
  creerEtatQG, creerLiaisonQG, evaluerRapatriement, evaluerVigilance, ouvrirSollicitation, prochaineSollicitation,
  repondreSollicitation, transitionRapatriement,
  type AccelerationSample, type Message, type Payload, type ReturnOrder, type ScorePoint, type StatePayload, type Vigilance,
} from '../domaine/teleassistance'
import { annoncer, type Son } from './alertes'
import type { EtatApp } from './etat'
import { adopterOrdre, genererBaisse, type PromptSimule } from './logique'
import { ecouterMouvement, ecrireJson, horloge, lireJson, ouvrirCanal, stockage, telecharger, vibrer } from './navigateur'
import type { Store } from './store'

export const CLE_VEILLE = 'namib.veille.v1'
export const NOM_CANAL = 'cockpit-namib-qg'
/** Hélisurface de démonstration, à environ 3 km au nord-est du camp. */
export const HELISURFACE: Position = { latitude: -24.71, longitude: 15.31 }

interface Sauvegarde {
  debut: number
  prompts: PromptSimule[]
  active: PromptSimule | null
  prochaine: number | null
  historique: ScorePoint[]
  evaluations: Vigilance[]
  ordre: ReturnOrder
  dernierContact: number | null
}

let dernierTexteVeille: string | null = null
let dernierDebutVeille: number | null = null

/** Début de veille partagé avec la vue QG : les messages antérieurs ne comptent pas. */
export function lireDebutVeille(): number | null {
  let brut: string | null = null
  try {
    brut = stockage.lire(CLE_VEILLE)
    if (brut === dernierTexteVeille) return dernierDebutVeille
    const debut = brut === null ? null : JSON.parse(brut)?.debut
    dernierDebutVeille = typeof debut === 'number' && Number.isFinite(debut) ? debut : null
  } catch {
    dernierDebutVeille = null
  }
  dernierTexteVeille = brut
  return dernierDebutVeille
}

function charger(maintenant: number): Sauvegarde {
  const lu = lireJson<Partial<Sauvegarde>>(CLE_VEILLE)
  const debut = typeof lu?.debut === 'number' && lu.debut <= maintenant ? lu.debut : maintenant
  return {
    debut,
    prompts: Array.isArray(lu?.prompts) ? lu.prompts : [],
    active: lu?.active ?? null,
    prochaine: typeof lu?.prochaine === 'number' ? lu.prochaine : null,
    historique: Array.isArray(lu?.historique) ? lu.historique : [],
    evaluations: Array.isArray(lu?.evaluations) ? lu.evaluations : [],
    ordre: lu?.ordre && typeof lu.ordre === 'object' && 'status' in lu.ordre ? lu.ordre : { status: 'aucun' },
    dernierContact: typeof lu?.dernierContact === 'number' ? lu.dernierContact : null,
  }
}

/** Garde les trois premières réponses (référence personnelle) et les quarante dernières sollicitations. */
function elaguer(prompts: PromptSimule[]): PromptSimule[] {
  if (prompts.length <= 50) return prompts
  const reference = prompts.filter(p => p.answeredAt !== null).slice(0, 3)
  const recentes = prompts.slice(-40)
  return [...reference.filter(p => !recentes.includes(p)), ...recentes]
}

export interface LiensVeille {
  pasImmediat(): void
  alertesActives(): string[]
}

export function creerVeille(store: Store<EtatApp>, son: Son, liens: LiensVeille) {
  let s: Sauvegarde
  let liaison: ReturnType<typeof creerLiaisonQG> | null = null
  let echantillons: AccelerationSample[] = []
  let dernierEmis: { at: number, payload: StatePayload } | null = null
  let minuterie: ReturnType<typeof setInterval> | undefined
  let derniereEvaluation = 0
  let mouvement: ReturnType<typeof ecouterMouvement> | null = null
  let pasEnRoute = 0

  const sauver = () => ecrireJson(CLE_VEILLE, s)
  const capteurs = (): Capteurs | null => store.lire().capteurs

  function emettre(payload: Payload): Message | null {
    try { return liaison?.emettre(payload) ?? null } catch { return null }
  }

  function position(): Position {
    return capteurs()?.explorateur.position ?? POSITION_CAMP
  }

  function temperature(): number | undefined {
    const air = store.lire().bulletin?.meteo.actuelle?.temperatureAir
    return air ?? capteurs()?.environnement.temperatureAir.valeur
  }

  function planifier(): void {
    if (s.active) return
    const vigilance = store.lire().vigilance
    const dernier = s.prompts.reduce((max, p) => Math.max(max, p.appearedAt), -Infinity)
    // Le premier contrôle est compté depuis le début de veille mémorisé : sans cet
    // ancrage, chaque nouvelle évaluation le repousserait.
    s.prochaine = prochaineSollicitation({
      level: vigilance?.level ?? 'en baisse', temperatureC: temperature(),
      lastPromptAt: Number.isFinite(dernier) ? dernier : s.debut,
    }, horloge)
    store.maj({ prochaineSollicitation: s.prochaine })
    sauver()
  }

  function emettreBilan(vigilance: Vigilance, force = false): void {
    const payload = creerEtatQG(vigilance, position(), liens.alertesActives())
    const avant = dernierEmis?.payload.vigilance
    const change = !avant || avant.level !== payload.vigilance.level || avant.trend !== payload.vigilance.trend
      || Math.abs(avant.score - payload.vigilance.score) >= 5
    if (!force && !change && dernierEmis && vigilance.at - dernierEmis.at < 5 * 60_000) return
    const message = emettre(payload)
    if (message) {
      dernierEmis = { at: message.at, payload }
      store.maj({ dernierBilan: message.at })
    }
  }

  function changerOrdre(ordre: ReturnOrder): void {
    s.ordre = ordre
    sauver()
    store.maj({ ordre })
    emettre({ type: 'rapatriement', order: ordre })
    if (ordre.status === 'propose') {
      emettre({ type: 'alerte', text: 'Rapatriement proposé : ' + ordre.reason.toLowerCase() })
      vibrer([300, 120, 300, 120, 300])
      son.bip('danger')
      annoncer('Rapatriement proposé. Touchez « Je vais bien » pour l’annuler.', true)
    } else if (ordre.status === 'confirme') {
      changerOrdre(transitionRapatriement(ordre, { type: 'partir' }, Math.max(horloge.maintenant(), ordre.at)))
      return
    } else if (ordre.status === 'en route') {
      annoncer('La mule part vous chercher. Restez sur place.', true)
      // À la reprise, la mission prépare déjà son premier relevé avec le cache météo.
      if (minuterie !== undefined) liens.pasImmediat()
    } else if (ordre.status === 'annule') {
      annoncer('Rapatriement annulé.')
    }
  }

  function evaluerOrdre(): void {
    const ici = position()
    const arrivee = s.ordre.status === 'arrive' ? s.ordre.at : null
    const suivant = evaluerRapatriement({
      order: arrivee === null ? s.ordre : { status: 'aucun' }, now: horloge.maintenant(), evaluations: s.evaluations,
      campKm: retourAuCamp(ici).distanceMetres / 1000, helipadKm: retourAuCamp(ici, HELISURFACE).distanceMetres / 1000,
      lastExplorerResponseAt: Math.max(s.dernierContact ?? -Infinity, arrivee ?? -Infinity),
    })
    if (suivant.status !== 'aucun' && suivant !== s.ordre) changerOrdre(suivant)
  }

  function evaluer(forcerBilan = false): void {
    const maintenant = horloge.maintenant()
    echantillons = echantillons.filter(e => maintenant - e.at <= 5 * 60_000)
    const vigilance = evaluerVigilance({ prompts: s.prompts, motion: { acceleration: echantillons }, history: s.historique }, horloge)
    derniereEvaluation = maintenant
    s.historique = [...s.historique, { at: vigilance.at, score: vigilance.score }].slice(-60)
    s.evaluations = [...s.evaluations, vigilance].slice(-20)
    sauver()
    store.maj({ vigilance })
    evaluerOrdre()
    emettreBilan(vigilance, forcerBilan)
    planifier()
  }

  function ouvrir(): void {
    s.active = ouvrirSollicitation(horloge)
    s.prochaine = null
    sauver()
    store.maj({ sollicitation: s.active, prochaineSollicitation: null })
    vibrer([150])
    son.bip('sollicitation')
    annoncer('Contrôle de vigilance : touchez « Je suis là ».', true)
  }

  function clore(prompt: PromptSimule): void {
    s.prompts = elaguer([...s.prompts, prompt])
    s.active = null
    store.maj({ sollicitation: null })
    evaluer()
  }

  function battement(): void {
    const maintenant = horloge.maintenant()
    if (s.active && maintenant >= s.active.deadlineAt) {
      annoncer('Contrôle de vigilance manqué.', true)
      clore(s.active)
    } else if (!s.active && s.prochaine !== null && maintenant >= s.prochaine) {
      ouvrir()
    }
    if (s.ordre.status === 'propose') evaluerOrdre()
    if (maintenant - derniereEvaluation >= 60_000) evaluer()
  }

  function surMessage(message: Message): void {
    if (message.from !== 'qg') return
    if (message.payload.type === 'accuse') store.maj({ dernierAccuse: message.at })
    if (message.payload.type === 'rapatriement') {
      const ordre = adopterOrdre(s.ordre, message.payload.order, horloge.maintenant())
      if (ordre) {
        annoncer('Le QG a ordonné le rapatriement.', true)
        changerOrdre(ordre)
      }
    }
  }

  return {
    demarrer(): void {
      s = charger(horloge.maintenant())
      store.maj({ ordre: s.ordre, sollicitation: s.active, dernierContact: s.dernierContact })
      liaison = creerLiaisonQG({ canal: ouvrirCanal(NOM_CANAL), stockage, horloge })
      liaison.abonner(surMessage)
      // Le dernier message d’ordre peut avoir été écrit pendant la fermeture du cockpit.
      const dernier = liaison.journal().filter(m => m.payload.type === 'rapatriement').at(-1)
      if (dernier?.from === 'qg') surMessage(dernier)
      if (s.ordre.status === 'confirme') {
        changerOrdre(transitionRapatriement(s.ordre, { type: 'partir' }, Math.max(horloge.maintenant(), s.ordre.at)))
      }
      mouvement = ecouterMouvement(
        (at, magnitude) => { echantillons.push({ at, magnitude }) },
        statut => store.maj({ mouvement: statut }),
      )
      sauver()
      evaluer(true)
      minuterie = setInterval(battement, 1000)
    },
    arreter(): void {
      clearInterval(minuterie)
      mouvement?.arreter()
      liaison?.fermer()
    },
    repondre(): void {
      if (!s.active) return
      const reponse = repondreSollicitation(s.active, horloge)
      annoncer(reponse.answeredAt === null ? 'Réponse trop tardive.' : 'Réponse enregistrée.')
      clore(reponse)
    },
    testerMaintenant(): void {
      if (!s.active) ouvrir()
    },
    simulerBaisse(): void {
      const repondues = s.prompts.filter(p => p.answeredAt !== null)
      const contact = Math.max(
        s.dernierContact ?? -Infinity, s.ordre.status === 'annule' || s.ordre.status === 'arrive' ? s.ordre.at : -Infinity,
        ...repondues.map(p => p.answeredAt!),
      )
      const injectees = genererBaisse(horloge.maintenant(), Number.isFinite(contact) ? contact : null, repondues.length < 3)
      s.prompts = elaguer([...s.prompts, ...injectees])
      annoncer('Baisse de vigilance simulée : réactions lentes et contrôles manqués.')
      evaluer(true)
    },
    jeVaisBien(): void {
      const maintenant = horloge.maintenant()
      s.dernierContact = maintenant
      store.maj({ dernierContact: maintenant })
      if (s.active) {
        const reponse = repondreSollicitation(s.active, horloge)
        s.prompts = elaguer([...s.prompts, reponse])
        s.active = null
        store.maj({ sollicitation: null })
      }
      if (s.ordre.status === 'confirme') changerOrdre(transitionRapatriement(s.ordre, { type: 'annuler' }, Math.max(maintenant, s.ordre.at)))
      sauver()
      evaluer(true)
    },
    autoriserMouvement(): Promise<void> {
      return mouvement?.autoriser() ?? Promise.resolve()
    },
    /** Appelé à chaque relevé simulé : la mule arrive quand l’explorateur est ramené au camp. */
    surPas(releve: Capteurs): void {
      if (s.ordre.status !== 'en route') { pasEnRoute = 0; return }
      // La mule rejoint d’abord l’explorateur (trois relevés), puis le ramène au camp.
      if (++pasEnRoute > 3 && releve.explorateur.retour.distanceMetres < 40) {
        changerOrdre(transitionRapatriement(s.ordre, { type: 'arriver' }, Math.max(horloge.maintenant(), s.ordre.at)))
        annoncer('Arrivé au camp avec la mule.', true)
      }
    },
    etatMule(): EtatMule | undefined {
      return s.ordre.status === 'en route' ? 'enRapatriement' : undefined
    },
    alerterQG(texte: string): void {
      emettre({ type: 'alerte', text: texte })
    },
    exporterJournal(): void {
      const contenu = liaison?.exporterJournal() ?? '[]'
      const date = new Date().toISOString().slice(0, 16).replace(':', 'h')
      telecharger(`journal-cockpit-namib-${date}.json`, contenu)
    },
    journal(): Message[] {
      return liaison?.journal() ?? []
    },
  }
}

export type Veille = ReturnType<typeof creerVeille>
