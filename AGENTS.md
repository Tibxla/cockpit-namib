# Cockpit Namib : règles des agents

Ce dépôt est la réponse au **sujet national** de la Nuit de l'Info 2026 : l'assistant numérique d'un explorateur seul dans le désert du Namib. L'énoncé est dans `docs/sujet/sujet.md` (le PDF `docs/sujet/sujet-national.pdf` fait foi). Le vocabulaire fait foi dans `GLOSSARY.md` et les décisions dans `docs/adr/`.

Ce code sert aussi de **code cible** au défi GreenSkill (dépôt `Tibxla/greenskill`) : les skills GreenSkill l'analysent et le corrigent, et les gains sont mesurés.

Langue : français, avec tous les accents, dans l'interface, les docs, les commits, les issues et les PR. Les identifiants de code restent en anglais.

## Calendrier de la nuit (heure de Paris)

- Début : jeudi 3 décembre 2026, 16 h 36.
- **Tag `v1-sans-greenskill` : au plus tard à 0 h 30.** C'est la version écrite sans le plugin GreenSkill. La session GreenSkill l'analyse à partir de ce tag.
- **Gel des fonctionnalités : 5 h 00.** **Rendu visé : 7 h 00.** La Nuit se termine à 8 h 04.

## Choix techniques

- Une PWA statique, hors ligne d'abord, déployée sur GitHub Pages. Il n'y a pas de serveur : le QG est une seconde vue qui lit l'état transmis. L'explorateur n'a presque pas de réseau, donc l'application doit marcher sans.
- TypeScript avec Vite. La logique métier (relevés, alertes, check-lists, vigilance) vit dans des **modules TypeScript purs, sans DOM**, testés par Vitest et mesurables sous Node. L'interface ne fait qu'afficher.
- Météo réelle par Open-Meteo (gratuit, sans clé), avec repli sur le cache hors ligne. Les capteurs (sentinelle, mule, physiologie) sont simulés par un module dédié et clairement signalés comme tels dans l'interface.
- Conçu pour un explorateur épuisé : gros contrastes, grosses cibles tactiles, une seule action principale par écran, alertes vibrantes et sonores.

## Organisation

- Claude orchestre : il découpe, rédige les briefs, vérifie et intègre. Codex exécute (Sol par défaut, Astra pour les diagnostics difficiles, toujours `--wait`).
- Les lots indépendants tournent en parallèle, chacun dans son worktree et sur sa branche `lot/<sujet>`. Chaque lot passe une revue adverse par Codex avant fusion.
- **Jusqu'au tag `v1-sans-greenskill`, ce dépôt n'utilise pas le plugin GreenSkill** ni ses règles : la v1 doit être écrite comme le ferait une équipe ordinaire, pour que la démonstration reste honnête. On n'y dégrade rien exprès non plus.
- Après ce tag, les corrections GreenSkill arrivent uniquement par des PR sur des branches `greenskill/<sujet>`, avec leur gain mesuré dans la description.

## Git

- **Feu vert de fusion :** pour ce dépôt et pour la nuit du 3 au 4 décembre 2026 seulement (jusqu'à 8 h 04), l'orchestrateur fusionne lui-même dans `main` une PR relue, avec ses tests verts. Hors de cette fenêtre, il faut l'accord explicite de Tibxla.
- Commits atomiques : `git commit -- <fichiers>`. Un message en français qui dit pourquoi.
- Jamais de lien de session Claude ni de ligne `Claude-Session` dans les commits, les PR ou les issues.
- Le dépôt est **public** : aucun chemin personnel absolu, aucune adresse e-mail, aucun secret.

## Fichiers temporaires

Tout ce qui est volumineux ou jetable va dans `data/tmp/`, qui est ignoré par git. On supprime en fin de lot ce qu'on y a créé.

## Documentation obligatoire

- `JOURNAL.md` : une ligne horodatée à chaque lot lancé, fusionné ou abandonné. C'est la mémoire de la nuit.
- `README.md` : toujours à jour, avec le lien de la démo en ligne, des captures et la correspondance entre chaque volet du sujet et sa fonctionnalité.
- Une décision difficile à défaire, surprenante et issue d'un vrai arbitrage donne lieu à un ADR dans `docs/adr/`.

## Agent skills

### Issue tracker

Les tâches vivent dans les issues GitHub de `Tibxla/cockpit-namib` (CLI `gh`). Voir `docs/agents/issue-tracker.md`.

### Triage labels

Les cinq labels canoniques sont repris tels quels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). Voir `docs/agents/triage-labels.md`.

### Domain docs

Un seul contexte : `GLOSSARY.md` et `docs/adr/` à la racine. Voir `docs/agents/domain.md`.
