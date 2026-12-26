// Les bras de tous les personnages : épaule, coude, poignet, doigts. La main va où on lui dit, le reste suit sans se détacher.
import * as THREE from 'three';
import { courber, melanger, OS_MAIN, type Doigte, type Position } from './doigte';
import { doux } from './regie';

/** Une main quelque part : le creux de la paume, son orientation par rapport au repos, et ses doigts : une position précise, ou une flexion de 0 (au repos) à 1. */
export interface Prise { p: THREE.Vector3; q: THREE.Quaternion; plie: number; d?: Position }
/** Le bras tel qu'il est modelé, dans le repère du décor. */
export interface Squelette {
  epaule: THREE.Vector3; coude: THREE.Vector3; poignet: THREE.Vector3; paume: THREE.Vector3;
  /** Direction des doigts, et de la paume, au repos. */
  doigts: THREE.Vector3; dedans: THREE.Vector3;
}

const repere = (doigts: THREE.Vector3, dedans: THREE.Vector3): THREE.Matrix4 => {
  const f = doigts.clone().normalize(), c = f.clone().cross(dedans).normalize();
  return new THREE.Matrix4().makeBasis(f, c.clone().cross(f), c);
};
const borne = THREE.MathUtils.smoothstep;

const vise_ = new THREE.Quaternion();
/** À quelle vitesse un poignet peut tourner, en radians par seconde. */
/** Vitesse la plus grande d'une main, en mètres par seconde. */
const ALLURE = 6.5, avant_ = new THREE.Vector3(), but_ = new THREE.Vector3();
const VITE = 13;
export class Membre {
  /** Déplacements des os, lus par la carte graphique : avant-bras, main, puis les phalanges. */
  readonly os = Array.from({ length: OS_MAIN }, () => new THREE.Matrix4());
  readonly haut = new THREE.Matrix4();
  readonly repos: Prise;
  /** Où est la main maintenant. */
  readonly ici: Prise & { d: Position };
  private de: Prise & { d: Position };
  private but: (() => Prise) | null = null;
  private k = 1; private duree = 0.4; private bosse = 0;
  /** De quel côté le coude ressortait à la dernière image. */
  private coude: THREE.Vector3 | null = null;
  private readonly l1: number; private readonly l2: number;
  private readonly base: THREE.Matrix4;

  /** `souple` : de combien le bras peut s'allonger. */
  constructor(readonly s: Squelette, readonly doigte: Doigte, private readonly souple: number, private readonly pole: THREE.Vector3) {
    this.repos = { p: s.paume.clone(), q: new THREE.Quaternion(), plie: 0 };
    this.ici = this.copie(this.repos); this.de = this.copie(this.repos);
    this.l1 = s.epaule.distanceTo(s.coude); this.l2 = s.coude.distanceTo(s.poignet);
    this.base = repere(s.doigts, s.dedans).invert();
  }
  private copie(x: Prise): Prise & { d: Position } { return { p: x.p.clone(), q: x.q.clone(), plie: x.plie, d: this.position(x) }; }
  /** Où sont les doigts dans cette prise. */
  private position(x: Prise): Position { return x.d ? [...x.d] : x.plie ? melanger(this.doigte.repos, courber(0.75), Math.min(1, x.plie * 1.15)) : [...this.doigte.repos]; }
  /** Ce que le bras atteint sans forcer. */
  get portee(): number { return (this.l1 + this.l2) * 0.985; }
  get occupee(): boolean { return this.but !== null; }
  /** Elle fait encore ce geste-là, et pas un autre venu entre-temps. */
  suit(but: () => Prise): boolean { return this.but === but; }
  /** Elle n'est pas encore arrivée. */
  get bouge(): boolean { return this.k < 1; }
  /** Pose la main tout de suite, sans geste. */
  ranger(p: THREE.Vector3, q: THREE.Quaternion): void { this.but = null; this.k = 1; this.ici.p.copy(p); this.ici.q.copy(q); this.ici.plie = 0; this.ici.d = [...this.doigte.repos]; }

  /** L'orientation d'une main dont les doigts et la paume regardent dans ces directions. */
  orienter(doigts: THREE.Vector3, dedans: THREE.Vector3): THREE.Quaternion { return new THREE.Quaternion().setFromRotationMatrix(repere(doigts, dedans).multiply(this.base)); }
  /** La main part vers un but, qui peut bouger ; null la ramène sur la table. */
  vers(but: (() => Prise) | null, duree = 0.4, bosse = 0.03): void { this.de = this.copie(this.ici); this.but = but; this.k = 0; this.duree = duree; this.bosse = bosse; }
  poignetDe(x: Prise): THREE.Vector3 { return this.s.poignet.clone().sub(this.s.paume).applyQuaternion(x.q).add(x.p); }

  avancer(dt: number, repos = this.repos): void {
    this.k = Math.min(1, this.k + dt / this.duree);
    const b = this.but?.() ?? repos, s = doux(this.k);
    avant_.copy(this.ici.p); this.ici.p.lerpVectors(this.de.p, b.p, s); this.ici.p.y += Math.sin(Math.PI * s) * this.bosse; 
    const pas = this.ici.p.distanceTo(avant_), max = dt * Math.min(ALLURE, 0.6 + 30 * pas); if (pas > max) this.ici.p.lerpVectors(avant_, but_.copy(this.ici.p), max / pas);     // ni ne traverse la table en un éclair, ni ne s'arrête net
    vise_.slerpQuaternions(this.de.q, b.q, s); this.ici.q.rotateTowards(vise_, dt * Math.min(VITE, 1.5 + 25 * this.ici.q.angleTo(vise_)));     // un poignet ne se retourne jamais d'un coup
    this.ici.plie = this.de.plie + (b.plie - this.de.plie) * s; this.ici.d = melanger(this.ici.d, melanger(this.de.d, this.position(b), s), 1 - Math.exp(-dt * (this.k < 1 ? 34 : 16)));
  }

  /** Plie le bras pour que la main soit à `x`, dans le repère où l'épaule ne bouge pas. */
  plier(x: Prise): void {
    const { epaule: e, coude: c, poignet: w } = this.s, bout = this.poignetDe(x), d = bout.clone().sub(e), voulu = Math.max(0.02, d.length()), max = this.portee * this.souple;
    d.divideScalar(voulu); const l = Math.min(voulu, max), etire = Math.max(1, l / this.portee), a = this.l1 * etire, b = this.l2 * etire;
    bout.copy(e).addScaledVector(d, Math.max(l, Math.abs(a - b) + 0.01));
    const n = bout.distanceTo(e), t = (a * a - b * b + n * n) / (2 * n), h = Math.sqrt(Math.max(0, a * a - t * t));
    // au repos, le coude tombe exactement où il a été modelé
    const cote = this.pole.clone().addScaledVector(d, -this.pole.dot(d)).normalize(), pivot = e.clone().addScaledVector(d, t).addScaledVector(cote, h);
    // si le poignet se casse, le coude tourne pour venir derrière la main
    const main = this.s.doigts.clone().applyQuaternion(x.q).normalize(), casse = (this.souple > 1.3 ? 0 : 0.7) * THREE.MathUtils.smoothstep(main.angleTo(bout.clone().sub(pivot)), 0.9, 2.0);
    if (casse > 0) { const v = main.addScaledVector(d, -main.dot(d)); if (v.lengthSq() > 1e-4) { cote.multiplyScalar(1 - casse).addScaledVector(v.normalize(), -casse); } }
    if (this.coude) cote.lerp(this.coude, 0.6); cote.addScaledVector(d, -cote.dot(d));        // et il y va en douceur
    if (cote.lengthSq() > 1e-3) { pivot.copy(e).addScaledVector(d, t).addScaledVector(cote.normalize(), h); this.coude = cote; }
    this.haut.copy(this.os_(e, c, e, pivot, null));
    const torsion = this.torsion(x.q, c, w, pivot, bout);
    this.os[0].copy(this.os_(c, w, pivot, bout, torsion));
    this.os[1].makeRotationFromQuaternion(x.q).setPosition(bout.clone().sub(w.clone().applyQuaternion(x.q)));
    this.doigte.poser(this.position(x), this.os);
  }
  /** L'avant-bras prend la moitié de la rotation du poignet. */
  private torsion(q: THREE.Quaternion, c: THREE.Vector3, w: THREE.Vector3, c1: THREE.Vector3, w1: THREE.Vector3): THREE.Quaternion {
    const axe = w.clone().sub(c).normalize(), r = new THREE.Quaternion().setFromUnitVectors(axe, w1.clone().sub(c1).normalize()), rel = r.invert().multiply(q);
    let a = 2 * Math.atan2(rel.x * axe.x + rel.y * axe.y + rel.z * axe.z, rel.w); if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI;
    return new THREE.Quaternion().setFromAxisAngle(axe, a / 2);
  }
  /** Amène l'os a-b sur c-d, en l'allongeant s'il le faut. */
  private os_(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, torsion: THREE.Quaternion | null): THREE.Matrix4 {
    const u = b.clone().sub(a), v = d.clone().sub(c), k = v.length() / u.length() - 1; u.normalize(); v.normalize();
    const r = new THREE.Quaternion().setFromUnitVectors(u, v); if (torsion) r.multiply(torsion);
    const e = new THREE.Matrix4().set(1 + k * u.x * u.x, k * u.x * u.y, k * u.x * u.z, 0, k * u.y * u.x, 1 + k * u.y * u.y, k * u.y * u.z, 0, k * u.z * u.x, k * u.z * u.y, 1 + k * u.z * u.z, 0, 0, 0, 0, 1);
    const m = new THREE.Matrix4().makeRotationFromQuaternion(r).multiply(e);
    return m.setPosition(c.clone().sub(a.clone().applyMatrix4(m)));
  }
}

/** Dit à chaque point d'une forme quels os il suit (quatre au plus) et pour quelle part. La somme des parts ne dépasse pas 1. */
export function attacher(o: THREE.Mesh, os: THREE.Matrix4[], f: (p: THREE.Vector3) => [number[], number[]]): void {
  const g = o.geometry as THREE.BufferGeometry, pos = g.attributes.position, parts = new Float32Array(pos.count * 4), quels = new Uint8Array(pos.count * 4), p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) { const [q, k] = f(p.fromBufferAttribute(pos, i)); quels.set(q, i * 4); parts.set(k, i * 4); }
  g.setAttribute('parts', new THREE.BufferAttribute(parts, 4)); g.setAttribute('quels', new THREE.BufferAttribute(quels, 4)); o.frustumCulled = false;
  const m = o.material as THREE.ShaderMaterial; m.defines = { ...m.defines, OS: os.length }; m.uniforms['os'] = { value: os }; m.needsUpdate = true;
}
/** Sous une main posée, l'ombre de la table est enregistrée dans la peau. `leve` (0 à 1) l'efface quand la main monte. */
export function eclaircir(o: THREE.Mesh, lampe: THREE.Vector3, tissu = false): { value: number } {
  const m = o.material as THREE.ShaderMaterial, toile = document.createElement('canvas'), n = toile.width = toile.height = 64, c = toile.getContext('2d', { willReadFrequently: true })!;
  c.drawImage((m.uniforms['carte'].value as THREE.Texture).image as ImageBitmap, 0, 0, n, n);
  const d = c.getImageData(0, 0, n, n).data, points: number[][] = [];
  // d'une manche, on ne prend que la couleur des parties gardées
  if (tissu) { const g = o.geometry as THREE.BufferGeometry, uv = g.attributes.uv, l = g.index!.array; for (let k = 0; k < l.length; k += 9) { const i = 4 * (Math.min(n - 1, Math.floor(uv.getY(l[k]) * n)) * n + Math.min(n - 1, Math.floor(uv.getX(l[k]) * n))); points.push([d[i], d[i + 1], d[i + 2]].map(x => (x / 255) ** 3.2)); } }
  else for (let i = 0; i < d.length; i += 4) points.push([d[i], d[i + 1], d[i + 2]].map(x => (x / 255) ** 3.2));
  // la teinte des parties bien éclairées, assombrie
  points.sort((a, b) => b[0] + b[1] + b[2] - a[0] - a[1] - a[2]);
  const clairs = points.slice(0, points.length >> 3), gain = m.uniforms['gain'].value as number, t = [0, 1, 2].map(k => clairs.reduce((s, x) => s + x[k], 0) / clairs.length * gain);
  // hors de la table, la lumière enregistrée ne vaut plus rien : on éclaire la peau pour de bon, d'où des normales lisses
  const g = o.geometry as THREE.BufferGeometry, pos = g.attributes.position, cles = new Map<string, number>(), meme = Array.from({ length: pos.count }, (_, i) => { const k = [pos.getX(i), pos.getY(i), pos.getZ(i)].map(x => x.toFixed(4)).join(); if (!cles.has(k)) cles.set(k, i); return cles.get(k)!; });
  const lisse = new THREE.BufferGeometry(); lisse.setAttribute('position', pos); lisse.setIndex(Array.from(g.index!.array, i => meme[i])); lisse.computeVertexNormals();
  const n0 = lisse.attributes.normal, normales = new Float32Array(pos.count * 3); meme.forEach((j, i) => normales.set([n0.getX(j), n0.getY(j), n0.getZ(j)], i * 3)); g.setAttribute('normal', new THREE.BufferAttribute(normales, 3));
  const leve = { value: 0 }; m.uniforms['lampe'] = { value: lampe }; m.defines = { ...m.defines, PEAU: '', ...(tissu ? { TISSU: '' } : {}) }; m.uniforms['peau'] = { value: new THREE.Vector3(...t) }; m.uniforms['leve'] = leve; m.needsUpdate = true;
  return leve;
}
/** Parts d'un avant-bras et de sa main : la manche, puis le poignet, puis les doigts. */
export function partsBras(s: Squelette, large: number, doigte: Doigte): (p: THREE.Vector3) => [number[], number[]] {
  const axe = s.poignet.clone().sub(s.coude).normalize();
  return p => doigte.parts(p, borne(p.clone().sub(s.poignet).dot(axe), -large, large));
}
/** Parts du haut du bras dans un buste ou un manteau : [haut, avant-bras]. */
export function partsHaut(s: Squelette, rayon: number): (p: THREE.Vector3) => [number, number] {
  const u = s.coude.clone().sub(s.epaule), l = u.length(), w = s.poignet.clone().sub(s.coude), l2 = w.length(); u.divideScalar(l); w.divideScalar(l2);
  const loin = (p: THREE.Vector3, a: THREE.Vector3, d: THREE.Vector3, n: number): number => { const r = p.clone().sub(a), t = THREE.MathUtils.clamp(r.dot(d), 0, n); return r.addScaledVector(d, -t).length(); };
  return p => {
    const r = p.clone().sub(s.epaule), pres = 1 - borne(Math.min(loin(p, s.epaule, u, l), loin(p, s.coude, w, l2)), rayon, rayon * 1.5);
    const bras = pres * borne(r.dot(u) / l, -0.10, 0.45), avant = bras * borne(p.clone().sub(s.coude).dot(w) / l2, -0.15, 0.35);
    return [bras - avant, avant];
  };
}
