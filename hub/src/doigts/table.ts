// La table de Cinq Doigts : ce qu'on voit et ce qui bouge. Aucune règle ici.
import * as THREE from 'three';
import { v, vaciller, type P3 } from '../cuisson';
import { MOBILES, Plateau, type Morceau, type PlanCommun } from '../plateau';
import type { Acteur } from '../gestes';
import type { Membre } from '../membres';
import { son } from '../son';
import { Ardoise, DE, fabriquerDe, facesDeDe } from './pieces';
import { compter, DOIGTS, type Camp } from './regles';

export interface PlanDoigts extends PlanCommun {
  /** Place, rayon et hauteur du gobelet. */
  gobelet: [number, number, number, number]; doigt: [number, number]; hachoir: [number, number]; sonnette: [number, number];
  ardoise: number[][]; bougies: P3[]; feu: P3; vues: Record<'jeu' | 'assis', [P3, P3]>;
}

const FIXES = ['plateau', 'table', 'fondS', 'coteG', 'coteD', 'salle', 'corps'];
const GROUPES = [...FIXES, ...MOBILES, 'gobelet', 'doigt', 'hachoir'];
const CAMPS: Camp[] = ['joueur', 'croupier'];
const CENTRE: Record<Camp, [number, number]> = { joueur: [-0.05, -0.38], croupier: [0, 0.14] };
const COTE: Record<Camp, [number, number]> = { joueur: [-0.34, -0.16], croupier: [0.29, 0.10] };
interface Os extends Morceau { valeur: number }

export class Table extends Plateau<PlanDoigts> {
  ardoise!: Ardoise;
  private readonly gobelets = {} as Record<Camp, Morceau>;
  private readonly des: Record<Camp, Os[]> = { joueur: [], croupier: [] };
  private readonly doigts: Record<Camp, Morceau[]> = { joueur: [], croupier: [] };
  private readonly faces = facesDeDe();
  readonly hachoir = new THREE.Group();
  private readonly flammes: { s: THREE.Sprite; f: number; t: number }[] = [];

  async charger(reduit: boolean, avance: (k: number) => void): Promise<void> {
    await this.preparer('doigts', GROUPES, FIXES, reduit, avance);
    const { gobelet, hachoir, bougies, feu, ardoise } = this.plan;
    this.halo.material.color.set(0xffa850);
    for (const c of CAMPS) { this.gobelets[c] = this.morceau('gobelet', [gobelet[0], gobelet[1]], gobelet[2] * 2.5); this.placer(this.gobelets[c], v(...CENTRE[c], 0)); }
    for (const n of ['gobelet', 'doigt']) this.objets[n].removeFromParent();
    this.grouper(this.hachoir, v(...hachoir, 0.05), this.objets['hachoir']); this.hachoir.add(this.creerOmbre(0.26, 0.05, -0.05)); this.scene.add(this.hachoir);
    for (const [x, y, z] of bougies) this.flamme([x, y, z + 0.022], 0.075, 1);
    this.flamme([feu[0], feu[1] - 0.05, feu[2]], 1.25, 0.32);
    this.ardoise = new Ardoise(ardoise); this.scene.add(this.ardoise.mesh); await this.monterMains();
  }
  private flamme(p: P3, t: number, f: number): void { const s = this.creerHalo(0xff8a2a, t); s.position.copy(v(...p)); this.flammes.push({ s, f, t }); }

  // ---------- dés
  private creerDe(valeur: number): Os {
    const o = fabriquerDe(this.faces, valeur);
    const ombre = this.creerOmbre(DE * 1.35, DE * 1.35); this.scene.add(o, ombre);
    return { o, ombre, valeur };
  }
  private placeDe(c: Camp, i: number, n: number): THREE.Vector3 { return v(CENTRE[c][0] + (i - (n - 1) / 2) * (DE + 0.026), CENTRE[c][1], DE / 2 + 0.001); }
  /** Les deux gobelets secouent leurs dés ; celui du joueur se lève. */
  async lancer(valeurs: Record<Camp, readonly number[]>): Promise<void> {
    for (const c of CAMPS) this.des[c].splice(0).forEach(m => this.retirer(m));
    await Promise.all(CAMPS.map(c => this.voler(this.gobelets[c], v(...CENTRE[c], 0), 0.42, 0.10, 0, false)));
    son.gobelet();
    await this.regie.animer(1.05, k => { for (const [j, c] of CAMPS.entries()) { const g = this.gobelets[c].o, a = Math.sin(Math.PI * k); g.rotation.z = Math.sin(k * 44 + j) * 0.16 * a; g.position.x = CENTRE[c][0] + Math.sin(k * 38 + j * 2) * 0.035 * a; g.position.y = Math.abs(Math.sin(k * 30)) * 0.02 * a; } });
    son.poser();
    for (const c of CAMPS) valeurs[c].forEach((x, i) => { const m = this.creerDe(x); this.placer(m, v(CENTRE[c][0] + (i - (valeurs[c].length - 1) / 2) * 0.022, CENTRE[c][1], DE / 2)); m.o.visible = m.ombre.visible = false; this.des[c].push(m); });
  }
  async decouvrir(c: Camp): Promise<void> {
    const l = this.des[c]; for (const m of l) m.o.visible = m.ombre.visible = true;
    son.de();
    await Promise.all([this.voler(this.gobelets[c], v(...COTE[c], 0), 0.55, 0.16, 0, false), ...l.map((m, i) => this.voler(m, this.placeDe(c, i, l.length), 0.35, 0.01, (Math.random() - 0.5) * 0.3))]);
  }
  /** Les bons dés sautent un par un. */
  async compter(face: number, un: (n: number) => void): Promise<void> {
    let n = 0;
    for (const c of ['croupier', 'joueur'] as const) for (const m of this.des[c]) {
      if (!compter([m.valeur], face)) continue;
      un(++n); son.de(); await this.voler(m, m.o.position.clone(), 0.26, 0.05); await this.regie.attendre(0.14);
      m.o.children[0].position.y = 0.012;
    }
  }

  // ---------- doigts
  private placeDoigt(c: Camp, i: number): THREE.Vector3 { return c === 'joueur' ? v(-0.68 + i * 0.072, -0.36 + Math.sin(i * 1.3) * 0.012, 0) : v(-0.62 + i * 0.066, 0.12 + Math.sin(i * 1.7) * 0.01, 0); }
  private creerDoigt(c: Camp, i: number): Morceau { const m = this.morceau('doigt', this.plan.doigt, 0.035, 0.095); m.o.rotation.y = (i - 2) * -0.10 + (c === 'joueur' ? 0 : Math.PI); return m; }
  /** La main sur laquelle le hachoir tombe : toujours la même. */
  private condamnee(c: Camp): { a: Acteur; b: Membre } { const a: Acteur = c === 'joueur' ? this.nous! : this; return { a, b: c === 'joueur' ? a.bras[1] : this.mainPour(a, this.placeDoigt(c, 2)) }; }
  private mutiler(c: Camp): void { this.condamnee(c).b.doigte.perdus = Math.max(0, DOIGTS - this.doigts[c].length); }
  poserDoigts(n: Record<Camp, number>): void {
    for (const c of CAMPS) { this.doigts[c].splice(0).forEach(m => this.retirer(m)); for (let i = 0; i < n[c]; i++) { const m = this.creerDoigt(c, i); this.placer(m, this.placeDoigt(c, i)); this.doigts[c].push(m); } this.mutiler(c); }
  }
  /** Le hachoir se décolle du billot, tombe, et revient. */
  async couper(c: Camp, choc: () => void): Promise<void> {
    const m = this.doigts[c].pop();
    if (!m) return;
    const h = this.hachoir, base = h.position.clone(), r = h.rotation.y, but = m.o.position.clone().add(v(0, 0, 0.055)), haut = but.clone().add(v(0, 0, 0.30)), ombre = h.getObjectByName('ombre')!, { a, b } = this.condamnee(c);
    this.offrir(a, b, m.o.position.clone().setY(0)); void this.regie.attendre(0.4).then(() => { m.o.visible = m.ombre.visible = false; });
    son.metal(); ombre.visible = false;
    await this.regie.animer(0.7, k => { const s = k * k * (3 - 2 * k); h.position.lerpVectors(base, haut, s); h.position.y += Math.sin(Math.PI * s) * 0.10; h.rotation.y = r - 0.35 * s; h.rotation.z = 0.25 * s; });
    await this.regie.attendre(0.35);
    await this.regie.animer(0.09, k => { h.position.lerpVectors(haut, but, k * k); h.rotation.z = 0.25 * (1 - k); });
    son.hacher(); m.o.visible = true; this.mutiler(c); choc(); void this.regie.attendre(0.45).then(() => b.vers(null, 0.6, 0.05));
    for (let i = 0; i < 12; i++) this.particule(m.o.position, new THREE.Vector3((Math.random() - 0.5) * 0.7, 0.4 + Math.random() * 0.7, (Math.random() - 0.5) * 0.7), true);
    void this.voler(m, m.o.position.clone().add(v((Math.random() - 0.3) * 0.5, c === 'joueur' ? -0.5 : 0.7, -0.1)), 0.6, 0.28, 8).then(() => this.retirer(m));
    await this.regie.animer(0.6, k => { h.rotation.z = 0.05 * Math.exp(-7 * k) * Math.sin(45 * k); });      // la lame vibre dans le bois
    await this.regie.animer(0.7, k => { const s = k * k * (3 - 2 * k); h.position.lerpVectors(but, base, s); h.position.y += Math.sin(Math.PI * s) * 0.22; h.rotation.y = r - 0.35 * (1 - s); });
    son.poser(); ombre.visible = true;
  }
  async recoudre(c: Camp): Promise<void> {
    const i = this.doigts[c].length, m = this.creerDoigt(c, i), fin = this.placeDoigt(c, i);
    m.o.position.copy(fin).y += 0.35; this.doigts[c].push(m); await this.voler(m, fin, 0.45, 0); son.poser(); this.mutiler(c);
  }
  /** Son œil le trahit : trois clignements trop rapides. */
  async trahir(): Promise<void> { for (let i = 0; i < 3; i++) { this.paupiereFermee = 1; await this.regie.attendre(0.07); this.paupiereFermee = 0; await this.regie.attendre(0.09); } }
  positionGobelet(): THREE.Vector3 { return this.gobelets.croupier.o.position; }

  // ---------- à chaque image
  animer(t: number, dt: number): void {
    const l = this.courant.value * vaciller(t, 5, 2.85) * (1 + 0.05 * Math.sin(t * 9.3) * Math.sin(t * 5.1 + 1) + 0.03 * Math.sin(t * 17.7));
    this.eclairer(l, 1); this.animerCommun(t, dt, l, l);
    for (const m of this.faces) if (m) m.color.setRGB(0.10 + 0.46 * l, 0.09 + 0.35 * l, 0.07 + 0.24 * l);
    this.ardoise.eclairer(l);
    for (const [i, { s, f, t: taille }] of this.flammes.entries()) { const k = 1 + 0.10 * Math.sin(t * 11 + i * 2) * Math.sin(t * 6.3 + i); s.material.opacity = f * k; s.scale.setScalar(taille * k); }
  }
}
