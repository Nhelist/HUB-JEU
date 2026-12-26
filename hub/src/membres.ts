// Les bras de tous les personnages : épaule, coude, poignet, doigts. La main va où on lui dit, le reste suit sans se détacher.
import * as THREE from 'three';
import { doux } from './regie';

/** Une main quelque part : le creux de la paume, son orientation par rapport au repos, et les doigts repliés (0 à 1). */
export interface Prise { p: THREE.Vector3; q: THREE.Quaternion; plie: number }
/** Le bras tel qu'il est modelé, dans le repère du décor. */
export interface Squelette {
  epaule: THREE.Vector3; coude: THREE.Vector3; poignet: THREE.Vector3; paume: THREE.Vector3; jointures: THREE.Vector3;
  /** Direction des doigts, et de la paume, au repos. */
  doigts: THREE.Vector3; dedans: THREE.Vector3;
}

const repere = (doigts: THREE.Vector3, dedans: THREE.Vector3): THREE.Matrix4 => {
  const f = doigts.clone().normalize(), c = f.clone().cross(dedans).normalize();
  return new THREE.Matrix4().makeBasis(f, c.clone().cross(f), c);
};
const borne = THREE.MathUtils.smoothstep;

export class Membre {
  /** Déplacements des os, lus par la carte graphique : avant-bras, main, doigts. */
  readonly os = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()];
  readonly haut = new THREE.Matrix4();
  readonly repos: Prise;
  /** Où est la main maintenant. */
  readonly ici: Prise;
  private de: Prise;
  private but: (() => Prise) | null = null;
  private k = 1; private duree = 0.4; private bosse = 0;
  private readonly l1: number; private readonly l2: number;
  private readonly base: THREE.Matrix4;
  private readonly pli: THREE.Vector3;

  /** `souple` : de combien le bras peut s'allonger. */
  constructor(readonly s: Squelette, private readonly souple: number, private readonly pole: THREE.Vector3) {
    this.repos = { p: s.paume.clone(), q: new THREE.Quaternion(), plie: 0 };
    this.ici = this.copie(this.repos); this.de = this.copie(this.repos);
    this.l1 = s.epaule.distanceTo(s.coude); this.l2 = s.coude.distanceTo(s.poignet);
    this.base = repere(s.doigts, s.dedans).invert(); this.pli = s.doigts.clone().cross(s.dedans).normalize();
  }
  private copie(x: Prise): Prise { return { p: x.p.clone(), q: x.q.clone(), plie: x.plie }; }
  /** Ce que le bras atteint sans forcer. */
  get portee(): number { return (this.l1 + this.l2) * 0.985; }
  get occupee(): boolean { return this.but !== null; }

  /** L'orientation d'une main dont les doigts et la paume regardent dans ces directions. */
  orienter(doigts: THREE.Vector3, dedans: THREE.Vector3): THREE.Quaternion { return new THREE.Quaternion().setFromRotationMatrix(repere(doigts, dedans).multiply(this.base)); }
  /** La main part vers un but, qui peut bouger ; null la ramène sur la table. */
  vers(but: (() => Prise) | null, duree = 0.4, bosse = 0.03): void { this.de = this.copie(this.ici); this.but = but; this.k = 0; this.duree = duree; this.bosse = bosse; }
  oublier(): void { this.but = null; this.k = 1; }
  poignetDe(x: Prise): THREE.Vector3 { return this.s.poignet.clone().sub(this.s.paume).applyQuaternion(x.q).add(x.p); }

  avancer(dt: number, repos = this.repos): void {
    this.k = Math.min(1, this.k + dt / this.duree);
    const b = this.but?.() ?? repos, s = doux(this.k);
    this.ici.p.lerpVectors(this.de.p, b.p, s); this.ici.p.y += Math.sin(Math.PI * s) * this.bosse; this.ici.q.slerpQuaternions(this.de.q, b.q, s);
    this.ici.plie = this.de.plie + (b.plie - this.de.plie) * s;
  }

  /** Plie le bras pour que la main soit à `x`, dans le repère où l'épaule ne bouge pas. */
  plier(x: Prise): void {
    const { epaule: e, coude: c, poignet: w } = this.s, bout = this.poignetDe(x), d = bout.clone().sub(e), voulu = Math.max(0.02, d.length()), max = this.portee * this.souple;
    d.divideScalar(voulu); const l = Math.min(voulu, max), etire = Math.max(1, l / this.portee), a = this.l1 * etire, b = this.l2 * etire;
    bout.copy(e).addScaledVector(d, Math.max(l, Math.abs(a - b) + 0.01));
    const n = bout.distanceTo(e), t = (a * a - b * b + n * n) / (2 * n), h = Math.sqrt(Math.max(0, a * a - t * t));
    // au repos, le coude tombe exactement où il a été modelé
    const cote = this.pole.clone().addScaledVector(d, -this.pole.dot(d)).normalize(), pivot = e.clone().addScaledVector(d, t).addScaledVector(cote, h);
    this.haut.copy(this.os_(e, c, e, pivot, null));
    const torsion = this.torsion(x.q, c, w, pivot, bout);
    this.os[0].copy(this.os_(c, w, pivot, bout, torsion));
    this.os[1].makeRotationFromQuaternion(x.q).setPosition(bout.clone().sub(w.clone().applyQuaternion(x.q)));
    const k = this.s.jointures, doigt = new THREE.Matrix4().makeRotationAxis(this.pli, x.plie * 1.15);
    doigt.setPosition(k.clone().sub(k.clone().applyMatrix4(doigt))); this.os[2].multiplyMatrices(this.os[1], doigt);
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

/** Dit à chaque point d'une forme quels os il suit. `f` remplit quatre parts, dont la somme ne dépasse pas 1. */
export function attacher(o: THREE.Mesh, os: THREE.Matrix4[], f: (p: THREE.Vector3) => [number, number, number, number]): void {
  const g = o.geometry as THREE.BufferGeometry, pos = g.attributes.position, parts = new Float32Array(pos.count * 4), p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) parts.set(f(p.fromBufferAttribute(pos, i)), i * 4);
  g.setAttribute('parts', new THREE.BufferAttribute(parts, 4)); o.frustumCulled = false;
  const m = o.material as THREE.ShaderMaterial; m.defines = { ...m.defines, OS: '' }; m.uniforms['os'] = { value: os }; m.needsUpdate = true;
}
/** Sous une main posée, l'ombre de la table est enregistrée dans la peau. `leve` (0 à 1) l'efface quand la main monte. */
export function eclaircir(o: THREE.Mesh): { value: number } {
  const m = o.material as THREE.ShaderMaterial, toile = document.createElement('canvas'), n = toile.width = toile.height = 64, c = toile.getContext('2d', { willReadFrequently: true })!;
  c.drawImage((m.uniforms['carte'].value as THREE.Texture).image as ImageBitmap, 0, 0, n, n);
  const d = c.getImageData(0, 0, n, n).data, points: number[][] = [];
  for (let i = 0; i < d.length; i += 4) points.push([d[i], d[i + 1], d[i + 2]].map(x => (x / 255) ** 3.2));
  // la teinte des parties bien éclairées, assombrie
  points.sort((a, b) => b[0] + b[1] + b[2] - a[0] - a[1] - a[2]);
  const clairs = points.slice(0, points.length >> 3), gain = m.uniforms['gain'].value as number, t = [0, 1, 2].map(k => clairs.reduce((s, x) => s + x[k], 0) / clairs.length * gain * 0.4);
  const leve = { value: 0 }; m.defines = { ...m.defines, PEAU: '' }; m.uniforms['peau'] = { value: new THREE.Vector3(...t) }; m.uniforms['leve'] = leve; m.needsUpdate = true;
  return leve;
}
/** Parts d'un avant-bras et de sa main : la manche, puis le poignet, puis les doigts. */
export function partsBras(s: Squelette, large: number): (p: THREE.Vector3) => [number, number, number, number] {
  const axe = s.poignet.clone().sub(s.coude).normalize(), f = s.doigts.clone().normalize();
  return p => {
    const main = borne(p.clone().sub(s.poignet).dot(axe), -large, large), doigt = main * borne(p.clone().sub(s.jointures).dot(f), -0.012, 0.02);
    return [1 - main, main - doigt, doigt, 0];
  };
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
