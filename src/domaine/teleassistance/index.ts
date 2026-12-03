/**
 * API de télé-assistance pour les vues Explorateur et QG. Les instants et délais
 * sont en millisecondes. Fournir l'horloge de la sortie et conserver son historique.
 *
 * - ouvrirSollicitation(horloge, délai ?) ouvre un test (15 s par défaut).
 *   repondreSollicitation(test, horloge) rend sa nouvelle valeur. À l'échéance,
 *   statistiquesReactions(tests, horloge) compte tout test resté sans réponse
 *   et rend médiane, référence, écart, dispersion et proportion manquée.
 * - evaluerActivite(mouvement, horloge) rend un indice sur 100 et la durée
 *   immobile, ou null en l'absence de couverture récente. Fournir les magnitudes
 *   en m/s² ou les nombres de pas par intervalle, sur les cinq dernières minutes.
 * - evaluerVigilance({ prompts, motion?, history? }, horloge) rend le score,
 *   le niveau, la tendance, leurs facteurs, les statistiques et l'activité.
 * - prochaineSollicitation({ level, temperatureC?, lastPromptAt? }, horloge)
 *   rend l'instant du prochain test. Mémoriser cet instant au premier appel.
 * - creerEtatQG(vigilance, position, alertes) prépare le bilan périodique avec
 *   son délai de réaction et sa cadence de marche (null si indisponibles).
 * - creerLiaisonQG({ canal, stockage, horloge, role? }) relie les deux vues.
 *   Utiliser un canal de même nom par vue et le rôle « qg » côté QG. emettre
 *   date, persiste et diffuse un Payload, puis rend le Message. Envoyer un « etat »
 *   à chaque bilan périodique, un « accuse » avec l'identifiant reçu côté QG.
 *   abonner(rappel) signale émissions et réceptions et rend le désabonnement.
 *   journal() rend les 64 derniers messages, exporterJournal() leur tableau JSON.
 *   fermer() détache la liaison du canal fourni par l'interface.
 * - etatVuParQG(journal, horloge, débutDeVeille?) rend le dernier état, sa
 *   vigilance, l'âge du dernier contact explorateur et les alertes du QG.
 * - evaluerRapatriement({ order, now, evaluations, campKm, helipadKm,
 *   lastExplorerResponseAt? }) propose une destination ou confirme à l'échéance.
 *   Démarrer avec { status: 'aucun' } et conserver chaque ordre rendu.
 * - transitionRapatriement(ordre, action, instant) rend le nouvel ordre pour
 *   confirmer, annuler, partir ou arriver. Une transition interdite lève RangeError.
 */
export { ouvrirSollicitation, repondreSollicitation, statistiquesReactions } from './reactions'
export type { Prompt, ReactionStats } from './reactions'
export * from './activity'
export * from './vigilance'
export * from './return'
export { creerEtatQG } from './messages'
export type { Message, Payload, Position, StatePayload } from './messages'
export * from './link'
