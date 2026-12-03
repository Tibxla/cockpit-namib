/**
 * API pour l’interface. Les instants sont fournis en millisecondes depuis l’époque Unix.
 * - PROTOCOLES contient les titres, catégories, périodicités et tâches à afficher.
 * - creerEtat(maintenant?) ouvre le suivi. Sans date, la première coche ou décoche le démarre.
 * - cocherTache / decocherTache(état, protocole, idTâche, maintenant) rendent un nouvel
 *   état pour la période du camp correspondant à l’heure fournie, même après un
 *   recul de l’horloge. Dans EtatChecklists, coches est remplacé par operations.
 *   Chaque OperationTache porte protocoleId, tacheId, instant et cochee.
 *   Le tableau conserve l’ordre de saisie, y compris à heure civile identique.
 * - avancement(protocole, état, maintenant?) rend les nombres fait/total, le pourcentage
 *   arrondi, les tâches critiques restantes et le booléen realise. Toutes les tâches
 *   comptent. La dernière opération saisie dans la période et datée au plus tard
 *   à l’instant consulté décide de chaque coche. L’instant par défaut est actualiseLe,
 *   l’heure civile de la dernière saisie. debutSuivi est la première heure couverte.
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
 *   une marge de 25 %, au minimum 1 h pour un retour retardé. Le plan suppose les
 *   appareils chargés et indique un nombre de batteries de référence (4 h à 10 W).
 *   Le verdict utilise les charges et autonomies déclarées. Les balises scellées
 *   se relaient (48 h par balise de référence). Pour un lot, déclarer la charge et
 *   l’autonomie minimales par unité. Les batteries externes peuvent fonctionner en
 *   parallèle, chacune à 10 W, dont 80 % atteignent les appareils. Le débit est
 *   partageable entre les appareils déjà opérationnels et munis de leur câble.
 * - chargerEtat(stockage) restitue le suivi ou un état vide si la sauvegarde manque
 *   ou est illisible. Il relit aussi les coches de la sauvegarde v1. Les nouvelles
 *   écritures utilisent namib.checklists.v2.
 * - appliquerOperation(stockage, action, protocole, idTâche, maintenant) relit
 *   l’état, applique « cocher » ou « décocher », sauvegarde et rend l’état à afficher.
 *   Utiliser cette fonction à chaque appui dans l’interface. Le port Stockage
 *   offre une lecture et une écriture synchrones distinctes. Si plusieurs onglets
 *   écrivent simultanément, leur adaptateur doit sérialiser l’appel entier.
 * - sauverEtat(stockage, état) remplace toute la sauvegarde, par exemple pour une
 *   restauration explicite. Lui passer un ancien état d’écran écraserait les saisies.
 * - SORTIE_DEMO et INVENTAIRE_DEMO illustrent une radio à 40 % sans son câble.
 */
export { PROTOCOLES, type Protocole, type Tache } from './protocoles'
export { avancement, cocherTache, creerEtat, decocherTache, protocolesDus, resumerProtocoles, type Avancement, type EtatChecklists, type OperationTache } from './suivi'
export { paquetageRequis, verifierPaquetage, type ArticleId, type ArticleRequis, type Inventaire, type Manque, type Sortie, type StockArticle, type VerificationPaquetage } from './paquetage'
export { appliquerOperation, chargerEtat, sauverEtat } from './persistance'
export { INVENTAIRE_DEMO, SORTIE_DEMO } from './demo'
