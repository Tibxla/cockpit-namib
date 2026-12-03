/**
 * API du cockpit pour l’interface. Tous les instants et âges sont en millisecondes.
 *
 * - creerReleve(grandeur, valeur, horodatage, source) associe l’unité à la grandeur.
 * - construireUrlMeteo(position ?) rend l’URL Open-Meteo du point choisi (POSITION_CAMP par défaut).
 * - analyserReponseMeteo(json) rend la météo actuelle, les heures à venir et sept jours au plus.
 *   Un champ absent vaut null. Les dates journalières sont locales au lieu de prévision.
 * - relevesMeteo(meteo) rend les relevés disponibles du bulletin actuel, de source « reel ».
 * - chargerMeteo({ fetch, stockage, horloge, position ? }) rend une promesse de bulletin avec
 *   source, ageMs et perime. L’âge part du plus ancien instant entre l’observation et la requête.
 *   Au-delà de trois heures il faut actualiser avant de partir. Sans réseau ni cache exploitable
 *   pour cette position, la promesse est rejetée avec un message affichable.
 * - creerSimulateur({ graine, horloge }).pas({ temperatureAir ?, scenario ?, etatMule ? })
 *   avance la simulation d’un pas et rend l’environnement, la position, les robots et la physiologie.
 *   Sans argument, le pas utilise la chaleur simulée. Un scénario force uniquement le pas demandé.
 *   Afficher « Capteurs simulés » pour cet instantané, y compris les événements de la sentinelle.
 * - retourAuCamp(position, camp ?) rend la distance en mètres et le cap initial en degrés depuis
 *   le nord, dans le sens horaire. Au camp, le cap vaut null.
 * - evaluerAlertes({ horodatage, meteo ?, capteurs ?, physio ? }) rend les alertes par gravité
 *   décroissante. physio peut remplacer les relevés de capteurs.physio. Utiliser l’id pour
 *   reconnaître une alerte déjà signalée. L’interface applique son et vibration.
 * - conseilDepart(meteo, physio, horloge, capteurs ?) rend la décision, les raisons en français
 *   et l’heure favorable la plus fraîche dans les 24 h. Revérifier les capteurs à cette heure.
 */
export * from './releves'
export * from './navigation'
export * from './meteo'
export * from './simulateur'
export * from './alertes'
export * from './depart'
