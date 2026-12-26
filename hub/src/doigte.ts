// Les doigts d'une main : quinze phalanges qui se plient une par une, et ce qu'il faut pour qu'elles se referment sur un objet.
import * as THREE from 'three';

type V = THREE.Vector3;
/** Un doigt tel qu'il est modelé : sa base, ses deux plis, son bout, et son épaisseur à chaque endroit. */
export interface Doigt { j: V[]; r: number[] }
/** Un bâton arrondi : de quoi décrire ce qu'on tient. */
export interface Baton { a: V; b: V; r: number }
/**
 * Une position des doigts, en radians. D'abord le pouce : de combien il passe sous la paume, puis ses trois plis.
 * Ensuite trois plis par doigt, de l'index à l'auriculaire. Zéro partout : la main est à plat, ouverte.
 */
export type Position = number[];

/** Nombre d'os d'une main : l'avant-bras, la main, puis les phalanges. */
export const OS_MAIN = 17;
const { smoothstep: seuil, clamp: borner } = THREE.MathUtils;
const LIMITES: [number, number][] = [[-0.3, 1.5], [-0.5, 0.9], [-0.2, 1.0], [-0.3, 1.2], ...Array.from({ length: 4 }, (): [number, number][] => [[-0.35, 1.5], [0, 1.75], [0, 1.15]]).flat()];
/** Où commencent les plis du doigt `i` dans une position. */
const debut = (i: number): number => (i ? 1 + 3 * i : 1);

/** Le point le plus proche de `p` sur le segment a-b, et sa distance. */
function pres(p: V, a: V, b: V): number { const u = b.clone().sub(a), t = borner(p.clone().sub(a).dot(u) / u.lengthSq(), 0, 1); return u.multiplyScalar(t).add(a).distanceTo(p); }
/** Distance entre deux segments, assez juste pour des doigts. */
function ecart(a: V, b: V, c: V, d: V): number { let m = Infinity; for (let i = 0; i <= 4; i++) m = Math.min(m, pres(a.clone().lerp(b, i / 4), c, d)); return Math.min(m, pres(c, a, b), pres(d, a, b)); }

/** Mélange deux positions. */
export const melanger = (a: Position, b: Position, k: number): Position => a.map((x, i) => x + (b[i] - x) * k);
/** La même flexion pour tous les doigts, de 0 (ouverts) à 1 (fermés). */
export const courber = (k: number): Position => [0.25 + 0.55 * k, 0.05 + 0.15 * k, 0.12 + 0.45 * k, 0.12 + 0.5 * k, ...[0, 1, 2, 3].flatMap(i => [0.10 + (1.15 + 0.06 * i) * k, 0.22 + 1.25 * k, 0.14 + 0.7 * k])];
/** Des doigts qui ne tiennent rien ne sont jamais tout à fait immobiles. `tape` : ils tambourinent ; `serre` : ils se crispent. Tout va de 0 à 1. */
export function fremir(repos: Position, t: number, graine: number, tape = 0, serre = 0): Position {
  const d = serre ? melanger(repos, courber(0.45), 0.7 * serre) : [...repos];
  for (let i = 0; i < 5; i++) {
    const x = (t * 1.7 + i * 0.13 + graine) % 1, coup = i && x < 0.4 ? Math.sin(Math.PI * x / 0.4) : 0;
    d[debut(i)] += 0.035 * Math.sin(t * 0.8 + i * 1.7 + graine * 5) * Math.sin(t * 0.31 + i) - 0.42 * tape * coup;
  }
  return d;
}
/** Dans quel ordre on perd ses doigts : le petit d'abord. */
const COUPE = [4, 3, 2, 1, 0];
/** L'index tendu, les autres repliés. */
export const POINTER: Position = [0.8, 0.2, 0.5, 0.6, 0.12, 0.12, 0.08, 1.15, 1.3, 0.8, 1.25, 1.35, 0.8, 1.3, 1.35, 0.8];

export class Doigte {
  private readonly axes: V[] = [];
  private readonly opposer: V;
  /** La position dans laquelle la main a été modelée. */
  readonly repos: Position = [0];
  /** `f` : direction des doigts ; `n` : ce que regarde la paume. */
  constructor(readonly doigts: Doigt[], f: V, n: V) {
    const plat = (x: V): V => x.clone().addScaledVector(n, -x.dot(n)).normalize(), petit = plat(doigts[4].j[0].clone().sub(doigts[1].j[0])); petit.addScaledVector(plat(f), -petit.dot(plat(f))).normalize();
    this.opposer = f.clone().normalize(); if (this.opposer.clone().cross(doigts[0].j[2].clone().sub(doigts[1].j[0])).dot(n) < 0) this.opposer.negate();
    doigts.forEach(({ j }, i) => {
      const d = i ? plat(j[3].clone().sub(j[0])) : j[3].clone().sub(j[0]).normalize(), vers = i ? n.clone() : n.clone().multiplyScalar(0.45).addScaledVector(petit, 0.9); vers.addScaledVector(d, -vers.dot(d)).normalize();
      this.axes.push(d.clone().cross(vers)); let avant = 0;
      for (let k = 0; k < 3; k++) { const s = j[k + 1].clone().sub(j[k]), a = Math.atan2(s.dot(vers), s.dot(d)); this.repos.push(a - avant); avant = a; }
    });
  }

  /** Les phalanges du doigt `i`, de la main au repos à la main dans la position `d`. */
  private phalanges(i: number, d: Position): THREE.Matrix4[] {
    const { j } = this.doigts[i], o = debut(i), l: THREE.Matrix4[] = [], m = new THREE.Matrix4(), tour = (axe: V, a: number, c: V): THREE.Matrix4 => { const r = new THREE.Matrix4().makeRotationAxis(axe, a); return r.setPosition(c.clone().sub(c.clone().applyMatrix4(r))); };
    if (!i) m.multiply(tour(this.opposer, d[0] - this.repos[0], j[0]));
    for (let k = 0; k < 3; k++) { m.multiply(tour(this.axes[i], d[o + k] - this.repos[o + k], j[k])); l.push(m.clone()); }
    return l;
  }
  /** Combien de doigts manquent. */
  perdus = 0;
  /** Le prochain doigt à perdre. */
  get prochain(): number { return COUPE[Math.min(4, this.perdus)]; }
  /** Remplit les os des phalanges, derrière celui de la main. D'un doigt coupé, il ne reste que la première phalange : le reste se réduit à un point. */
  poser(d: Position, os: THREE.Matrix4[]): void {
    for (let i = 0; i < 5; i++) {
      const l = this.phalanges(i, d);
      if (COUPE.indexOf(i) < this.perdus) { const j = this.doigts[i].j, c = j[1].clone().lerp(j[0], 0.25); for (const k of [1, 2]) l[k].copy(l[0]).multiply(new THREE.Matrix4().makeScale(1e-3, 1e-3, 1e-3).setPosition(c)); }
      l.forEach((m, k) => os[2 + i * 3 + k].multiplyMatrices(os[1], m));
    }
  }
  /** Les quatre points du doigt `i` dans la position `d`. */
  points(i: number, d: Position): V[] { const m = this.phalanges(i, d), { j } = this.doigts[i]; return [j[0].clone(), ...m.map((x, k) => j[k + 1].clone().applyMatrix4(x))]; }

  /** Cherche les plis du doigt `i` qui coûtent le moins, sans bouger les autres. */
  private chercher(i: number, d: Position, cout: (p: V[]) => number): void {
    const l = i ? [0, 1, 2].map(k => debut(i) + k) : [0, 1, 2, 3], note = (): number => cout(this.points(i, d)) + l.reduce((s, k) => s + 0.00001 * (d[k] - 0.35) ** 2, 0) + (i ? 0.00002 * (d[l[2]] - 0.6 * d[l[1]]) ** 2 : 0);
    let mieux = note();
    for (let pas = 0.4; pas > 0.01; pas *= 0.6) for (let tour = 0; tour < 4; tour++) for (const k of l) for (const s of [-pas, pas]) { const x = d[k]; d[k] = borner(x + s, ...LIMITES[k]); const n = note(); if (n < mieux) mieux = n; else d[k] = x; }
  }
  /** Le poing se referme sur `formes` : chaque phalange s'arrête quand elle touche. `libre` : jusqu'où vont les doigts qui ne touchent rien. */
  serrer(formes: Baton[], libre = 0.75, sol?: { p: V; n: V }): Position {
    const d = courber(0), fin = courber(libre), touche = (i: number, k: number): boolean => { const p = this.points(i, d), { r } = this.doigts[i]; for (let s = k; s < 3; s++) if (sol && p[s + 1].clone().sub(sol.p).dot(sol.n) < r[s + 1]) return true; for (let s = k; s < 3; s++) for (const f of formes) if (ecart(p[s], p[s + 1], f.a, f.b) < f.r + (r[s] + r[s + 1]) * 0.42) return true; return false; };
    for (let i = 1; i < 5; i++) { const o = debut(i); for (let k = 0; k < 3; k++) while (d[o + k] < fin[o + k] && !touche(i, k)) d[o + k] += 0.05; }
    const { r } = this.doigts[0], majeur = this.points(2, d); d.splice(0, 4, 0.9, 0.1, 0.3, 0.3);
    this.chercher(0, d, p => {
      let c = 0.12 * p[3].distanceTo(majeur[2]) ** 2;
      for (const f of formes) for (let k = 0; k < 3; k++) { const e = ecart(p[k], p[k + 1], f.a, f.b) - f.r - r[k + 1] * 0.85; if (e < 0) c += 3 * e * e; }
      const e = Math.min(...formes.map(f => ecart(p[2], p[3], f.a, f.b) - f.r - r[3] * 0.85)); if (sol) for (const x of p) { const h = x.clone().sub(sol.p).dot(sol.n) - r[3]; if (h < 0) c += 3 * h * h; } return c + 2 * e * e;
    });
    return d;
  }
  /** Pose le bout du doigt `i` sur un point. */
  toucher(i: number, d: Position, cible: V): Position { const x = [...d]; this.chercher(i, x, p => p[3].clone().lerp(p[2], 0.1).distanceToSquared(cible)); return x; }
  /** Le pouce et l'index (et le majeur, si `deux`) se rejoignent sur un objet mince, `demi` de chaque côté de `c` le long de `axe`. Les autres se replient. */
  pincer(c: V, axe: V, demi: number, deux = false, reste = 0.45): Position {
    const d = courber(reste), bout = (i: number, cible: V): void => { d.splice(debut(i), 3, 0.5, 0.6, 0.35); this.chercher(i, d, p => p[3].clone().lerp(p[2], 0.12).distanceToSquared(cible)); };
    const u = axe.clone().normalize(), l = [1, ...(deux ? [2] : [])], cote = Math.sign(this.doigts[1].j[1].clone().sub(this.doigts[0].j[2]).dot(u)) || 1;
    for (const i of l) bout(i, c.clone().addScaledVector(u, cote * (demi + this.doigts[i].r[3] * 0.8)));
    d.splice(0, 4, 0.9, 0.2, 0.3, 0.3); const p = c.clone().addScaledVector(u, -cote * (demi + this.doigts[0].r[3] * 0.8)); this.chercher(0, d, x => x[3].clone().lerp(x[2], 0.12).distanceToSquared(p));
    return d;
  }

  /** Quels os suit un point de la main, et pour quelle part. `poignet` : 0 dans la manche, 1 dans la main. */
  parts(p: V, poignet: number): [number[], number[]] {
    let i = 0, mieux = Infinity;
    this.doigts.forEach(({ j, r }, n) => { for (let k = 0; k < 3; k++) { const e = pres(p, j[k], j[k + 1]) - r[k]; if (e < mieux) { mieux = e; i = n; } } });
    const { j, r } = this.doigts[i], dir = (k: number): V => j[k + 1].clone().sub(j[k]).normalize(), s = [0, 1, 2].map(k => { const u = k ? dir(k - 1).add(dir(k)).normalize() : dir(0), l = r[k] * (k ? 0.75 : 0.95); return seuil(p.clone().sub(j[k]).dot(u), -l, l); });
    s[1] *= s[0]; s[2] *= s[1]; if (s[0] === 0) return [[0, 1, 1, 1], [1 - poignet, poignet, 0, 0]];
    const o = 2 + i * 3; return [[1, o, o + 1, o + 2], [1 - s[0], s[0] - s[1], s[1] - s[2], s[2]]];
  }
}
