# Le hub : le menu et les jeux

Le menu est un lieu : on arrive dans une ruelle, on frappe à une porte en fer et on descend dans une cave. Chaque commande est un objet du décor.

| Objet | Ce qu'il fait |
| --- | --- |
| Porte en fer | Ouvre une room, après avoir donné son nom au judas |
| Digicode | Rejoint la room d'un ami avec un code à 4 chiffres |
| Armoire électrique | Réglages : son, filtre vieille vidéo, mouvements de caméra |
| Télé de la cave | Affiche le code et les joueurs ; un clic copie le code |
| Vieux écrans au-dessus des portes | Un par jeu, avec son dessin animé : un clic sur l'écran ou sur la porte y mène |
| Bouton en haut à gauche | Petit menu, présent aussi dans les jeux : filtre, mouvements de caméra, volume |
| Chaises d'en face | Une par joueur présent : elles se remplissent quand un ami arrive |

**Encore simulé :** les rooms (`src/room.ts`). Aucun serveur : l'ami qui arrive est un exemple et n'importe quel code est accepté.

## Les jeux

| Porte | Jeu | Fichiers |
| --- | --- | --- |
| 1 | La Saignée : approcher 21 avec onze cartes, le perdant verse son sang | `saignee.html`, `src/saignee/`, `scene/saignee.py` |
| 2 | Cinq Doigts : dés menteurs, autant de dés que de doigts | `doigts.html`, `src/doigts/`, `scene/doigts.py` |
| 3 | Chevrotine : duel au fusil, cartouches vives et blanches, neuf objets | `chevrotine.html`, `src/chevrotine/`, `scene/duel.py` |
| 4 | Le Puits : on remonte de l'or en évitant de remonter deux fois la même horreur | `puits.html`, `src/puits/`, `scene/puits.py` |

### Conservés à part : les jeux solo

Le hub ne propose que des jeux à plusieurs. Ceux-ci se jouent seul : leur code et leur page restent complets, mais aucun objet du menu n'y mène. Pour en remettre un, l'ajouter à `JEUX` (`src/main.ts`) et lui donner une porte dans `scene/lieu.py`.

| Ancienne entrée | Jeu | Fichiers |
| --- | --- | --- |
| Milieu | La roulette : la maquette « Arrière-salle » | `maquettes/arriere-salle/` |
| Moniteur au mur | Ronde de nuit : six caméras filment les vraies pièces, on signale ce qui change | `veille.html`, `src/veille/`, `scene/veille.py` |
| Téléphone au mur | Le Standard : on branche les appels, sauf ceux que la feuille interdit | `standard.html`, `src/standard/`, `scene/standard.py` |
| Fenêtre de la ruelle | Ne bouge plus : on avance vers la porte quand le judas est fermé, on se fige quand il s'ouvre | `ruelle.html`, `src/ruelle/` (décor du menu) |

Pour chaque jeu, `regles.ts` contient les règles seules (testées par `npm test`), `table.ts` ce qui bouge, `main.ts` le déroulé. Ce qui est commun aux tables est dans `src/plateau.ts` et `src/partie.ts`.

## Lancer

```sh
npm install
npm run dev      # pour essayer
npm run build    # version à mettre en ligne, dans dist/
```

## Fichiers

- `src/main.ts` : le déroulé, scène par scène.
- `src/lieu.ts` : le décor et ce qui bouge. `src/regie.ts` : la caméra et le rendu de l'image.
- `src/son.ts` : les sons, tous fabriqués par le navigateur. `src/ecrans.ts` : télé et digicode. `src/enseignes.ts` : les écrans des portes. `src/menu.ts` : le petit menu.
- `scene/` : le décor en 3D (Blender piloté en Python). `public/lieu/` : ce qu'il produit.

## Refaire le décor

Compter environ une heure sans carte graphique. Installer `maquettes/arriere-salle/scene/requirements.txt`, puis `scene/refaire.sh`.

La lumière est calculée à l'avance et enregistrée dans deux images par morceau de décor : la lumière totale (`nom.webp`), et la part qui vient des ampoules (`nom_v.webp`), qui peut donc vaciller.
