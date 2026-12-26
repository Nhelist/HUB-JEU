// Les cartes des Cafards et du Menteur : les fabriquer, les tenir en éventail, les faire glisser d'une main à l'autre.
import * as THREE from 'three';
import { image, v, type P3 } from './cuisson';
import { commune, type Morceau } from './etabli';
import type { Membre } from './membres';
import type { Hote } from './hote';
import { doux } from './regie';
import { son } from './son';

/** Largeur, hauteur et épaisseur d'une carte. */
export const LC = 0.112, HC = 0.161, EP = 0.0016;
/** Une carte dont on ne voit pas la face. */
export const CACHEE = -1;
/** Où est une carte : son milieu, vers où elle est tournée, de combien elle se dresse, et si elle montre son dos. */
export interface Lieu { p: P3; tour: number; pente?: number; penche?: number; dos?: boolean; taille?: number }
export interface Carte extends Morceau { valeur: number; montrer(n: number): void }

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const tourner = (axe: THREE.Vector3, a: number): THREE.Quaternion => new THREE.Quaternion().setFromAxisAngle(axe, a);
const pose = ({ tour, pente = 0, penche = 0, dos }: Lieu): THREE.Quaternion => { const q = tourner(Y, tour).multiply(tourner(X, pente)).multiply(tourner(Y, penche)); return dos ? q.multiply(tourner(Z, Math.PI)) : q; };

export class Paquet {
  private constructor(private readonly h: Hote, private readonly matiere: THREE.MeshBasicMaterial, private readonly dos: number) {}
  /** `dos` : le numéro du dos sur la planche, qui a deux rangées de quatre cartes. */
  static async charger(h: Hote, planche: string, dos: number): Promise<Paquet> { const t = await image(planche); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new Paquet(h, new THREE.MeshBasicMaterial({ map: t }), dos); }
  eclairer(l: number): void { this.matiere.color.setRGB(0.07 + 0.62 * l, 0.065 + 0.56 * l, 0.055 + 0.45 * l); }

  creer(valeur: number, l: Lieu, recto = false): Carte {
    const o = new THREE.Group(), ombre = this.h.creerOmbre(LC * 1.15, HC * 1.1), face = (k: number): THREE.Mesh<THREE.PlaneGeometry> => new THREE.Mesh(this.face(k), this.matiere), a = face(this.dos), b = face(this.dos);
    a.rotation.x = -Math.PI / 2; a.position.y = EP / 2; b.rotation.set(Math.PI / 2, 0, 0); b.position.y = -EP / 2; o.add(a, b); this.h.scene.add(o, ombre);
    const c: Carte = { o, ombre, valeur, montrer: n => { c.valeur = n; a.geometry = this.face(n < 0 ? this.dos : n); if (recto) b.geometry = this.face(n); } };
    c.montrer(valeur); this.poser(c, l); return c;
  }
  /** Une carte à jouer, avec le dessin numéro `k` de la planche. */
  private face(k: number): THREE.PlaneGeometry {
    return commune(`carte ${k}`, () => {
      const g = new THREE.PlaneGeometry(LC, HC), uv = g.attributes.uv, x = k % 4, y = Math.floor(k / 4);
      [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([a, b], i) => uv.setXY(i, (x + a) / 4, (y + b) / 2)); return g;
    });
  }
  poser(c: Carte, l: Lieu): void { this.h.lacher(c); c.vol = (c.vol ?? 0) + 1; c.o.position.copy(v(...l.p)); c.o.quaternion.copy(pose(l)); c.o.scale.setScalar(l.taille ?? 1); this.ombrer(c); }
  private ombrer(c: Carte): void { const { x, y, z } = c.o.position, m = c.ombre.material as THREE.MeshBasicMaterial; c.ombre.position.set(x, 0.0035, z); c.ombre.rotation.z = new THREE.Euler().setFromQuaternion(c.o.quaternion, 'YXZ').y; c.ombre.scale.setScalar(c.o.scale.x); m.opacity = 0.7 * Math.max(0, 1 - y * 7); c.ombre.visible = y > 0; }

  /** La carte glisse seule jusqu'à `l`, avec une bosse si elle se retourne. */
  async bouger(c: Carte, l: Lieu, duree = 0.4, bosse = 0): Promise<void> {
    this.h.lacher(c); const n = c.vol = (c.vol ?? 0) + 1, p = c.o.position.clone(), q = c.o.quaternion.clone(), e = c.o.scale.x, vers = v(...l.p), tour = pose(l);
    await this.h.regie.animer(duree, k => {
      if (c.vol !== n) return;
      const s = doux(k); c.o.position.lerpVectors(p, vers, s); c.o.position.y += Math.sin(Math.PI * s) * bosse; c.o.quaternion.slerpQuaternions(q, tour, s); c.o.scale.setScalar(e + ((l.taille ?? 1) - e) * s); this.ombrer(c);
    });
  }
  /** Quelqu'un prend la carte du bout des doigts et la pousse jusqu'à `l` ; elle finit seule le chemin que son bras ne fait pas. */
  async porter(s: number, c: Carte | Carte[], l: Lieu | Lieu[], duree = 0.5): Promise<void> {
    const cs = [c].flat(), ls = [l].flat(), { h } = this, a = h.acteur(s), libre = a.bras.filter(b => !b.occupee), but = v(...ls[0].p), loin = a.visage().cou.clone().setY(0), depuis = cs[0].o.position.clone();
    const b: Membre = (libre.length ? libre : a.bras).reduce((x, y) => (a.repos(y).distanceToSquared(depuis) < a.repos(x).distanceToSquared(depuis) ? y : x));
    // jusqu'où il va : pas plus loin que le milieu de la table
    const chemin = but.clone().sub(loin).setY(0), portee = Math.min(chemin.length(), a.moi ? 1.02 : a.geant ? 1.0 : 0.86), arret = loin.clone().addScaledVector(chemin.clone().normalize(), portee).setY(0.006), q = pose(ls[0]), dir = chemin.normalize();
    const prise = h.empoigner(b, arret.clone().addScaledVector(dir, -0.045), new THREE.Vector3(0, -1, 0).addScaledVector(dir, 0.25), dir.clone().cross(Y), dir, [{ a: arret, b: arret, r: 0.004 }], { pince: true }), decale = prise.p.clone().sub(arret);
    const dessus = depuis.clone().add(decale).setY(Math.max(depuis.y + decale.y, prise.p.y)); b.vers(() => ({ ...prise, p: dessus }), 0.34, 0.05); await h.attendre(0.36);
    son.carte(); const t = h.tenue({ p: arret, q }, prise);
    cs.forEach((x, i) => { h.suivre(x, b.ici); void h.recaler(x, b.ici, t.ecart.clone().add(new THREE.Vector3((i - (cs.length - 1) / 2) * 0.022, 0.002 * i, 0)), t.tour, duree * 0.8); });
    b.vers(() => prise, duree, 0.05); await h.attendre(duree + 0.03);
    b.vers(null, 0.5, 0.05); await Promise.all(cs.map((x, i) => this.bouger(x, ls[Math.min(i, ls.length - 1)], 0.16 + 0.35 * Math.max(0, x.o.position.distanceTo(v(...ls[Math.min(i, ls.length - 1)].p)) - 0.03))));
  }
  /** La carte se retourne sur place, soulevée par un coin. */
  async retourner(c: Carte, valeur: number, l: Lieu): Promise<void> { c.montrer(valeur); son.carte(); await this.bouger(c, l, 0.42, 0.10); }
}

/** L'éventail de quelqu'un : dressé devant lui, il n'en montre que le dos. Le nôtre est couché vers nous, plus près. */
export function eventail(h: Hote, s: number, i: number, n: number): Lieu {
  const k = i - (n - 1) / 2;
  if (s === h.moi) return { p: h.pt(s, k * 0.120, 0.555 + 0.004 * k * k, 0.056 + 0.0012 * i), tour: h.face(s) - 0.045 * k, pente: 0.66 };
  return { p: h.pt(s, h.flanc(s) * EVENTAIL[0] + k * 0.036, EVENTAIL[1] - 0.0022 * i, EVENTAIL[2] - 0.0035 * k * k), tour: h.face(s), pente: 1.25, penche: -0.13 * k, taille: 0.86 };
}
/** Où il tient ses cartes : vers son flanc, à quelle distance du milieu, à quelle hauteur. */
const EVENTAIL = [0.10, 0.665, 0.115] as const;
/** Sa main pince le bas de l'éventail, et ne le lâche pas de la manche. */
export function tenirEventail(h: Hote, s: number, tient: boolean): void {
  if (s === h.moi) return;
  const a = h.acteur(s), bas = v(...h.pt(s, h.flanc(s) * EVENTAIL[0], EVENTAIL[1] + 0.022, EVENTAIL[2] - 0.052)), b = h.mainPour(a, bas);
  if (!tient) { if (b.occupee) b.vers(null, 0.5); return; }
  // les doigts passent derrière les cartes, le pouce reste devant lui
  const vers = v(...h.pt(s, 0, 0)).sub(v(...h.pt(s, 0, 1))).normalize(), cote = v(...h.pt(s, 1, 0)).normalize(), prise = h.empoigner(b, bas, vers.clone().negate().addScaledVector(Y, 0.15), Y.clone(), cote.multiplyScalar(-h.flanc(s)).addScaledVector(vers, 0.55).addScaledVector(Y, 0.25), [{ a: bas, b: bas, r: 0.006 }], { pince: true });
  b.vers(() => prise, 0.5, 0.04);
}
