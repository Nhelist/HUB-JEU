# Red Room : le menu et les jeux

Le menu est un lieu : l'écran d'accueil s'ouvre dans le noir, sous un néon « RED ROOM » qui clignote. On arrive dans une ruelle, on frappe à une porte en fer et on descend dans une cave. Chaque commande est un objet du décor.

| Objet | Ce qu'il fait |
| --- | --- |
| Porte en fer | Ouvre une room, après avoir donné son nom au judas |
| Digicode | Rejoint la room d'un ami avec un code à 4 chiffres |
| Armoire électrique | Réglages : son, filtre vieille vidéo, mouvements de caméra |
| Télé de la cave | Affiche le code et les joueurs ; un clic copie le code |
| Vieux écrans au-dessus des portes | Un par jeu, avec son dessin animé : un clic sur l'écran ou sur la porte y mène |
| Bouton en haut à gauche | Petit menu, présent aussi dans les jeux : volume, musique, filtre, mouvements de caméra, sursauts. Les mêmes commandes que la boîte à leviers de la rue, liées dans les deux sens |
| Chaises d'en face | Une par joueur présent : elles se remplissent quand un ami arrive |

Dans la cave, un chat permet de parler à toute la room.

## Jouer à plusieurs

- Une room accueille de 1 à 4 personnes, sans compte : un nom et un code à 4 chiffres suffisent.
- Seul, on joue contre le croupier à tête de télé (pages `cafards.html`, `doigts.html`, `chevrotine.html`, `menteur.html`).
- De 2 à 4, le croupier disparaît et la page `ensemble.html` affiche la même table ronde pour tout le monde. Chacun pour soi.
- Quand quelqu'un ouvre une porte, toute la room y va. Un éliminé n'a plus de tête et regarde la fin, et la partie continue sans celui qui se déconnecte.
- Le serveur décide de tout et n'envoie à chacun que ce qu'il a le droit de voir : on ne peut pas tricher en fouillant la page.

Quand la page n'est pas servie par le serveur du jeu (aperçu), la room tourne dans le navigateur, avec des joueurs d'exemple.

| Fichiers | Rôle |
| --- | --- |
| `src/multi/` | Règles à plusieurs et room (`salon.ts`), sans affichage, partagées par le serveur et l'aperçu |
| `serveur/index.ts` | Sert le site et relie les joueurs |
| `src/liaison.ts` | Relie la page au serveur, ou à la room d'exemple |
| `src/ensemble/` | La table ronde : ce que l'on voit et où l'on clique |
| `src/chevrotine/zones.ts` | Les zones à la craie de Chevrotine, dessinées selon le nombre de joueurs |
| `src/allures.ts`, `scene/tetes.py`, `src/reflet.ts` | Se choisir une tête, un manteau et des mains, devant son reflet |
| `src/ensemble/humeurs.ts` | Les réactions à table (poing, doigt, rire, oui, non) et ce qu'un éliminé peut faire (lampe, murmure) |
| `src/souvenirs.ts` | Ce que la cave garde de la soirée : victoires à la craie, sang, restes des jeux |
| `src/avance.ts` | Charge les décors des jeux d'avance, pendant qu'on attend dans la cave (sur le vrai site seulement) |
| `src/ombre.ts` | À plusieurs, une ombre occupe parfois une chaise vide, ou se tient entre deux joueurs (se coupe avec « Sursauts ») |
| `src/derriere.ts` | Quand on réfléchit, tous regardent parfois derrière nous |
| `src/cri.ts`, `scene/cri.py` | Le sursaut quand on perd seul contre le croupier (réglage « Sursauts » pour le couper) |
| `src/neon.ts` | Le néon de l'entrée : chaque lettre vacille à sa façon |
| `src/clavier.ts` | Le bruit de machine à écrire quand on tape son nom, un code ou un message |
| `src/noms.ts` | Le nom et l'effet de chaque objet : une seule liste pour les règles, les bulles et les boutons |
| `src/poste.ts` | Les règles expliquées sur la vieille télé, avant chaque jeu |
| `scene/retouche.py` | Efface les taches noires des manteaux ; à lancer une seule fois après chaque calcul de lumière des personnages (`lieu` ou `tablee`) |
| `scene/tablee.py`, `scene/attables.py`, `scene/poste.py` | Les décors correspondants |

## Mettre en ligne

Le guide pas à pas est dans [MISE-EN-LIGNE.md](../MISE-EN-LIGNE.md). En bref : un seul programme Node sert le site et relie les joueurs, sur un seul port, sans base de données.

| Réglage | Valeur |
| --- | --- |
| Construire | `cd hub && npm ci --include=dev && npm run build` |
| Démarrer | `cd hub && npm start` (ou le `Dockerfile` à la racine) |
| Vérifier que le site répond | `/enligne.json` |
| `PORT` | Port d'écoute, 8080 par défaut |
| `ORIGINES` | Facultatif : autres noms de domaine autorisés, séparés par des virgules |

- Le lien `https://le-site/#1234` mène droit à la porte avec le code déjà tapé. Un clic sur la télé de la cave le copie.
- Une place est gardée 90 secondes après une coupure ou une page rechargée.
- Les rooms vivent dans la mémoire du serveur : une mise à jour ou un redémarrage les ferme, et il ne faut lancer qu'un seul exemplaire du programme.

## Les jeux

| Porte | Jeu | Fichiers |
| --- | --- | --- |
| 1 | Les Cafards (Poker des cafards) : on glisse une carte cachée en annonçant une bestiole, vraie ou fausse. Quatre pareilles devant soi et on est mort, trois seulement à 3 ou 4 joueurs | `cafards.html`, `src/cafards/`, `scene/cafards.py` |
| 2 | Cinq Doigts : dés menteurs, autant de dés que de doigts | `doigts.html`, `src/doigts/`, `scene/doigts.py` |
| 3 | Chevrotine : duel au fusil, cartouches vives et blanches, neuf objets | `chevrotine.html`, `src/chevrotine/`, `scene/duel.py` |
| 4 | Le Menteur (Liar's Bar) : on pose des cartes cachées en jurant que ce sont les bonnes. Celui qui se fait prendre, ou qui accuse à tort, joue à la roulette russe | `menteur.html`, `src/menteur/`, `scene/menteur.py` |

### Conservés à part

La « soirée complète » enchaîne les quatre jeux (ordre : `SOIREE` dans `src/multi/salon.ts`). À chaque jeu, on marque un point par joueur à qui l'on a survécu, et un de plus si l'on gagne.

Le hub ne propose que des jeux à plusieurs. Les quatre premiers se jouent seul ; les deux derniers ont laissé leur porte aux Cafards et au Menteur. Leur code et leur page restent complets, mais aucun objet du menu n'y mène. Pour en remettre un, l'ajouter à `JEUX` (`src/main.ts`) et lui donner une porte dans `scene/lieu.py`.

| Ancienne entrée | Jeu | Fichiers |
| --- | --- | --- |
| Milieu | La roulette : la maquette « Arrière-salle » | `maquettes/arriere-salle/` |
| Moniteur au mur | Ronde de nuit : six caméras filment les vraies pièces, on signale ce qui change | `veille.html`, `src/veille/`, `scene/veille.py` |
| Téléphone au mur | Le Standard : on branche les appels, sauf ceux que la feuille interdit | `standard.html`, `src/standard/`, `scene/standard.py` |
| Fenêtre de la ruelle | Ne bouge plus : on avance vers la porte quand le judas est fermé, on se fige quand il s'ouvre | `ruelle.html`, `src/ruelle/` (décor du menu) |
| Porte 1 | La Saignée : approcher 21 avec onze cartes, le perdant verse son sang | `saignee.html`, `src/saignee/`, `scene/saignee.py` |
| Porte 4 | Le Puits : chacun son tour remonte de l'or pour soi, ou une horreur qui mord si on a déjà vu la pareille | `puits.html`, `src/puits/`, `scene/puits.py` |

Les Cafards et Le Menteur sont construits autrement : leurs règles sont dans `src/multi/`, et leur `scene.ts` est écrit une seule fois pour jouer seul (`src/enface.ts`, `src/seul.ts`) et à plusieurs (`src/ensemble/cartes.ts`). `src/cartes.ts` contient les cartes à jouer, dessinées par `scene/cartes.py`.

Pour chacun des autres jeux, `regles.ts` contient les règles seules (testées par `npm test`), `table.ts` ce qui bouge, `main.ts` le déroulé. Ce qui est commun aux tables est dans `src/plateau.ts` et `src/partie.ts`. `src/membres.ts` plie les bras de tous les personnages (épaule, coude, poignet, doigts) : on dit où va la main, le reste suit. `src/doigte.ts` plie chaque doigt et referme la main sur une forme ; `src/gestes.ts` contient tous les gestes (fumer, boire, téléphoner, scier…), les mêmes pour le croupier, les personnages et nous ; `src/nous.ts` montre nos propres mains, sculptées par `scene/mains.py`. `src/interface.ts` affiche les boutons, et la bulle qui explique un objet quand on passe dessus, même hors de son tour.

## Lancer

```sh
npm install
npm run dev      # pour essayer
npm run build    # version à mettre en ligne, dans dist/
npm run serveur  # sert dist/ et le jeu en ligne sur http://localhost:8080
```

## Fichiers

- `src/main.ts` : le déroulé, scène par scène.
- `src/lieu.ts` : le décor et ce qui bouge. `src/regie.ts` : la caméra et le rendu de l'image.
- `src/son.ts` : joue les bruitages (`public/sons/banque.mp3`, un seul fichier, découpé par `src/banque.json`) et la musique (`public/musique/cave.mp3`). `outils/bruitages.py` et `outils/musique.py` les fabriquent : tout est original, sans droits à payer. Leur sortie .wav se compresse avec `ffmpeg -i x.wav -c:a libmp3lame -b:a 128k x.mp3`.
- `src/filtre.ts` : le filtre vieille vidéo, le même pour les décors et derrière l'écran des règles (`src/fond.ts`). `src/seuil.ts` : les raccords autour de la porte de la rue.
- `src/reglages.ts` : la liste des réglages, lue par le menu et par la boîte à leviers. `src/ecrans.ts` : télé et digicode. `src/enseignes.ts` : les écrans des portes. `src/menu.ts` : le petit menu.
- `scene/` : le décor en 3D (Blender piloté en Python). `public/lieu/` : ce qu'il produit.

## Refaire le décor

Compter environ une heure sans carte graphique. Installer `maquettes/arriere-salle/scene/requirements.txt`, puis `scene/refaire.sh`.

La lumière est calculée à l'avance et enregistrée dans deux images par morceau de décor : la lumière totale (`nom.webp`), et la part qui vient des ampoules (`nom_v.webp`), qui peut donc vaciller. Dans la ruelle, une troisième image (`nom_n.webp`) contient la lumière rouge du néon.
