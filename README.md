# Cockpit Namib

L'assistant numérique d'un explorateur seul dans le désert du Namib : check-lists de mission et de sortie, cockpit météo et capteurs, télé-assistance qui surveille sa vigilance et prévient le QG. Il marche hors ligne et sur téléphone.

Réponse au sujet national de la Nuit de l'Info 2026 (énoncé dans `docs/sujet/`). Ce code sert aussi de cible au défi GreenSkill : voir [Tibxla/greenskill](https://github.com/Tibxla/greenskill).

> Travail en cours pendant la nuit du 3 au 4 décembre 2026.

**Démo en ligne :** https://tibxla.github.io/cockpit-namib/

## Lancer en local

Avec Node.js 22.12 ou ultérieur de la branche 22, lancer `npm ci` puis `npm run dev`. Ouvrir le chemin `/cockpit-namib/` sur le serveur indiqué par Vite.

Pour essayer le mode hors ligne, lancer `npm run build` puis `npm run preview`. Ouvrir une première fois l’application en ligne pour installer ses ressources. Les tests unitaires se lancent avec `npm test`. Avant le premier parcours mobile, installer Chromium avec `npx playwright install chromium` (sur un Linux vierge, `npx playwright install --with-deps chromium`). Lancer ensuite `npm run e2e`.

## Correspondance avec le sujet

Le lot d’ossature fournit la navigation, les thèmes jour et nuit et le démarrage hors ligne. Les écrans accueillent progressivement les fonctions suivantes.

| Volet | Écrans | Fonctions prévues |
|---|---|---|
| Check-list, planification et suivi | Check-lists, Sortie | Suivre les protocoles et préparer le paquetage |
| Cockpit numérique | Cockpit | Consulter les relevés, la météo, les alertes et l’état de la mule |
| Télé-assistance vie | Vigilance, QG | Évaluer la vigilance et transmettre l’état de l’explorateur au QG |

## Documentation

- `docs/sujet/sujet.md` : l'énoncé.
- `GLOSSARY.md` : le vocabulaire du projet.
- `docs/adr/` : les décisions et leurs raisons.
- `JOURNAL.md` : le journal de la nuit.

## Licence

MIT
