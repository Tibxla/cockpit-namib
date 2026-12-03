# Journal de la nuit

Une ligne par événement, horodatée en heure de Paris : lot lancé, fusionné ou abandonné, décision, incident. C'est la mémoire partagée des agents, à lire avant de reprendre le travail.

| Heure | Qui | Quoi | Résultat |
|---|---|---|---|
| 3/12 17:45 | Claude | Création du dépôt, transcription du sujet, choix d'une PWA statique hors ligne | Ossature et page d'attente en ligne |
| 3/12 17:50 | Claude | Plan de la nuit et vérificateur du goal | `docs/GOAL.md`, `scripts/verifier-goal.sh` |
| 3/12 17:51 | Claude | Lot 1 ossature lancé (Codex Sol, branche `lot/ossature`) ; relance du déploiement Pages échoué (artefact introuvable, incident GitHub passager) | En cours |
| 3/12 18:03 | Claude | Revue adverse du lot 1 : service worker à corriger (mise à jour interrompue, icône, réseau pendant, id du manifeste) ; corrections confiées à Codex. Lots 2 check-lists, 3 cockpit, 4 télé-assistance lancés en parallèle (Codex Sol) | En cours |
| 3/12 18:12 | Claude | Lot 1 ossature fusionné (PR #1) après revue adverse et vérification ciblée ; constat restant consigné en issue #2 | 53 tests, 4 e2e, dist 44 Kio |
| 3/12 18:13 | Claude | Vérificateur après le lot 1 : C1 à C5 et C8 OK ; C6 (captures, bandeau), C7 (tag, PR GreenSkill), C9 (journal) KO, attendus | Lots 2 et 4 relus ; lot 2 renvoyé à Codex pour six constats (autonomie des batteries, écritures concurrentes, balises, horloge) |
| 3/12 18:24 | Claude | Lot 2 check-lists fusionné (PR #4) : six constats de revue corrigés par Codex, arrondi d'énergie corrigé à la main ; recul d'horloge reporté en issue #3 | 61 tests du lot |
| 3/12 18:24 | Claude | Lot 3 cockpit fusionné (PR #5) : sept constats corrigés par Codex, deux régressions de la vérification ciblée corrigées à la main (orage masqué par un UV manquant, cache du camp effacé) | 83 tests du lot, 197 sur main |
| 3/12 18:27 | Claude | Correctif Pages fusionné (PR #6) : construction et déploiement en deux jobs, après deux échecs « No artifacts named github-pages » | Déploiement vert |
| 3/12 18:27 | Claude | Lot 4 télé-assistance fusionné (PR #8) : huit constats corrigés ; six cas limites de la vérification ciblée en issue #7 | 56 tests du lot, 253 sur main |
| 3/12 18:27 | Claude | Lot 5 interface lancé en deux variantes (Codex Sol et Opus, même brief) ; lot 4 bis (issue #7) lancé chez Codex | En cours |
| 3/12 18:44 | Claude | Lot 4 bis fusionné (PR #9, ferme #7) : six cas limites corrigés, puis un dernier constat de revue (rapatriement bloqué par 1 ms de retard) | 70 tests du lot, 267 sur main |
| 3/12 19:12 | Claude | Lot 5 : variante Opus retenue contre la variante Codex (gravités toujours en rouge ou ambre doublées d'un mot, libellés explicites, 315 tests) ; revue adverse : cinq constats hauts de reprise après rechargement, confiés à Codex ; un constat moyen en issue | En cours |
| 3/12 19:27 | Claude | Lot 5 interface fusionné (PR #12) : variante Opus, corrections de revue par Codex, température au dixième à la main ; cas croisés en #11 | 332 tests, 22 parcours e2e, dist 148 Kio |
| 3/12 19:28 | Claude | Tag `v1-sans-greenskill` posé et poussé sur main (7d1677b), avant l'échéance de 0 h 30 ; la session GreenSkill est prévenue | Démo vérifiée en ligne sur profil téléphone |
| 3/12 19:32 | Claude | PR GreenSkill #13 fusionnée (`greenskill/precache-incremental`) : précache incrémental du service worker, 7 → 3 requêtes par mise à jour (17,5 Ko évités), relue et vérifiée localement | 343 tests, 23 parcours e2e |
| 3/12 19:49 | Claude | Lot 6 fusionné (PR #14) : README du jury, neuf captures mobiles par `npm run captures`, section GreenSkill ; quatre constats de revue corrigés à la main | C6 satisfait |
| 3/12 19:51 | Claude | Finition fusionnée (PR #15) : `CREDITS.md` et attribution CC BY 4.0 d'Open-Meteo sur l'écran Cockpit ; changement textuel relu sans revue Codex | Vérificateur relancé |
| 3/12 19:55 | GreenSkill | PR GreenSkill #18 fusionnée (`greenskill/precache-meme-version`) : un échec d'installation ne supprime plus le cache actif (corrige #16), après revue adverse Codex | 349 tests, tsc, build, 23 parcours e2e verts ; gain inchangé |
| 3/12 20:20 | GreenSkill | PR GreenSkill #19 fusionnée (`greenskill/minuteur-qg`) : GreenSkill : la veille du QG n'est plus redécodée toutes les 5 s (−64 % de CPU), après revue adverse Codex | tests, tsc, build et e2e verts |
