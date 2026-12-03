# Plan de la nuit : Cockpit Namib

## Commande de lancement

Dans une session Claude Code en mode auto (`claude --permission-mode auto`), ouverte à la racine du dépôt :

```
/goal Tu es l'orchestrateur de Cockpit Namib. Lis AGENTS.md, docs/GOAL.md, docs/sujet/sujet.md, JOURNAL.md et les issues ouvertes, puis exécute les lots de docs/GOAL.md : délégation à Codex (sous-agent codex:codex-rescue, toujours --wait), lots indépendants en parallèle, revue adverse Codex, fusion par PR. Pose le tag v1-sans-greenskill sur main au plus tard à 00:30, même incomplet. Après chaque fusion : une ligne dans JOURNAL.md, un push, attendre le déploiement Pages, puis lance ./scripts/verifier-goal.sh et affiche sa sortie complète. Le but est atteint quand cette sortie, affichée en entier dans ta réponse, se termine par « GOAL ATTEINT ». Il est aussi atteint si `TZ=Europe/Paris date`, affiché dans ta réponse, montre 07:00 passées le 4 décembre, que main est poussé, la démo en ligne et que JOURNAL.md liste les critères encore KO avec leur raison. Ne modifie jamais scripts/verifier-goal.sh.
```

Ce fichier détaille ce que la commande `/goal` résume. L'orchestrateur le relit à chaque reprise, avec `JOURNAL.md` et les issues ouvertes. La condition de fin est la sortie de `./scripts/verifier-goal.sh`, dont les critères C1 à C9 sont décrits dans le script. **Aucun agent ne modifie ce script.**

## Règles officielles de la Nuit

- L'application doit être **en ligne à la fin de la Nuit** pour être évaluée : c'est la démo GitHub Pages.
- Toutes les ressources utilisées (images, icônes, polices, sons) doivent être **libres de droit**, avec leurs crédits dans `CREDITS.md`.
- La production doit être **sous licence libre** : MIT.

## Ce qu'on veut gagner

Un jury fatigué ouvre la démo sur son téléphone. En moins d'une minute, il doit comprendre les trois volets du sujet (`docs/sujet/sujet.md`) et les voir marcher :

- **Check-list, planification, suivi** : les protocoles de mission avec leur avancement, et la préparation d'une sortie. Le paquetage est vérifié selon la durée et la difficulté de la sortie (eau, vivres, communication, sécurité), batteries comprises.
- **Cockpit numérique** :
  - les relevés de l'environnement et la position ;
  - la météo réelle et prévisionnelle (Open-Meteo, avec cache hors ligne) ;
  - les alertes vibrantes et sonores : chaleur, orage, serpent signalé par la sentinelle ;
  - l'état de la mule.
- **Télé-assistance vie** :
  - une vigilance évaluée automatiquement (temps de réaction, activité par les capteurs de mouvement s'ils existent, régularité des réponses) ;
  - une remontée vers la vue QG, avec alerte si la vigilance baisse ;
  - un ordre de rapatriement par la mule en cas de souci vital.

L'interface vise un explorateur épuisé :

- gros contrastes, lisibles en plein soleil, et un thème nuit ;
- grandes cibles tactiles et une action principale par écran ;
- aucune saisie inutile ;
- hors ligne d'abord.

Une page **Espace jury** (`#/jury`) récapitule les volets, les choix d'éco-conception et le lien vers le défi GreenSkill (`Tibxla/greenskill`).

## Lots

Chaque lot a sa branche `lot/<sujet>` et son worktree sous `~/.worktrees/cockpit/`. Il passe une revue adverse par Codex sur son diff, puis il est fusionné par PR. Les lots sans dépendance partent en même temps.

1. **Ossature**, à faire en premier et seul : Vite, TypeScript strict, PWA (manifest et service worker fait main, sans dépendance lourde), Vitest, Playwright pour les tests de bout en bout (`npm run e2e`), et le routage par hash.
   - La structure sépare `src/domaine/`, des modules purs sans DOM, et `src/ui/`.
   - Le workflow `pages.yml` existe déjà : il construit dès qu'un `package.json` est présent.
2. **Domaine check-lists** : protocoles, tâches, sorties et paquetage, avec les règles d'adéquation à la durée et à la difficulté, et la persistance locale. Au moins 15 tests.
3. **Domaine cockpit** : relevés, alertes avec niveaux de gravité, client Open-Meteo avec cache, et simulateur de capteurs pour la sentinelle, la mule et la physiologie, signalé comme simulé dans l'interface. Au moins 15 tests.
4. **Domaine télé-assistance** : score de vigilance, tests de réaction, transmission au QG (`BroadcastChannel` et `localStorage`, plus un export) et ordre de rapatriement. Au moins 10 tests.
5. **Interface** (après les lots 2 à 4) : les écrans Cockpit, Check-lists, Sortie, Vigilance, QG et Espace jury.
   - La passe d'interface suit la règle maison : **le même brief à un sous-agent Claude Opus et à Codex Sol, et on garde le meilleur rendu**, vérifié par des captures dans un vrai navigateur.
   - L'interface est en français, accessible (contrastes AA, navigation au clavier) et légère.
6. **Bout en bout et captures** : des parcours Playwright sur les trois volets, et au moins 3 captures mobiles dans `docs/captures/`, référencées dans le README.
7. **Tag `v1-sans-greenskill`** : à poser **au plus tard à 0 h 30** sur `main`, même si l'application est incomplète, puis le noter dans le journal. Jusqu'à ce tag, le plugin GreenSkill n'est ni installé ni utilisé ici.
8. **Accueil des corrections GreenSkill** : la session GreenSkill ouvre des PR `greenskill/*`.
   - Les relire et vérifier que les tests restent verts, puis les fusionner.
   - Rendre compte des gains dans le README, en renvoyant à `Tibxla/greenskill`.
   - Après 0 h 30, les lots 5 et 6 continuent en parallèle de ces PR, sans toucher les mêmes fichiers en même temps.
9. **Finition** (à partir de 5 h 00, le gel) :
   - le README avec les sections « Correspondance avec le sujet » et « Lancer en local », les captures et le lien de la démo, et sans le bandeau « travail en cours » ;
   - `CREDITS.md` ;
   - une vérification de la démo en ligne sur mobile, par Playwright avec une émulation de téléphone.

## Rythme et budget

- Le quota Codex est illimité, celui de Claude ne l'est pas. Les tours de Claude restent courts, et l'état vit dans les fichiers.
- Après chaque fusion, dans cet ordre :
  1. ajouter une ligne dans `JOURNAL.md` ;
  2. pousser ;
  3. attendre la fin du déploiement Pages ;
  4. lancer `./scripts/verifier-goal.sh` et afficher toute sa sortie.
- Un lot qui échoue deux fois passe à Codex Astra pour diagnostic.
- On ne joint Tibxla que pour une décision que lui seul peut prendre, ou pour un blocage total.
