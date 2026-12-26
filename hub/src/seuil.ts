// Derrière la porte de la rue, la lumière a été calculée porte fermée : une fois ouverte, il reste des bandes noires sur les montants,
// une découpe au bord de la marche et un vide avant le palier. On pose dessus de fines plaques qui reprennent la matière d'à côté.
import * as THREE from 'three';
import { v } from './cuisson';

type Point = [number, number, number];
/** Une plaque : `ou` donne chaque point pour a et b de 0 à 1, `modele` le point du décor dont elle copie la matière, `vise` la direction où le chercher. */
interface Plaque { n: [number, number]; ou: (a: number, b: number) => Point; modele: (a: number, b: number) => Point; vise: Point }

function poser(source: THREE.Mesh, { n: [na, nb], ou, modele, vise }: Plaque): THREE.Mesh {
  source.updateMatrixWorld();
  const pos: number[] = [], uv: number[] = [], index: number[] = [], rayon = new THREE.Raycaster(), sens = v(...vise).normalize();
  rayon.far = 0.3;
  const face = source.material as THREE.Material, cote = face.side; face.side = THREE.DoubleSide;
  for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) {
    const a = i / na, b = j / nb; pos.push(...v(...ou(a, b)).toArray());
    rayon.set(v(...modele(a, b)).addScaledVector(sens, -0.1), sens);
    const t = rayon.intersectObject(source, false)[0]?.uv; uv.push(t?.x ?? uv.at(-2) ?? 0, t?.y ?? uv.at(-1) ?? 0);
    if (i < na && j < nb) { const k = j * (na + 1) + i; index.push(k, k + 1, k + na + 2, k, k + na + 2, k + na + 1); }
  }
  face.side = cote;
  const g = new THREE.BufferGeometry(), m = face.clone() as THREE.ShaderMaterial;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
  m.uniforms = (source.material as THREE.ShaderMaterial).uniforms; m.side = THREE.DoubleSide;      // la même lumière, qui vacille avec le reste
  return new THREE.Mesh(g, m);
}

/** `rue` : le bloc qui contient la marche et les montants ; `palier` : le haut de l'escalier. */
export function seuil(rue: THREE.Mesh, palier: THREE.Mesh, x: number, large: number, haut: number): THREE.Group {
  const g = new THREE.Group(), g0 = x - large / 2, MARCHE = 0.1165, FOND = 0.36;
  const miroir = (y: number, axe: number): number => 2 * axe - y;
  // le bord de la marche, puis sa face arrière
  g.add(poser(rue, { n: [14, 1], ou: (a, b) => [g0 + a * large, -0.024 + b * 0.06, MARCHE], modele: (a, b) => [g0 + a * large, miroir(-0.024 + b * 0.06, -0.03), 0.115], vise: [0, 0, -1] }));
  g.add(poser(rue, { n: [14, 1], ou: (a, b) => [g0 + a * large, 0.036, MARCHE * (1 - b)], modele: (a, b) => [g0 + a * large, -0.1 - b * 0.1, 0.115], vise: [0, 0, -1] }));
  // le sol, de la marche au palier : juste sous la porte, qui passe à deux centimètres
  g.add(poser(palier, { n: [14, 4], ou: (a, b) => [g0 + a * large, 0.036 + b * (FOND + 0.02 - 0.036), 0.004], modele: (a, b) => [g0 + a * large, miroir(0.036 + b * (FOND + 0.02 - 0.036), FOND + 0.05), 0], vise: [0, 0, -1] }));
  // les montants, là où le battant les cachait
  for (const s of [-1, 1]) {
    const bord = x + s * (large / 2 - 0.003);
    g.add(poser(rue, { n: [2, 24], ou: (a, b) => [bord, -0.03 + a * 0.17, 0.1 + b * (haut - 0.1)], modele: (a, b) => [x + s * large / 2, 0.16 + a * 0.15, 0.1 + b * (haut - 0.1)], vise: [s, 0, 0] }));
  }
  return g;
}
