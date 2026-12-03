/**
 * API pour l’interface. Les instants sont fournis en millisecondes depuis l’époque Unix.
 * - PROTOCOLES contient les titres, catégories, périodicités et tâches à afficher.
 * - creerEtat(maintenant?) ouvre le suivi. Sans date, la première coche ou décoche le démarre.
 * - cocherTache / decocherTache(état, protocole, idTâche, maintenant) rendent un nouvel
 *   état pour la période en cours. Fournir des instants successifs ou égaux.
 * - avancement(protocole, état, maintenant?) rend les nombres fait/total, le pourcentage
 *   arrondi, les tâches critiques restantes et le booléen realise. Toutes les tâches
 *   comptent. Sans instant, il s’agit de la période de la dernière modification.
 *   Pour afficher le tableau du jour, passer l’heure de consultation à toutes les vues.
 * - protocolesDus(état, maintenant) liste les protocoles incomplets de la période
 *   du camp (UTC+2, minuit, semaine dès lundi). Un ponctuel reste acquis.
 * - resumerProtocoles(état, maintenant) compte dus, enRetard et realises. Les retards
 *   sont inclus dans les dus si la période précédente s’est terminée incomplète
 *   depuis le début du suivi. Un ponctuel sans échéance reste simplement dû.
 * - paquetageRequis(sortie) liste les articles avec catégorie, porteur, quantité,
 *   unité et gravité. Le barème d’eau, de vivres et de portage figure dans paquetage.ts.
 * - verifierPaquetage(sortie, inventaire) rend pret et les manques avec articleId,
 *   motif, gravité et message, bloquants en premier. La durée à couvrir comprend
 *   une marge de 25 %, au minimum 1 h pour un retour retardé. Le calcul du paquetage
 *   suppose la flotte chargée à 100 % ; la vérification utilise les charges déclarées.
 *   Une recharge exige un câble compatible et assez d’énergie pour TOUS les appareils.
 *   Pour une batterie externe, déclarer l’autonomie à 10 W, par unité.
 * - chargerEtat(stockage) restitue le suivi ou un état vide si la sauvegarde manque
 *   ou est illisible. sauverEtat(stockage, état) écrit le suivi dans le port injecté.
 * - SORTIE_DEMO et INVENTAIRE_DEMO illustrent une radio à 40 % sans son câble.
 */
export { PROTOCOLES, type Protocole, type Tache } from './protocoles'
export { avancement, cocherTache, creerEtat, decocherTache, protocolesDus, resumerProtocoles, type Avancement, type EtatChecklists } from './suivi'
export { paquetageRequis, verifierPaquetage, type ArticleId, type ArticleRequis, type Inventaire, type Manque, type Sortie, type StockArticle, type VerificationPaquetage } from './paquetage'
export { chargerEtat, sauverEtat } from './persistance'
export { INVENTAIRE_DEMO, SORTIE_DEMO } from './demo'
