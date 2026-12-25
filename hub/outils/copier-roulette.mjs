// La table de roulette du sous-sol est la maquette « Arrière-salle » : on la copie telle quelle à côté du menu.
import { cpSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../../maquettes/arriere-salle/', import.meta.url));
const cible = fileURLToPath(new URL('../public/roulette/', import.meta.url));
rmSync(cible, { recursive: true, force: true });
for (const nom of ['index.html', 'jeu.js', 'images', 'polices']) cpSync(source + nom, cible + nom, { recursive: true });
