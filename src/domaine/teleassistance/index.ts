/**
 * API de télé-assistance pour les vues Explorateur et QG. Les instants et délais
 * sont en millisecondes. Fournir l'horloge de la sortie et conserver son historique.
 *
 * Changement pour la vue QG : le troisième argument d'etatVuParQG est obligatoire.
 * Mémoriser le début de veille avec la sortie et le réutiliser après réouverture.
 * Les bilans des sorties précédentes sont exclus de la projection.
 *
 * - ouvrirSollicitation(horloge, délai ?) ouvre un test (15 s par défaut).
 *   repondreSollicitation(test, horloge) rend sa nouvelle valeur. À l'échéance,
 *   statistiquesReactions(tests, horloge) compte tout test resté sans réponse
 *   et rend médiane, référence, écart, dispersion et proportion manquée.
 *   Le score utilise les cinq dernières clôtures de 15 min au plus. La référence
 *   conserve les trois premières réponses. observedAt date la dernière clôture
 *   connue. penultimateMissAt date l’avant-dernier manqué consécutif récent,
 *   ou vaut null. Fournir ce nouveau champ si un bilan est construit à la main.
 * - evaluerActivite(mouvement, horloge) rend un indice sur 100 et la durée
 *   immobile, ou null en l'absence de couverture récente. Fournir les magnitudes
 *   en m/s² et/ou les nombres de pas par intervalle, sur les cinq dernières minutes.
 * - evaluerVigilance({ prompts, motion?, history? }, horloge) rend le score,
 *   le niveau, la tendance, leurs facteurs, les statistiques et l'activité.
 * - prochaineSollicitation({ level, temperatureC?, lastPromptAt? }, horloge)
 *   rend l'instant du prochain test. Mémoriser cet instant au premier appel.
 * - creerEtatQG(vigilance, position, alertes) prépare le bilan périodique avec
 *   son délai de réaction et sa cadence de marche (null si indisponibles).
 *   reactionObservedAt et activityObservedAt datent les observations sources.
 *   null indique une date inconnue. Les anciens messages peuvent omettre ces champs.
 * - creerLiaisonQG({ canal, stockage, horloge, role?, createId? }) relie les deux vues.
 *   Par défaut, Web Crypto tire 128 bits par message. Pour injecter la source,
 *   fournir une fonction qui rend une chaîne non vide, unique même après
 *   réouverture. Traiter l’identifiant rendu comme opaque, y compris les anciens.
 *   Utiliser un canal de même nom par vue et le rôle « qg » côté QG. emettre
 *   date et diffuse un Payload, puis rend le Message. Envoyer un « etat »
 *   à chaque bilan périodique, un « accuse » avec l'identifiant reçu côté QG.
 *   abonner(rappel) signale émissions et réceptions et rend le désabonnement.
 *   journal() rend les 64 derniers messages, exporterJournal() leur tableau JSON.
 *   Transmettre le tableau complet à etatVuParQG. Sa première entrée garde la
 *   trace des alertes sorties du journal et des accusés qui les ont closes.
 *   Si le stockage échoue, le canal et le journal en mémoire restent utilisables.
 *   erreurJournal() rend la dernière erreur de stockage rencontrée, ou null.
 *   L’écriture suivante reprend le journal encore en mémoire.
 *   fermer() détache la liaison du canal fourni par l'interface.
 * - etatVuParQG(journal, horloge, débutDeVeille) rend le dernier état, sa
 *   vigilance, l'âge du dernier contact explorateur et les alertes du QG.
 *   Un message « alerte » du journal reste affiché jusqu’à son « accuse » du QG.
 * - evaluerRapatriement({ order, now, evaluations, campKm, helipadKm,
 *   lastExplorerResponseAt? }) propose une destination ou confirme à l'échéance.
 *   Démarrer avec { status: 'aucun' } et conserver chaque ordre rendu. Une réponse
 *   clôt la proposition en cours (« annule »). Après toute annulation, seules les
 *   observations postérieures peuvent déclencher une nouvelle proposition.
 *   Garder les bilans complets pour que la mule puisse vérifier le score à la
 *   reprise avec les observations encore fraîches et la référence personnelle.
 * - transitionRapatriement(ordre, action, instant) rend le nouvel ordre pour
 *   confirmer, annuler, partir ou arriver. Une transition interdite lève RangeError.
 */
export { ouvrirSollicitation, repondreSollicitation, statistiquesReactions } from './reactions'
export type { Prompt, ReactionStats } from './reactions'
export { evaluerActivite } from './activite'
export type { AccelerationSample, StepInterval, MotionInput, Activity } from './activite'
export { evaluerVigilance, prochaineSollicitation } from './vigilance'
export type { Level, Trend, ScorePoint, VigilanceInput, Vigilance, ScheduleState } from './vigilance'
export * from './rapatriement'
export { creerEtatQG } from './messages'
export type { Message, Payload, Position, StatePayload } from './messages'
export * from './liaison'
