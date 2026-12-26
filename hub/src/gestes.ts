// Prendre un objet et s'en servir : fumer, boire, téléphoner, scier… Les mêmes gestes pour le croupier, les personnages et nous.
import * as THREE from 'three';
import type { Objet } from './chevrotine/regles';
import { POINTER, type Baton, type Position } from './doigte';
import { commune, Etabli, HAUT, type Morceau, type PlanTable } from './etabli';
import type { Membre, Prise } from './membres';
import type { Nous } from './nous';
import { son } from './son';

type V = THREE.Vector3;
export type Lieu = { p: V; q: THREE.Quaternion };
const vec = (x: number, y: number, z: number): V => new THREE.Vector3(x, y, z);
/** Un bâton dans le repère d'un objet posé : x à droite, y au fond, z en haut, comme dans les scènes Blender. */
const baton = (a: [number, number, number], b: [number, number, number], r: number): Baton => ({ a: vec(a[0], a[2], -a[1]), b: vec(b[0], b[2], -b[1]), r });

/** Le visage de celui qui agit, là où il est maintenant. */
export interface Visage { bouche: V; oeil: V; cou: V; avant: V; droite: V; haut: V; /** Distance de l'axe du visage à l'oreille. */ oreille: number }
export interface Acteur {
  bras: Membre[];
  /** Où cette main se repose. */
  repos(b: Membre): V;
  visage(): Visage;
  /** Tête en arrière, de 0 à 1. */
  renverser(k: number): void;
  /** Ses mains sont si grandes qu'il tient les choses du bout des doigts. */
  geant?: boolean;
  /** C'est nous : on voit la scène par ses yeux. */
  moi?: boolean;
  /** D'où sort la fumée, si ce n'est pas de la bouche. */
  souffle?: () => { p: V; vers: V };
}

/** Forme simplifiée de chaque objet, pour que les doigts s'arrêtent dessus. */
const FORMES: Record<Objet, Baton[]> = {
  loupe: [baton([-0.012, -0.012, 0.010], [-0.062, -0.062, 0.010], 0.0085)],
  cigarettes: [baton([-0.018, -0.045, 0.013], [-0.018, 0.025, 0.013], 0.0125), baton([0.018, -0.045, 0.013], [0.018, 0.025, 0.013], 0.0125)],
  biere: [baton([0, 0, 0.030], [0, 0, 0.085], 0.032)],
  scie: [baton([0.070, -0.027, 0.010], [0.070, 0.035, 0.010], 0.0085)],
  menottes: [baton([-0.066, -0.012, 0.0065], [0.066, 0.012, 0.0065], 0.008)],
  telephone: [baton([-0.017, -0.045, 0.009], [-0.017, 0.060, 0.022], 0.0085), baton([0.017, -0.045, 0.009], [0.017, 0.060, 0.022], 0.0085)],
  inverseur: [baton([-0.022, -0.032, 0.017], [-0.022, 0.032, 0.017], 0.017), baton([0.022, -0.032, 0.017], [0.022, 0.032, 0.017], 0.017)],
  adrenaline: [baton([-0.063, -0.046, 0.0125], [0.025, 0.020, 0.0125], 0.0120)],
  pilules: [baton([0, 0, 0.026], [0, 0, 0.052], 0.026)],
};

/** Le fusil, le long de son canon : crosse, poignée, boîtier, pompe, canon. */
const FUSIL = [[-0.32, -0.034, -0.22, -0.022, 0.036], [-0.20, -0.020, -0.09, -0.006, 0.021], [-0.07, 0.006, 0.07, 0.008, 0.025], [0.15, -0.006, 0.29, -0.006, 0.021], [0.07, 0.022, 0.46, 0.022, 0.0135]] as const;
/** Le dessus de la table. */
const TABLE = { p: vec(0, 0, 0), n: vec(0, 1, 0) };

/** Un objet tenu : sa place dans la main, et la position des doigts. */
export interface Tenue { ecart: V; tour: THREE.Quaternion; d: Position }

export class Gestes<Plan extends PlanTable> extends Etabli<Plan> {
  // ---------- tenir
  /** Où mettre la main pour tenir `formes` autour du point `c` : la paume regarde `n`, l'objet la traverse le long de `axe`, les doigts partent plutôt vers `vers`. */
  empoigner(b: Membre, c: V, n: V, axe: V, vers: V, formes: Baton[], o: { pince?: boolean; /** Du bout des doigts, sans toucher la paume. */ bout?: boolean; /** Un mur que les doigts ne traversent pas. */ mur?: { p: V; n: V }; libre?: number } = {}): Prise & { d: Position } {
    const { doigte, s } = b, base = (i: number): V => doigte.doigts[i].j[0], f0 = s.doigts.clone().normalize(), n0 = s.dedans.clone().normalize(), nn = n.clone().normalize();
    const long = axe.clone().addScaledVector(nn, -axe.dot(nn)).normalize(), f = long.clone().cross(nn); if (f.dot(vers) < 0) f.negate();
    const q = b.orienter(f, nn), r = Math.max(...formes.map(x => x.r)), [i1, i2, i3] = doigte.doigts[1].j.slice(1).map((x, k) => x.distanceTo(doigte.doigts[1].j[k]));
    const milieu = base(1).clone().add(base(2)).add(base(3)).divideScalar(3), appui = o.pince ? base(1).clone().lerp(base(2), 0.3).addScaledVector(f0, 0.62 * (i1 + i2)).addScaledVector(n0, 0.36 * (i1 + i2 + i3)) : o.bout ? milieu.addScaledVector(f0, 0.62 * (i1 + i2)).addScaledVector(n0, r + 0.42 * i2) : milieu.addScaledVector(f0, 0.22 * i1).addScaledVector(n0, r + doigte.doigts[2].r[0] * 0.95);
    const p = c.clone().sub(appui.clone().sub(s.paume).applyQuaternion(q)), inverse = q.clone().invert(), ici = (x: V): V => x.clone().sub(p).applyQuaternion(inverse).add(s.paume);
    const d = o.pince ? doigte.pincer(appui, n0, r, false, o.libre ?? 0.55) : doigte.serrer(formes.map(x => ({ a: ici(x.a), b: ici(x.b), r: x.r })), o.libre ?? 0.8, o.mur && { p: ici(o.mur.p), n: o.mur.n.clone().applyQuaternion(inverse) });
    return { p, q, plie: 0.5, d };
  }
  /** Les bâtons d'un objet, là où il est. */
  private formesDe(nom: Objet, l: Lieu, taille: number): Baton[] { return FORMES[nom].map(({ a, b, r }) => ({ a: a.clone().multiplyScalar(taille).applyQuaternion(l.q).add(l.p), b: b.clone().multiplyScalar(taille).applyQuaternion(l.q).add(l.p), r: r * taille })); }
  /** La main tient l'objet quand il est en `l` ; rend sa place dans la main. */
  tenue(l: Lieu, m: Prise & { d: Position }): Tenue { const inverse = m.q.clone().invert(); return { ecart: l.p.clone().sub(m.p).applyQuaternion(inverse), tour: inverse.multiply(l.q), d: m.d }; }
  /** Où doit être la main pour que l'objet soit en `l`. */
  portant(t: Tenue, l: Lieu): Prise { const q = l.q.clone().multiply(t.tour.clone().invert()); return { p: l.p.clone().sub(t.ecart.clone().applyQuaternion(q)), q, plie: 0.5, d: t.d }; }
  /** L'objet prend sa place définitive dans la main pendant qu'elle se lève. */
  private caler(m: Morceau, b: Membre, t: Tenue, duree: number): Promise<void> { return this.recaler(m, b.ici, t.ecart, t.tour, duree); }

  /** La main descend sur un objet posé et se referme dessus, à la bonne taille. */
  protected async cueillir(b: Membre, m: Morceau, nom: Objet, vers: V, duree = 0.42): Promise<void> {
    const l: Lieu = { p: m.o.position, q: m.o.quaternion }, formes = this.formesDe(nom, l, m.o.scale.x), c = formes.reduce((s, x) => s.add(x.a).add(x.b), vec(0, 0, 0)).divideScalar(formes.length * 2);
    const debout = formes[0].b.clone().sub(formes[0].a).setY(0).length() < 0.01;
    // par-dessus, les doigts devant lui
    const prise = this.empoigner(b, debout ? c.clone().setY(Math.max(formes[0].a.y, formes[0].b.y)) : c, vec(0, -1, 0), vers.clone().cross(HAUT), vers, formes, { mur: TABLE, bout: true }), ouverte = { ...prise, p: prise.p.clone().add(vec(0, 0.05, 0)), d: undefined, plie: 0.12 };
    b.vers(() => ouverte, duree * 0.75, 0.05); await this.regie.attendre(duree * 0.72);
    b.vers(() => prise, duree * 0.4, 0); await this.regie.attendre(duree * 0.42); this.suivre(m, b.ici);
  }

  // ---------- la main sur le billot
  /** La main vient se poser, doigts écartés, le prochain doigt à perdre juste sur `p`. `p` est au niveau de la table. */
  offrir(a: Acteur, b: Membre, p: V, duree = 0.55): void {
    const { doigte, s } = b, i = doigte.prochain, d = [...doigte.repos], q = b.orienter(a.visage().avant.clone().setY(0).normalize().setY(-0.05), vec(0, -1, 0)), x = doigte.points(i, d);
    const lieu = p.clone().sub(x[1].clone().lerp(x[2], 0.5).sub(s.paume).applyQuaternion(q)); lieu.y = Math.max(0.018, p.y + (a.geant ? s.paume.y : 0.030));
    b.vers(() => ({ p: lieu, q, plie: 0, d }), duree, 0.08);
  }

  // ---------- le fusil
  private readonly surFusil = new Map<string, Position>();
  /** De la paume au creux des doigts, là où passe un manche de rayon `r`. */
  protected creux(b: Membre, r: number): V { const { doigts } = b.doigte, { s } = b, j = (i: number): V => doigts[i].j[0].clone(); return j(1).add(j(2)).add(j(3)).divideScalar(3).addScaledVector(s.doigts.clone().normalize(), 0.35 * doigts[1].j[1].distanceTo(doigts[1].j[0])).addScaledVector(s.dedans.clone().normalize(), r + doigts[2].r[0] * 0.95).sub(s.paume); }
  /** Les doigts se ferment sur le fusil, la main étant déjà en place ; l'index va sur la détente si `detente`. `cle` : la prise ne change que quand elle change. */
  protected doigtsFusil(b: Membre, main: { p: V; q: THREE.Quaternion }, arme: THREE.Object3D, detente: boolean, cle: string, tire = 0): Position {
    const v_ = arme.quaternion.clone().invert().multiply(main.q), nom = `${b.s.epaule.x.toFixed(2)},${b.s.epaule.z.toFixed(2)},${cle},${v_.toArray().map(x => x.toFixed(1)).join()}`; let d = this.surFusil.get(nom);
    if (!d) {
      const inverse = main.q.clone().invert(), ici = (x: number, y: number): V => vec(x, y, 0).applyQuaternion(arme.quaternion).add(arme.position).sub(main.p).applyQuaternion(inverse).add(b.s.paume);
      const geant = b.s.paume.y < 0.1; d = b.doigte.serrer(FUSIL.map(([x0, y0, x1, y1, r]) => ({ a: ici(x0, y0), b: ici(x1, y1), r })), geant ? 1.35 : 0.85); if (geant) d.splice(0, 4, 2.4, 0.2, 0.3, 0.3); if (detente) d = b.doigte.toucher(1, d, ici(-0.020, -0.038)); this.surFusil.set(nom, d);
    }
    if (!tire || !detente) return d;
    const x = [...d]; x[5] += 0.35 * tire; x[6] += 0.25 * tire; return x;
  }

  /** Nos deux mains sur le fusil, tant qu'on ne le lâche pas : la droite à la détente, la gauche sous le canon. La droite le prend seule, la gauche ne la rejoint qu'une fois le fusil levé. Quand il se retourne vers nous, elles passent par-dessous. */
  protected prendreFusil(nous: Nous, arme: THREE.Object3D, leve: () => number, recul: () => number): void {
    nous.bras.forEach((b, i) => {
      const droite = i === 0, s = droite ? 1 : -1;
      b.vers(() => {
        const dir = (x: number, y: number, z: number): V => vec(x, y, z).applyQuaternion(arme.quaternion), l = Math.min(1, leve() * 1.4), v_ = nous.visage(), axe = dir(1, 0, 0);
        const avant = v_.avant.clone().setY(0).normalize(), vers = avant.clone().addScaledVector(axe, -0.7 * avant.dot(axe)), tourne = THREE.MathUtils.smoothstep(-axe.dot(avant), 0.1, 0.8), x = (droite ? -0.09 - 0.08 * l : 0.10) + (droite ? 0.15 : 0.12) * tourne;
        // posé, on l'attrape par-dessus ; levé, la gauche passe dessous et la droite serre par le côté
        const q = b.orienter(vers, dir(0, -1, 0)).slerp(droite ? b.orienter(axe.clone().add(vec(0, 0.25, 0)), dir(0, 0, -1)) : b.orienter(axe.clone().multiplyScalar(0.55).add(dir(0, 0, 0.8)), dir(0, 1, 0)), l);
        const p = vec(x, 0.035, 0).lerp(droite ? vec(x, -0.02, 0.030) : vec(x, -0.040, 0), l).applyQuaternion(arme.quaternion).add(arme.position);
        if (tourne > 0) {
          const g = vec(x, -0.012, 0).applyQuaternion(arme.quaternion).add(arme.position), epaule = nous.corps.localToWorld(b.s.epaule.clone()), f = g.clone().sub(epaule).normalize().addScaledVector(v_.droite, -0.75 * s), n = axe.clone().cross(f).normalize(); if (n.y < 0) n.negate();
          q.slerp(b.orienter(f.addScaledVector(n, -f.dot(n)).normalize(), n), tourne); p.lerp(g.addScaledVector(n, -0.032), tourne);
        }
        const vient = droite ? 1 : THREE.MathUtils.smoothstep(leve(), 0.35, 0.95);
        if (vient < 1) { p.lerp(nous.repos(b), 1 - vient); q.slerp(nous.corps.quaternion, 1 - vient); if (vient < 0.6) return { p, q, plie: 0.25 }; }
        return { p, q, plie: 0.9, d: this.doigtsFusil(b, { p, q }, arme, droite, `nous${l.toFixed(1)},${tourne.toFixed(1)}`, Math.min(1, recul() * 1.5)) };
      }, 0.34 + 0.06 * i, 0.05);
    });
  }
  protected lacherFusil(nous: Nous): void { for (const b of nous.bras) if (b.occupee) b.vers(null, 0.4, 0.03); }

  // ---------- le revolver
  /**
   * `a` prend son revolver, posé sur le côté, et se met le canon sur la tempe. `tension` se joue canon en place ; elle rend vrai si le coup part.
   * Le canon de `m` va vers les x, la crosse vers le joueur, et `centre` est la hauteur de l'axe au-dessus de la table.
   */
  async seViser(a: Acteur, m: Morceau, centre: number, tension: () => Promise<boolean>): Promise<void> {
    const { regie } = this, b = this.mainPour(a, m.o.position), v0 = a.visage(), s = this.cotede(a, b), e = m.o.scale.x, chez: Lieu = { p: m.o.position.clone(), q: m.o.quaternion.clone() };
    const crosse = (l: Lieu): Baton => ({ a: vec(-0.050, centre, 0.012).multiplyScalar(e).applyQuaternion(l.q).add(l.p), b: vec(-0.098, centre, 0.106).multiplyScalar(e).applyQuaternion(l.q).add(l.p), r: 0.0175 * e });
    const lieu = (): Lieu => {
      const v_ = a.visage(), cote = v_.droite.clone().multiplyScalar(s), canon = a.moi ? v_.avant.clone().negate().addScaledVector(cote, -0.34).addScaledVector(v_.haut, 0.36).normalize() : cote.clone().negate().addScaledVector(v_.avant, -0.30).addScaledVector(v_.haut, 0.65).normalize(); // d'un peu plus bas, dans le prolongement de l'avant-bras
      const haut = v_.haut.clone().addScaledVector(canon, -v_.haut.dot(canon)).normalize(), z = haut.clone().negate(), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(canon, z.clone().cross(canon), z));
      const bouche = v_.oeil.clone().addScaledVector(cote, a.moi ? 0.055 : v_.oreille + 0.012).addScaledVector(v_.avant, a.moi ? 0.36 : a.geant ? -0.02 : -0.09).addScaledVector(v_.haut, a.moi ? -0.045 : 0.01);
      return { q, p: bouche.sub(vec(0.172, centre, -0.014).multiplyScalar(e).applyQuaternion(q)) };
    };
    // la prise est choisie canon en place : la paume contre la crosse, l'index sur la détente
    const l = lieu(), c = crosse(l), dir = vec(1, 0, 0).applyQuaternion(l.q), haut = vec(0, 0, -1).applyQuaternion(l.q), dehors = dir.clone().cross(haut).multiplyScalar(s), milieu = c.a.clone().lerp(c.b, 0.42);
    const main = this.empoigner(b, milieu, dehors.negate().addScaledVector(dir, 0.35), c.b.clone().sub(c.a), dir, [c], { libre: 0.95, bout: a.geant }), inverse = main.q.clone().invert();
    main.d = b.doigte.toucher(1, main.d, vec(0.004, centre, 0.042).multiplyScalar(e).applyQuaternion(l.q).add(l.p).sub(main.p).applyQuaternion(inverse).add(b.s.paume)); const t = this.tenue(l, main);
    // il le ramasse par-dessus, puis le retourne dans sa main en le levant
    const pose = crosse(chez), avant = v0.avant.clone().setY(0).normalize(), prise = this.empoigner(b, pose.a.clone().lerp(pose.b, 0.5), vec(0, -1, 0), pose.b.clone().sub(pose.a), avant, [pose], { mur: TABLE, bout: true });
    b.vers(() => prise, 0.45, 0.07); await regie.attendre(0.5); son.metal(); this.suivre(m, b.ici);
    b.vers(() => this.portant(t, lieu()), 0.95, 0.03); await this.recaler(m, b.ici, t.ecart, t.tour, 0.8); await regie.attendre(0.2);
    if (await tension()) { let k = 0; const recul = (): Lieu => { const x = lieu(); x.p.addScaledVector(vec(1, 0, 0).applyQuaternion(x.q), -0.10 * k); return x; }; b.vers(() => this.portant(t, recul()), 0.05, 0); await regie.animer(0.35, x => { k = Math.sin(Math.PI * Math.min(1, x * 1.6)) * (1 - x); }); }
    const retour = this.tenue(chez, prise); b.vers(() => prise, 0.65, 0.05); await this.recaler(m, b.ici, retour.ecart, retour.tour, 0.65); this.lacher(m); this.placer(m, chez.p); m.o.quaternion.copy(chez.q); son.poser(); b.vers(null, 0.45, 0.05);
  }

  // ---------- se servir d'un objet
  /** Le bout de cigarette qu'on fume : le papier, le filtre, la braise. */
  private cigarette(): Morceau & { braise: THREE.Sprite } {
    const o = new THREE.Group(), papier = new THREE.MeshBasicMaterial({ color: 0x4a4334 }), filtre = new THREE.MeshBasicMaterial({ color: 0x4a2208 }), cendre = new THREE.MeshBasicMaterial({ color: 0x35110a });
    const bout = (y0: number, y1: number, m: THREE.Material): void => { const x = new THREE.Mesh(commune(`cigarette ${y0}`, () => new THREE.CylinderGeometry(0.0042, 0.0042, y1 - y0, 10)), m); x.position.y = (y0 + y1) / 2; o.add(x); };
    bout(0, 0.020, filtre); bout(0.020, 0.070, papier); bout(0.070, 0.075, cendre);
    const braise = this.creerHalo(0xff5a18, 0.02); braise.position.y = 0.075; o.add(braise); const ombre = this.creerOmbre(0.02, 0.02); this.scene.add(o, ombre); return { o, ombre, braise };
  }
  private readonly traces: (Morceau & { fume?: number })[] = [];
  /** Ce qui reste sur la table après usage : on n'en garde que quelques-uns. */
  private laisser(m: Morceau, fume = 0): void { this.traces.push(Object.assign(m, { fume })); if (this.traces.length > 7) this.retirer(this.traces.shift()!); }
  protected nettoyer(): void { this.traces.splice(0).forEach(m => this.retirer(m)); }
  /** Où `a` pose ce dont il n'a plus besoin : un mégot, une canette vide, le reste. */
  protected coin(a: Acteur, _nom: Objet, n: number): V { const p = a.bras.reduce((s, b) => s.add(a.repos(b)), vec(0, 0, 0)).divideScalar(a.bras.length); return p.add(vec(0.2 * ((n % 3) - 1), 0, 0)).setY(0); }
  private usages = 0;
  /** Où tenir une petite chose pour qu'on la voie à travers notre loupe. */
  protected readonly sousLaLoupe = vec(0, 0.5, 0.82);
  /** Vrai si la main la plus proche de `p` doit servir. */
  mainPour(a: Acteur, p: V): Membre { return a.bras.reduce((x, y) => (a.repos(y).distanceToSquared(p) < a.repos(x).distanceToSquared(p) ? y : x)); }
  private cotede(a: Acteur, b: Membre): number { const { droite } = a.visage(), m = a.bras.reduce((s, x) => s.add(a.repos(x)), vec(0, 0, 0)).divideScalar(a.bras.length); return a.repos(b).sub(m).dot(droite) >= 0 ? 1 : -1; }

  /**
   * `a` se sert de l'objet `m`, déjà choisi. `pendant` joue l'effet au moment où le geste est en place.
   * `etabli` : le fusil, quand l'objet sert à le modifier.
   */
  protected async servir(a: Acteur, m: Morceau, nom: Objet, pendant: () => Promise<void>, etabli?: () => { canon: V; axe: V; crosse: V; corps: V }): Promise<void> {
    const { regie } = this, taille = m.o.scale.x, loin = a.visage();
    // la scie coupe le bout du canon : si elle est de l'autre côté, il la fait d'abord passer d'une main à l'autre
    const pres = this.mainPour(a, m.o.position), b = nom === 'scie' ? this.mainPour(a, etabli!().canon) : pres, autre = a.bras.find(x => x !== b)!, s = this.cotede(a, b), face = loin.avant.clone().setY(0).normalize(), vers = m.o.position.clone().sub(loin.cou).setY(0).normalize().add(face).normalize();
    this.noter(m, '');
    if (pres !== b) { const milieu = a.bras.reduce((x, y) => x.add(a.repos(y)), vec(0, 0, 0)).divideScalar(2).lerp(etabli!().canon, 0.3).setY(0.002); await this.cueillir(pres, m, nom, vers, 0.34); const { p, q, d } = pres.ici, haut = p.y - m.o.position.y, ecart = m.o.position.clone().sub(p).setY(0), ou = milieu.clone().sub(ecart).setY(haut); pres.vers(() => ({ p: ou, q, plie: 0.5, d }), 0.34, 0.06); await regie.attendre(0.35); this.lacher(m); this.placer(m, milieu); pres.vers(null, 0.4, 0.05); }
    await this.cueillir(b, m, nom, vers, a.moi ? 0.36 : 0.44);
    const dehors = (): V => a.visage().droite.clone().multiplyScalar(s), orienter = (x: V, y: V): THREE.Quaternion => { const h = y.clone().normalize(), u = x.clone().addScaledVector(h, -x.dot(h)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(u, h, u.clone().cross(h))); };
    /** Va tenir l'objet en `lieu`, qui peut bouger ensuite. La prise est choisie une fois, dans la position de départ. */
    const tenir = async (lieu: () => Lieu, n: V, axe: V, f: V, duree: number, o: { mur?: { p: V; n: V }; bout?: boolean; libre?: number } = {}): Promise<Tenue> => {
      const l = lieu(), formes = this.formesDe(nom, l, taille), c = formes.reduce((x, y) => x.add(y.a).add(y.b), vec(0, 0, 0)).divideScalar(formes.length * 2), tn = this.tenue(l, this.empoigner(b, c, n, axe, f, formes, { bout: a.geant, ...o }));
      b.vers(() => this.portant(tn, lieu()), duree, 0.05); await this.caler(m, b, tn, duree); return tn;
    };
    const reposer = async (ou: V, tour: number, couche = false): Promise<void> => {      // il pose l'objet et le lâche
      const l: Lieu = { p: ou, q: new THREE.Quaternion().setFromAxisAngle(HAUT, tour) }; if (couche) l.q.multiply(new THREE.Quaternion().setFromAxisAngle(vec(1, 0, 0), Math.PI / 2));
      const formes = this.formesDe(nom, l, taille), c = formes.reduce((x, y) => x.add(y.a).add(y.b), vec(0, 0, 0)).divideScalar(formes.length * 2), tn = this.tenue(l, this.empoigner(b, c, vec(0, -1, 0), face.clone().cross(HAUT), face, formes, { mur: TABLE, bout: true }));
      b.vers(() => this.portant(tn, l), 0.45, 0.04); await this.caler(m, b, tn, 0.45); this.lacher(m); this.placer(m, ou); m.o.quaternion.copy(l.q); son.poser();
    };
    const pencher = (de: number, a_: number, duree: number, f: (k: number) => void): Promise<void> => regie.animer(duree, k => { const x = k * k * (3 - 2 * k); f(de + (a_ - de) * x); });

    switch (nom) {
      case 'biere': case 'pilules': {
        const h = (nom === 'biere' ? 0.113 : 0.078) * taille, plein = nom === 'biere' ? 1.75 : 2.0; let k = 0;
        const lieu = (): Lieu => { const v_ = a.visage(), w = 0.15 + k * plein, haut = v_.haut.clone().multiplyScalar(Math.cos(w)).addScaledVector(v_.avant, -Math.sin(w)); return { q: orienter(v_.droite, haut), p: v_.bouche.clone().addScaledVector(v_.avant, 0.012).addScaledVector(haut, -h) }; };
        const v0 = a.visage(); await tenir(lieu, dehors().negate().addScaledVector(v0.avant, a.geant ? -0.9 : 0), v0.haut, a.geant ? dehors().negate() : v0.avant, 0.5);
        if (nom === 'pilules') { for (let i = 0; i < 2; i++) son.dent(); }
        const boit = pencher(0, 1, 0.45, x => { k = x; a.renverser(x); }).then(() => regie.animer(0.8, x => { k = 1 + 0.10 * Math.sin(x * 22); }));
        await Promise.all([boit, pendant()]);
        await pencher(1, 0, 0.32, x => { k = x; a.renverser(x); });
        const ou = this.coin(a, nom, this.usages++); await reposer(nom === 'biere' ? ou.clone().setY(0.032 * taille) : ou, this.usages * 1.3, nom === 'biere'); this.laisser(m); break;
      }
      case 'cigarettes': {
        const c = this.cigarette(), paquet = m.o.position.clone(); this.lacher(m); c.o.position.copy(paquet).y += 0.03; let recul = 0;
        // la cigarette passe entre l'index et le majeur ; le paquet reste où il est, puis disparaît sous la table
        const { doigte } = b, d: Position = [0.35, 0.1, 0.35, 0.3, 0.30, 0.35, 0.25, 0.42, 0.35, 0.25, 0.95, 1.0, 0.6, 1.1, 1.1, 0.6], [p1, p2] = [doigte.points(1, d), doigte.points(2, d)], entre = p1[1].clone().lerp(p1[2], 0.7).add(p2[1].clone().lerp(p2[2], 0.6)).divideScalar(2);
        const lieu = (): Lieu => { const v_ = a.visage(), dir = v_.avant.clone().addScaledVector(v_.haut, -0.12 + 0.3 * recul).addScaledVector(v_.droite, 0.25 * s).normalize(); return { q: orienter(v_.droite, dir), p: v_.bouche.clone().addScaledVector(v_.avant, 0.004 + 0.16 * recul).addScaledVector(v_.haut, -0.13 * recul).addScaledVector(v_.droite, s * 0.12 * recul) }; };
        const main = (): Prise => { const l = lieu(), dir = vec(0, 1, 0).applyQuaternion(l.q), v_ = a.visage(), f = v_.haut.clone().multiplyScalar(0.75).addScaledVector(v_.droite, -s * 0.8); f.addScaledVector(dir, -f.dot(dir)); const q = b.orienter(f, dir.clone().negate()); return { p: l.p.clone().addScaledVector(dir, 0.026).sub(entre.clone().sub(b.s.paume).applyQuaternion(q)), q, plie: 0.5, d }; };
        const vis = main(), l0 = lieu(), inverse = vis.q.clone().invert(), ecart = l0.p.clone().sub(vis.p).applyQuaternion(inverse), tour = inverse.multiply(l0.q);
        this.suivre(c, b.ici); b.vers(main, 0.6, 0.06); void this.recaler(c, b.ici, ecart, tour, 0.4); void this.mettreDeCote(m, paquet.clone().addScaledVector(vers, -0.55).setY(-0.10)); await regie.attendre(0.55);
        c.braise.material.color.set(0xffa040); void regie.animer(0.55, x => { c.braise.scale.setScalar(0.03 + 0.26 * Math.sin(Math.PI * Math.min(1, x * 1.15)) * (0.8 + 0.2 * Math.sin(x * 60))); }).then(() => c.braise.material.color.set(0xff5a18));
        const effet = pendant(); await regie.attendre(0.55);
        await regie.animer(0.6, x => { c.braise.scale.setScalar(0.03 + 0.055 * Math.sin(Math.PI * x)); });             // il tire dessus
        void pencher(0, 1, 0.45, x => { recul = x; a.renverser(0.45 * x); });
        await regie.attendre(0.3); const { p, vers: ou } = a.souffle?.() ?? { p: a.visage().bouche.clone(), vers: a.visage().avant.clone().addScaledVector(HAUT, a.moi ? 0.05 : 0.35) };
        await regie.animer(0.7, () => { if (Math.random() < 0.55) this.particule(p.clone().addScaledVector(ou, 0.02), ou.clone().multiplyScalar(0.45 + Math.random() * 0.35).add(vec((Math.random() - 0.5) * 0.12, Math.random() * 0.08, (Math.random() - 0.5) * 0.12)), false); });
        await effet; a.renverser(0);
        const fin = this.coin(a, nom, this.usages++).setY(0.0045), couchee: Lieu = { p: fin, q: orienter(HAUT, vec(Math.cos(this.usages * 2.3), 0.03, Math.sin(this.usages * 2.3))) }, tn: Tenue = { ecart, tour, d }, poser = this.portant(tn, couchee); if (poser.p.y < 0.05) poser.p.y = 0.05;
        const dessus = this.empoigner(b, fin, vec(0, -1, 0), vec(0, 1, 0).applyQuaternion(couchee.q), vers, [{ a: fin.clone(), b: fin.clone().add(vec(0.05, 0, 0)), r: 0.0042 }], { pince: true }), t2 = this.tenue(couchee, dessus);
        b.vers(() => dessus, 0.45, 0.04); await this.recaler(c, b.ici, t2.ecart, t2.tour, 0.45); this.lacher(c); c.o.position.copy(fin); c.o.quaternion.copy(couchee.q); c.braise.scale.setScalar(0.03); this.laisser(c, 26); break;
      }
      case 'telephone': {
        const lieu = (): Lieu => { const v_ = a.visage(), d_ = v_.droite.clone().multiplyScalar(s), bas = v_.haut.clone().multiplyScalar(-0.90).addScaledVector(v_.avant, 0.42).normalize(), y = d_.clone().negate(), x = y.clone().cross(bas); return { q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, bas)), p: v_.oeil.clone().addScaledVector(d_, v_.oreille + 0.030 * taille).addScaledVector(v_.avant, a.geant ? 0.10 : a.moi ? 0.30 : -0.07).addScaledVector(v_.haut, -0.03).addScaledVector(bas, 0.045 * taille) }; };
        const v0 = a.visage(); await tenir(lieu, dehors().negate(), v0.avant.clone().addScaledVector(v0.haut, 0.35), v0.haut, 0.55, { bout: false, libre: 0.5, mur: { p: lieu().p.clone().addScaledVector(dehors(), -0.012), n: dehors() } });
        await pendant(); await reposer(this.coin(a, nom, this.usages++), this.usages * 0.7); await this.mettreDeCote(m, m.o.position.clone().addScaledVector(vers, -0.4).setY(-0.1)); break;
      }
      case 'loupe': {
        const lieu = (): Lieu => {
          const v_ = a.visage(), cible = etabli?.().corps ?? v_.oeil.clone().add(v_.avant), droit = cible.clone().sub(v_.oeil).normalize(), regard = a.geant ? droit.multiplyScalar(0.18).add(v_.avant).normalize() : droit, y = regard.clone().negate(), bas = v_.haut.clone().multiplyScalar(-0.85).addScaledVector(v_.droite, -0.45 * s); bas.addScaledVector(y, -bas.dot(y)).normalize();
          // le manche part en (-1, 0, 1) dans l'objet posé
          const q = orienter(bas.clone().sub(y.clone().cross(bas)).multiplyScalar(-1), y), verre = vec(0.018, 0.010, -0.018).multiplyScalar(taille).applyQuaternion(q);
          // devant un seul œil, et au-dessus du nez : les masques en ont parfois un long
          const devant = v_.oeil.clone().addScaledVector(regard, a.moi ? 0.30 : a.geant ? 0.27 : 0.085).addScaledVector(v_.droite, a.moi ? 0.09 * s : a.geant ? 0 : 0.034 * s).addScaledVector(v_.haut, a.moi ? -0.05 : a.geant ? 0 : 0.022);
          if (a.moi) this.sousLaLoupe.copy(v_.oeil).addScaledVector(devant.clone().sub(v_.oeil), 1.5);
          return { q, p: devant.sub(verre) };
        };
        const v0 = a.visage(), l = lieu(), manche = vec(-1, 0, 1).normalize().applyQuaternion(l.q); await tenir(lieu, v0.avant.clone().multiplyScalar(a.moi ? 1 : -1), manche, dehors().negate(), 0.55, { libre: 0.7 });
        await pendant(); await this.escamoter(a, b, m, vers); break;
      }
      case 'adrenaline': {
        const aiguille = vec(0.8, 0, -0.6), bout = vec(-0.055 + 1.45 * 0.080, 0.0125, 0.040 - 1.45 * 0.060).multiplyScalar(taille), v0 = a.visage(); let k = 0;
        if (a.moi) { const q = autre.orienter(v0.avant.clone().addScaledVector(v0.droite, 1.5 * s).setY(0.05), vec(0, 1, 0.1)), p = v0.oeil.clone().addScaledVector(v0.avant, 0.66).addScaledVector(v0.haut, -0.20).addScaledVector(v0.droite, 0.10 * s); autre.vers(() => ({ p, q, plie: 0.5 }), 0.5, 0.05); }
        const lieu = (): Lieu => {
          const v_ = a.visage(), veine = autre.poignetDe(autre.ici).addScaledVector(v_.avant, a.geant ? 0.02 : -0.07).add(vec(0, a.geant ? 0.04 : 0.026, 0)), dir = vec(0, -0.85, 0).addScaledVector(v_.droite, -0.45 * s).addScaledVector(v_.avant, -0.25).normalize();
          const q = new THREE.Quaternion().setFromUnitVectors(aiguille, dir); return { q, p: veine.clone().addScaledVector(dir, 0.012 - 0.09 * (1 - k)).sub(bout.clone().applyQuaternion(q)) };
        };
        const l = lieu(); await tenir(lieu, v0.avant.clone().addScaledVector(v0.droite, -0.4 * s), aiguille.clone().applyQuaternion(l.q), v0.droite.clone().multiplyScalar(-s), 0.5);
        await regie.animer(0.12, x => { k = x * x; }); const effet = pendant(); a.renverser(0.6); void regie.attendre(0.25).then(() => a.renverser(0.15)); await effet; await regie.animer(0.2, x => { k = 1 - x; }); a.renverser(0);
        if (a.moi) autre.vers(null, 0.5); await reposer(this.coin(a, nom, this.usages++), this.usages * 1.1); this.laisser(m); break;
      }
      case 'scie': {
        const g = etabli!(), avant = a.visage().avant.clone().setY(0).normalize(), sens = avant.clone().addScaledVector(g.axe, -avant.dot(g.axe)).normalize(); let va = 0, bas = 0;
        const lieu = (): Lieu => { const x = sens.clone().negate(), y = x.clone().cross(vec(0, 1, 0)), z = x.clone().cross(y), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); return { q, p: g.canon.clone().add(vec(0, 0.030 - 0.030 * bas, 0)).addScaledVector(sens, va).sub(vec(-0.015, 0.009, 0).multiplyScalar(taille).applyQuaternion(q)) }; };
        // l'autre main cale le fusil
        { const cale = this.empoigner(autre, g.crosse, vec(0, -1, 0), g.axe, avant, [{ a: g.crosse.clone().addScaledVector(g.axe, -0.08), b: g.crosse.clone().addScaledVector(g.axe, 0.08), r: 0.022 }], { mur: TABLE }); autre.vers(() => cale, 0.5, 0.06); }
        await tenir(lieu, a.geant ? vec(0, -1, 0) : dehors().negate(), a.geant ? g.axe : vec(0, 1, 0), avant, 0.5);
        const effet = pendant(); await regie.animer(1, x => { va = Math.sin(x * 34) * 0.045 * Math.sin(Math.PI * Math.min(1, x * 1.02)); bas = x; if (Math.random() < 0.25) this.etincelle(g.canon); }); va = 0; await effet;
        autre.vers(null, 0.45); await this.escamoter(a, b, m, vers); break;
      }
      case 'inverseur': {
        const g = etabli!(), p = g.corps.clone().addScaledVector(vers, -0.17).setY(0); await reposer(p, m.o.rotation.y);
        const levier = vec(0.002, 0.064, 0.026).multiplyScalar(taille).applyQuaternion(m.o.quaternion).add(m.o.position), bout = b.doigte.points(1, POINTER)[3]; let k = 0;
        const v0 = a.visage(), f = v0.avant.clone().setY(0).normalize().multiplyScalar(0.72).add(vec(0, -0.70, 0)), n = v0.avant.clone().setY(0).normalize().multiplyScalar(-0.70).add(vec(0, -0.72, 0)), cote_ = v0.droite.clone().multiplyScalar(-s), q = a.moi ? b.orienter(v0.avant.clone().setY(0).normalize().multiplyScalar(0.45).addScaledVector(cote_, 0.75).add(vec(0, -0.5, 0)), vec(0, -0.8, 0).addScaledVector(cote_, -0.4).addScaledVector(v0.avant, 0.3)) : b.orienter(f, n);
        const pointer = (): Prise => ({ q, plie: 0.5, d: POINTER, p: levier.clone().add(vec(0, 0.035 * (1 - k), 0)).sub(bout.clone().sub(b.s.paume).applyQuaternion(q)) });
        b.vers(pointer, 0.35, 0.03); await regie.attendre(0.36); await regie.animer(0.10, x => { k = x; }); const effet = pendant(); void regie.attendre(0.45).then(() => regie.animer(0.2, x => { k = 1 - x; })); await effet;
        await this.cueillir(b, m, nom, vers, 0.3); await this.escamoter(a, b, m, vers); break;
      }
      case 'menottes': await pendant(); break;
    }
    if (b.occupee) b.vers(null, 0.45, 0.04); if (autre.occupee && nom !== 'menottes') autre.vers(null, 0.45);
  }
  /** Une étincelle de limaille. */
  private etincelle(p: V): void { const h = this.creerHalo(0xffb060, 0.02), vit = vec((Math.random() - 0.5) * 0.8, 0.5 + Math.random() * 0.4, (Math.random() - 0.5) * 0.8), o = p.clone(); void this.regie.animer(0.28, k => { h.position.copy(o).addScaledVector(vit, k * 0.28); h.position.y -= 0.35 * k * k; h.material.opacity = 1 - k; }).then(() => h.removeFromParent()); }
  /** Il range l'objet sous la table. */
  private async escamoter(a: Acteur, b: Membre, m: Morceau, vers: V): Promise<void> {
    const p = a.repos(b).addScaledVector(vers, a.moi ? -0.10 : -0.20).setY(a.moi ? 0.2 : -0.12), q = b.ici.q.clone(), d = b.ici.d; b.vers(() => ({ p, q, plie: 0.5, d }), 0.42, 0.03);
    await this.regie.attendre(0.40); this.retirer(m);
  }

  protected override animerPieces(dt: number): void {
    super.animerPieces(dt);
    for (const m of this.traces) if (m.fume) { m.fume = Math.max(0, m.fume - dt); if (Math.random() < dt * 2.2) this.volute(m.o.localToWorld(vec(0, 0.076, 0))); if (!m.fume) m.o.children.forEach(x => { if (x instanceof THREE.Sprite) x.visible = false; }); }
  }
}
