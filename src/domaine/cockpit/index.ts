/**
 * API du cockpit pour l’interface. Tous les instants et âges sont en millisecondes.
 *
 * - creerReleve(grandeur, valeur, horodatage, source) associe l’unité à la grandeur.
 * - construireUrlMeteo(position ?) rend l’URL Open-Meteo du point choisi (POSITION_CAMP par défaut).
 * - analyserReponseMeteo(json, debutRequete ?) rend la météo actuelle, les heures à venir et sept jours au plus.
 *   Un champ absent vaut null. Les dates journalières sont locales au lieu de prévision.
 *   Donner le début de la requête pour dater un bulletin composé uniquement de prévisions.
 * - meteoPerimee(meteo, maintenant) vérifie la limite de trois heures à l’instant demandé.
 *   Sans instantReference ni observation datée, la fraîcheur est inconnue et la fonction rend true.
 * - relevesMeteo(meteo) rend les relevés disponibles du bulletin actuel, de source « reel ».
 * - chargerMeteo({ fetch, stockage, horloge, position ?, delaiMs ? }) rend une promesse de bulletin avec
 *   source, ageMs et perime. meteo.instantReference conserve le plus ancien instant entre
 *   l’observation disponible et la requête, même après relecture du cache.
 *   Le délai (5 s par défaut) couvre les en-têtes et le corps JSON. fetch reçoit un AbortSignal
 *   dans son deuxième argument. Un bulletin voisin (1 km au plus) sert de repli hors ligne.
 *   Si le réseau perd des champs ou renvoie une observation antérieure, le bulletin encore
 *   valide est conservé avec sa date et sa source « cache ». Sans bulletin, la promesse est rejetée.
 * - creerSimulateur({ graine, horloge }).pas({ temperatureAir ?, scenario ?, etatMule ? })
 *   avance la simulation d’un pas et rend l’environnement, la position, les robots et la physiologie.
 *   Sans argument, le pas utilise la chaleur simulée. Un scénario force uniquement le pas demandé.
 *   Afficher « Capteurs simulés » pour cet instantané, y compris les événements de la sentinelle.
 * - retourAuCamp(position, camp ?) rend la distance en mètres et le cap initial en degrés depuis
 *   le nord, dans le sens horaire. Au camp, le cap vaut null.
 * - evaluerAlertes({ horodatage, meteo ?, capteurs ?, physio ? }) rend les alertes par gravité
 *   décroissante. Les titres distinguent les dangers prévus pendant l’heure en cours.
 *   Le nouveau type « meteoIndisponible » indique l’heure de la dernière observation périmée
 *   dans horodatage et consigne. Il est silencieux. Utiliser l’id pour reconnaître une alerte.
 * - valeursPhysio(horodatage, physio ?, physiologieCapteurs ?) rend la valeur la plus récente
 *   de chaque grandeur indispensable (corps, cœur, hydratation), ou null. Validité de 15 min
 *   incluse pour la simulation. À horodatage égal, physio est prioritaire.
 * - conseilDepart(meteo, physio, horloge, capteurs ?) rend la décision, les raisons en français
 *   et l’heure favorable la plus fraîche dans les 24 h. Un relevé physiologique manquant ou
 *   périmé impose un report. Un bulletin périmé donne prochainCreneau: null. Revérifier les
 *   capteurs à l’heure proposée.
 */
export * from './releves'
export * from './navigation'
export * from './meteo'
export * from './simulateur'
export * from './alertes'
export * from './depart'
