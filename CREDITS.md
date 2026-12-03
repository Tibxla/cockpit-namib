# Crédits

Toutes les ressources de Cockpit Namib sont libres. Le code est publié sous licence MIT (voir `LICENSE`).

## Données

- **Météo** : [Open-Meteo.com](https://open-meteo.com/), API gratuite sans clé. Les données sont publiées sous licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fr) ; l'attribution figure sur l'écran Cockpit, sous le bulletin.

## Ressources graphiques et sonores

- **Polices** : aucune police téléchargée ; l'interface utilise les polices système de l'appareil (`system-ui`).
- **Icônes et pictogrammes** : dessinés à la main en SVG pour ce projet (`public/icones/namib.svg`, `src/ui/icones.ts`), publiés sous la licence MIT du dépôt.
- **Sons** : aucun fichier son ; le signal d'alerte est un bip généré par l'API Web Audio du navigateur.
- **Captures** (`docs/captures/`) : produites à partir de l'application par `npm run captures`, sous la licence MIT du dépôt.

## Outils

Vite, TypeScript, Vitest et Playwright (licences MIT et Apache 2.0), utilisés pour le développement seulement : aucun n'est embarqué dans l'application publiée.

## Sujet

Sujet national de la Nuit de l'Info 2026, « l'assistance numérique d'un explorateur en conditions extrêmes » (`docs/sujet/`), d'après la mission « Seul dans le Namib » de Stéphane Lévin.
