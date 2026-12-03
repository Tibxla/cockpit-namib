# Cockpit Namib

Cockpit Namib aide un explorateur seul dans le désert à préparer ses sorties, à décider quand partir et à prévenir le quartier général si sa vigilance baisse.

[Ouvrir la démo sur téléphone ou ordinateur](https://tibxla.github.io/cockpit-namib/)

## Correspondance avec le sujet

| Volet | Attendu de la mission | Écran et fonctionnement |
|---|---|---|
| Check-list, planification, suivi | Faire les contrôles médicaux, techniques et de survie au bon rythme | **Check-lists** regroupe sept protocoles quotidiens, hebdomadaires ou ponctuels. Ils couvrent le bilan de santé, les panneaux solaires, l’éolienne, la mule, la sentinelle, la filtration de l’eau et le camp. |
| Check-list, planification, suivi | Vérifier les tâches réalisées et reprendre après une interruption | Dans un protocole, une coche enregistre la tâche sur le téléphone. Le compteur indique l’avancement et le bouton principal propose la prochaine tâche. |
| Check-list, planification, suivi | Adapter le paquetage à la sortie, à pied ou avec la mule | **Sortie** recalcule les besoins en eau, vivres, moyens de communication, matériel de sécurité et équipement technique selon la durée, la difficulté, le mode de déplacement et la chaleur prévue. |
| Check-list, planification, suivi | Vérifier rapidement la présence et l’autonomie du matériel jusqu’au retour | **Sortie** compare l’inventaire aux besoins, charge du téléphone satellite et de la radio comprise. Le verdict indique ce qui bloque le départ, quel câble emporter et quand prévoir une recharge. |
| Cockpit numérique | Consulter l’environnement et la météo pour décider d’un départ | **Cockpit** combine le bulletin réel d’Open-Meteo avec les relevés des capteurs simulés. Il indique s’il faut partir, prendre des précautions ou reporter, et propose un créneau avec sa température. Le bulletin donne l’hygrométrie, les rafales, les températures de jour et de nuit et le vent sur sept jours. |
| Cockpit numérique | S’orienter et retrouver le camp depuis un téléphone | **Cockpit** affiche les coordonnées simulées de l’explorateur et calcule sa distance et son cap de retour. Le GPS embarqué et la caméra du téléphone ne sont pas utilisés dans cette démo. |
| Cockpit numérique | Repérer un danger et suivre l’état de l’explorateur et de ses robots | **Cockpit** signale la chaleur, l’orage et le serpent. La sentinelle CH2019, la mule QrX16 et les relevés physiologiques (pouls, température corporelle, hydratation) sont simulés. Un danger affiche la consigne à acquitter. La vibration dépend du téléphone et le bouton **Son** active le signal sonore réel. |
| Cockpit numérique | Rester lisible et utilisable en cas de fatigue ou de perte de réseau | Les six écrans proposent de grandes commandes tactiles, une action principale et un thème nuit. Après une première visite en ligne, l’application se rouvre hors ligne et indique l’âge du bulletin en cache. |
| Télé-assistance vie | Évaluer automatiquement l’activité et la vigilance avec peu d’interventions | **Vigilance** calcule un score sur 100 à partir du temps de réaction, de la régularité des réponses et des contrôles manqués. L’accéléromètre réel contribue à l’évaluation du mouvement si le téléphone le permet. Sans ce capteur, les contrôles de réaction suffisent. |
| Télé-assistance vie | Transmettre l’état au QG et suivre la baisse de réactivité | **QG**, dans un second onglet du même navigateur, reçoit les bilans par une liaison locale réelle (BroadcastChannel, avec repli sur le stockage local). Il affiche la tendance, le délai de réaction médian, l’indice d’activité et l’âge du dernier message. La vitesse de marche ou de course n’est pas mesurée dans cette démo. Le QG peut accuser réception d’une alerte. Le journal est exportable. |
| Télé-assistance vie | Rapatrier l’explorateur en cas de souci vital | **Vigilance** propose un rapatriement et laisse à l’explorateur le temps de répondre. Le **QG** peut confirmer l’ordre. Sans réponse pendant deux minutes après la proposition, la mule simulée se met en route. |

## Captures

Les vues ont été prises dans Chromium sur un téléphone émulé de 390 × 844 pixels, avec un bulletin météo fixe pour reproduire le même parcours.

| Décision et créneau météo | Prévisions sur sept jours | Danger signalé par la sentinelle |
|---|---|---|
| ![Le cockpit conseille de partir et indique un créneau à 18 °C](docs/captures/cockpit.png) | ![Prévisions de jour et de nuit, vent et hygrométrie au camp](docs/captures/meteo.png) | ![La sentinelle signale un serpent à 11 mètres et demande de garder ses distances](docs/captures/alerte-serpent.png) |

| Bilan de santé | Paquetage avant le départ | Contrôle de réaction |
|---|---|---|
| ![Une des trois tâches du bilan de santé est cochée](docs/captures/checklists.png) | ![Le départ est bloqué par l’autonomie de la radio et son câble manquant](docs/captures/sortie.png) | ![Le score d’éveil atteint 100 et le contrôle invite à toucher « Je suis là »](docs/captures/vigilance.png) |

| Alerte reçue au QG | Cockpit en mode nuit | Parcours du jury |
|---|---|---|
| ![Le QG reçoit un score critique et une proposition de rapatriement](docs/captures/qg.png) | ![Décision de départ sur le fond sombre du thème nuit](docs/captures/nuit.png) | ![Les quatre étapes du tour proposé dans l’espace jury](docs/captures/jury.png) |

## Faire le tour en une minute

1. Dans **Cockpit**, lisez la décision de départ. Touchez **Son**, puis **Serpent** dans les scénarios. Lisez la consigne et acquittez l’alerte.
2. Dans **Check-lists**, ouvrez **Bilan de santé du matin** et cochez une tâche. Rechargez la page pour retrouver l’avancement.
3. Dans **Sortie**, repérez le motif de blocage. Dans l’inventaire, touchez **Câble** sur la radio. Le paquetage passe à « prêt » et le bouton **Valider le départ** devient disponible.
4. Gardez **Vigilance** ouvert et ouvrez l’onglet **QG** de la barre de navigation dans un second onglet du même navigateur (appui long, « Ouvrir dans un nouvel onglet ») : les deux onglets doivent partager la même adresse, en ligne comme en local. Depuis **Vigilance**, touchez **Simuler une baisse de vigilance**. Revenez au QG pour lire l’alerte et la proposition de rapatriement.

## Lancer en local

Avec Node.js 22.12 ou ultérieur de la branche 22, installez les outils et démarrez Vite.

```sh
npm ci
npm run dev
```

Ouvrez le chemin `/cockpit-namib/` à l’adresse indiquée par Vite. Pour essayer le hors ligne, lancez `npm run build` puis `npm run preview`. Ouvrez l’adresse de `vite preview` et attendez que le service worker soit activé et contrôle la page (outils de développement, onglet Application), puis coupez le réseau et rechargez la page.

Dans un autre terminal, lancez les tests unitaires, les parcours mobiles et la génération des captures.

```sh
npm test
npx playwright install chromium
npm run e2e
npm run captures
```

Sur un Linux vierge, `npx playwright install --with-deps chromium` installe aussi les bibliothèques système du navigateur. La commande `captures` construit l’application et démarre un aperçu local sur le premier port libre à partir de 4347, réglable avec `PORT_CAPTURES`. Si ImageMagick est installé, elle réduit les PNG à une palette de 256 couleurs.

## Choix techniques et éco-conception

Le build de production contient **121 920 octets (119,1 Kio)** pour les 8 fichiers de `dist/`, avant compression HTTP (mesure du tag `v1-sans-greenskill` augmenté de la première PR GreenSkill). Cette PWA statique utilise TypeScript et le DOM du navigateur, sans dépendance d’exécution. Les règles de paquetage, de départ et de vigilance sont des modules purs testés sous Node avec Vitest.

Le service worker fait main vérifie et met en cache les fichiers de l’application dès la première visite. Les écrans utilisent les polices système et des pictogrammes SVG. Les images matricielles de ce README sont réservées à la documentation.

Après réception d’un bulletin Open-Meteo, le cockpit le réutilise pendant quinze minutes, même si l’explorateur touche **Actualiser**. En cas d’échec réseau, il relit le cache et attend au moins une minute avant une nouvelle tentative.

## GreenSkill

Cockpit Namib sert de projet cible au [défi GreenSkill](https://github.com/Tibxla/greenskill). La version `v1-sans-greenskill` a été écrite sans le plugin ; ses corrections arrivent ensuite par des PR `greenskill/*`, chacune avec son gain mesuré.

| PR | Correction | Gain mesuré |
|---|---|---|
| [#13](https://github.com/Tibxla/cockpit-namib/pull/13) | Précache incrémental du service worker : les fichiers dont l’empreinte SHA-256 n’a pas changé sont repris de l’ancien cache | 7 → 3 requêtes par mise à jour, 17,5 Ko évités |
| [#18](https://github.com/Tibxla/cockpit-namib/pull/18) | Suite de #13 : un échec d’installation ne supprime plus le cache actif, réparation hors ligne depuis les copies locales vérifiées, module mal typé refusé (corrige #16) | Gain de #13 inchangé (7 → 3 requêtes) ; 349 tests, 23 parcours |
| [#19](https://github.com/Tibxla/cockpit-namib/pull/19) | Veille : le décodage de la sauvegarde n’est refait que si son texte a changé (minuteur et alertes inchangés) | −64,5 % de temps CPU sur une heure de QG simulée, 721 → 61 décodages |

## Documentation

- [Sujet national de la Nuit de l’Info 2026](docs/sujet/sujet.md)
- [Glossaire du projet](GLOSSARY.md)
- [Décisions d’architecture et leurs raisons](docs/adr/)
- [Journal de la nuit](JOURNAL.md)

## Licence

Les ressources et leurs licences sont détaillées dans `CREDITS.md`.

[Licence MIT](LICENSE)
