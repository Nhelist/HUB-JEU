# Maquette « Arrière-salle »

Ouvrir `index.html` dans un navigateur : rien à installer, pas besoin d'internet.

- `index.html` : la page, produite par `scene/page.py`.
- `jeu.js` : les règles et l'animation.
- `images/` : les calques de la scène.
- `scene/` : la scène 3D (Blender piloté en Python) qui a produit les images.

## Règles

Rouge, noir, pair et impair rapportent une fois la mise. Vert (le 0) rapporte 35 fois la mise. Quand il ne reste plus assez de crédits pour miser, on repart à 100.

## Refaire les images

```sh
cd scene
pip install -r requirements.txt
./rendre.sh
```

## Licences des polices

Special Elite et Rock Salt : Apache 2.0. Saira Stencil One : SIL Open Font License 1.1. Les textes complets sont à côté des polices.
