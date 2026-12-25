# Mettre Red Room en ligne

Tout est dans ce dépôt : le site et le petit serveur qui relie les joueurs forment un seul programme. Il n'y a ni base de données, ni mot de passe, ni clé à régler.

## Ce que l'hébergeur doit savoir faire

- Faire tourner un programme **Node.js 22.18 ou plus récent**, ou une image **Docker**.
- Accepter les **WebSockets** (la liaison en direct entre les joueurs). Un hébergement de simples pages web (GitHub Pages, par exemple) ne suffit pas.
- Garder **un seul exemplaire** du programme allumé : les parties vivent dans sa mémoire.

512 Mo de mémoire suffisent pour commencer.

## Coolify (méthode prévue)

Le `Dockerfile` à la racine contient tout. Dans Coolify :

1. **+ New**, puis choisir le dépôt GitHub `Nhelist/HUB-JEU`. S'il est privé, passer par la GitHub App de Coolify.
2. Branche : celle où se trouve le jeu.
3. Remplir ces champs :

| Champ | Valeur |
| --- | --- |
| Build pack | `Dockerfile` |
| Base Directory | `/` |
| Dockerfile Location | `/Dockerfile` |
| Ports Exposes | `8080` |

4. Donner le nom de domaine en `https://…` : Coolify s'occupe du certificat et laisse passer les WebSockets.
5. **Deploy**. La première construction prend quelques minutes.

Aucune variable d'environnement ni stockage n'est à ajouter. Le `Dockerfile` contient déjà son contrôle de santé (**Healthcheck**) : laisser celui de Coolify éteint, ou l'allumer avec le chemin `/enligne.json` et le port `8080`. Ne pas augmenter le nombre d'exemplaires (replicas) : les parties vivent dans la mémoire d'un seul.

## Autre choix : un hébergeur relié à GitHub, sans Docker

Choisir la branche où se trouve le jeu, laisser le dossier racine vide, puis remplir :

| Champ | Valeur |
| --- | --- |
| Commande de construction | `cd hub && npm ci --include=dev && npm run build` |
| Commande de démarrage | `cd hub && npm start` |
| Adresse de vérification | `/enligne.json` |

Le port est donné par l'hébergeur dans la variable `PORT` : il n'y a rien à faire.

## Autre choix : Docker à la main

Depuis la racine du dépôt :

```sh
docker build -t red-room .
docker run -d --restart unless-stopped -p 8080:8080 red-room
```

Le jeu répond alors sur `http://adresse-du-serveur:8080`. Pour avoir une adresse en `https`, placer devant un relais comme Caddy, qui s'occupe tout seul du certificat :

```
mon-domaine.fr {
  reverse_proxy localhost:8080
}
```

Le `https` est conseillé : sans lui, le bouton qui copie le lien d'invitation affiche seulement le code. Avec un autre relais (nginx, par exemple), il faut activer les WebSockets et transmettre le nom de domaine (`Host`). Si les joueurs n'arrivent pas à se relier, ajouter la variable `ORIGINES=mon-domaine.fr`.

## Vérifier

1. Ouvrir `https://mon-adresse/enligne.json` : la page doit afficher `{"hub":true}`.
2. Ouvrir le jeu, créer une room, toucher la télé : le lien d'invitation est copié.
3. Ouvrir ce lien sur un autre appareil et donner un nom : une chaise se remplit.

## Bon à savoir

- Une mise à jour ou un redémarrage ferme les parties en cours.
- Avec une offre gratuite qui s'endort, la première visite est lente et une room oubliée disparaît.
- Une place est gardée 90 secondes si un joueur perd sa connexion ou recharge la page.
