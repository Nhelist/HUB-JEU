// Les dés et l'ardoise de Cinq Doigts, les mêmes contre le croupier et à plusieurs.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { parMatrice, type P3 } from '../cuisson';
import { dessinerDe, dessinerPoints } from '../ecrans';
import type { Annonce } from './regles';

/** Côté d'un dé. */
export const DE = 0.052;
function dessinerFace(n: number): THREE.MeshBasicMaterial {
  const k = document.createElement('canvas'); k.width = k.height = 96;
  const c = k.getContext('2d')!; c.fillStyle = '#b9ab83'; c.fillRect(0, 0, 96, 96);
  for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${Math.random() < 0.3 ? '80,14,8' : '60,44,20'},${Math.random() * 0.13})`; c.beginPath(); c.arc(Math.random() * 96, Math.random() * 96, 1 + Math.random() * 9, 0, 7); c.fill(); }
  dessinerPoints(c, 48, 48, 96, n, n === 1 ? '#8c1408' : '#17100a');
  const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return new THREE.MeshBasicMaterial({ map: t });
}
/** Une matière par face, de 1 à 6. */
export const facesDeDe = (): THREE.MeshBasicMaterial[] => { const f: THREE.MeshBasicMaterial[] = []; for (let n = 1; n <= 6; n++) f[n] = dessinerFace(n); return f; };
const cube = new RoundedBoxGeometry(DE, DE, DE, 3, DE * 0.16);
/** Un dé qui montre `valeur` sur le dessus. */
export function fabriquerDe(f: THREE.MeshBasicMaterial[], valeur: number): THREE.Group {
  const autres = [1, 2, 3, 4, 5, 6].filter(n => n !== valeur && n !== 7 - valeur), o = new THREE.Group();
  o.add(new THREE.Mesh(cube, [autres[0], autres[3], valeur, 7 - valeur, autres[1], autres[2]].map(n => f[n])));
  return o;
}

/** Dessin de l'ardoise : 640 × 416 pour 40 × 26 cm. */
const L = 640, H = 416;
export type Touche = 'moins' | 'plus' | 'avant' | 'apres' | 'annoncer';
const TOUCHES: Record<Touche, [number, number]> = { moins: [60, 235], plus: [250, 235], avant: [370, 235], apres: [580, 235], annoncer: [320, 366] };

/** L'ardoise où l'on écrit son annonce à la craie. */
export class Ardoise {
  private readonly c = document.createElement('canvas').getContext('2d')!;
  private readonly craie: THREE.CanvasTexture;
  private readonly matiere: THREE.MeshBasicMaterial;
  readonly mesh: THREE.Mesh;
  /** `place` : la matrice de l'ardoise dans la scène. */
  constructor(private readonly place: number[][]) {
    this.c.canvas.width = L; this.c.canvas.height = H; this.craie = new THREE.CanvasTexture(this.c.canvas);
    this.matiere = new THREE.MeshBasicMaterial({ map: this.craie, transparent: true, depthWrite: false });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.40, 0.26), this.matiere);
    const o = parMatrice(place, 0, 0, 0), x = parMatrice(place, 1, 0, 0).sub(o), y = parMatrice(place, 0, 1, 0).sub(o), z = x.clone().cross(y);
    this.mesh.position.copy(parMatrice(place, 0, 0, 0.0075)); this.mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  }
  eclairer(l: number): void { this.matiere.color.setScalar(0.25 + 0.45 * l); }
  /** Où regarder pour écrire : l'œil, puis le point visé. */
  vue(): [P3, P3] {
    const s = (z: number): P3 => { const p = parMatrice(this.place, 0, 0, z); return [p.x, -p.z, p.y]; };
    return [s(0.40), s(0)];
  }
  placeTouche(t: Touche): P3 { const [x, y] = TOUCHES[t], p = parMatrice(this.place, (x - L / 2) / 1600, (H / 2 - y) / 1600, 0.008); return [p.x, -p.z, p.y]; }
  ecrire(a: Annonce | null, avant: string, mes: readonly number[], pret: boolean): void {
    const c = this.c, blanc = '#cfc8b0';
    const ligne = (t: string, x: number, y: number, h: number, coul = blanc): void => { c.font = `${h}px "Special Elite", monospace`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = coul; c.fillText(t, x, y, L - 40); };
    c.clearRect(0, 0, L, H);
    ligne(avant, L / 2, 40, 34, '#9b9580');
    if (a) {
      mes.forEach((d, i) => dessinerDe(c, L / 2 + (i - (mes.length - 1) / 2) * 62, 100, 50, d, '#8c866f', '#141310'));
      ligne(`${a.nombre}`, 155, 243, 120); dessinerDe(c, 475, 235, 108, a.face, blanc, '#141310');
      for (const [t, x] of [['−', 60], ['+', 250], ['‹', 370], ['›', 580]] as const) ligne(t, x, 240, 76, '#e0a35a');
      ligne('ANNONCER', L / 2, 370, 50, pret ? '#e8613f' : '#5d584a');
    } else ligne('…', L / 2, 235, 90, '#5d584a');
    this.craie.needsUpdate = true;
  }
}
