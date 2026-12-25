// La table de Chevrotine : ce qu'on voit et ce qui bouge. Aucune règle ici.
import * as THREE from 'three';
import { v, vaciller, type P3 } from '../cuisson';
import { HAUT, MOBILES, Plateau, type Morceau, type PlanCommun } from '../plateau';
import { doux } from '../regie';
import { son } from '../son';
import { PLACES, type Camp, type Cartouche, type Objet } from './regles';
import { Zones } from './zones';

export interface PlanDuel extends PlanCommun {
  slots: Record<Camp, [number, number][]>; objets: Record<Objet, [number, number]>; fusil: P3; canon: [number, number, number];
  cartouches: Record<'cartVive' | 'cartBlanche', [number, number]>; dent: P3; ventilateur: P3; vues: Record<'assis' | 'table' | 'face', [P3, P3]>;
}

const OBJETS: Objet[] = ['loupe', 'cigarettes', 'biere', 'scie', 'menottes', 'telephone', 'inverseur', 'adrenaline', 'pilules'];
const FIXES = ['tapis', 'table', 'fondS', 'coteG', 'coteD', 'salle', 'corps'];
const GROUPES = [...FIXES, 'pales', ...MOBILES, 'fusil', 'canon', 'cartVive', 'cartBlanche', 'dent', ...OBJETS];

export type Pose = 'repos' | 'viseLui' | 'viseMoi' | 'luiVersMoi' | 'luiVersLui' | 'tenu' | 'tenuLui';

/** Où ses deux mains (la droite, puis la gauche) tiennent le fusil, dans le repère du fusil. */
const PRISES: Partial<Record<Pose, [P3, P3]>> = {
  tenuLui: [[0.22, -0.06, 0.03], [-0.17, -0.06, 0.03]], luiVersMoi: [[-0.16, -0.12, 0.05], [-0.34, -0.12, -0.05]], luiVersLui: [[-0.12, -0.06, 0.05], [0.16, -0.06, -0.05]],
};

export class Table extends Plateau<PlanDuel> {
  readonly arme = new THREE.Group();
  private pales!: THREE.Group;
  private readonly dents: Record<Camp, Morceau[]> = { joueur: [], croupier: [] };
  private readonly poses: Record<Camp, (Morceau | null)[]> = { joueur: Array(PLACES).fill(null), croupier: Array(PLACES).fill(null) };
  private readonly menottes: Partial<Record<Camp, Morceau>> = {};
  private cartouches: Morceau[] = [];
  private eclair = 0;
  private flamme!: THREE.Sprite;
  async charger(reduit: boolean, avance: (k: number) => void): Promise<void> {
    await this.preparer('duel', GROUPES, FIXES, reduit, avance);
    const { fusil, ventilateur } = this.plan;
    this.grouper(this.arme, v(...fusil), this.objets['fusil'], this.objets['canon']);
    this.arme.add(this.creerOmbre(0.62, 0.10, -fusil[2]));
    this.scene.add(this.arme); this.appui.p.copy(this.arme.position); this.delimiter(reduit);
    this.grouper(this.pales = new THREE.Group(), v(...ventilateur), this.objets['pales']); this.scene.add(this.pales);

    this.flamme = this.creerHalo(0xffe2a8, 0.01); this.flamme.visible = false;
    for (const nom of ['cartVive', 'cartBlanche', 'dent', ...OBJETS]) this.objets[nom].removeFromParent();
  }

  /** Les cadres existent déjà dans le feutre : on les repasse à la craie, et on brosse les taches qui les brouillent. */
  private delimiter(reduit: boolean): void {
    new Zones(this.mats['tapis'], 0.95, reduit).tracer(p => {
      p.devant(180, 4); p.fond(-0.02, 0.07, 0.72, 0.15);
      (['joueur', 'croupier'] as const).forEach((c, s) => {
        const signe = -1, l = this.plan.slots[c], ys = l.map(q => q[1]), y = (Math.min(...ys) + Math.max(...ys)) / 2, dents = c === 'joueur' ? -0.335 : 0.19;
        p.devant(180, s);
        for (const x of [-0.565, 0.565]) p.fond(x, signe * y, 0.39, 0.37);
        p.fond(0, signe * dents, 0.60, 0.09); p.cadre(0, signe * dents, 0.60, 0.09);
        for (const [x, z] of l) p.cadre(x, signe * z, 0.17, 0.17);
      });
    });
  }

  // ---------- dents (les vies)
  private placeDent(c: Camp, i: number, max: number): THREE.Vector3 { return v((i - (max - 1) / 2) * 0.095, c === 'joueur' ? -0.335 : 0.19, 0); }
  poserDents(max: number): void {
    for (const c of ['joueur', 'croupier'] as const) {
      this.dents[c].splice(0).forEach(m => this.retirer(m));
      for (let i = 0; i < max; i++) {
        const m = this.morceau('dent', [this.plan.dent[0], this.plan.dent[1]], 0.06);
        m.o.rotation.y = i * 1.9 + (c === 'joueur' ? 0 : 2); this.placer(m, this.placeDent(c, i, max)); this.dents[c].push(m);
      }
    }
  }
  async changerDents(c: Camp, vies: number, max: number): Promise<void> {
    const l = this.dents[c], attentes: Promise<void>[] = [];
    while (l.length > vies) {
      const m = l.pop()!; son.dent();
      attentes.push(this.voler(m, m.o.position.clone().add(v((Math.random() - 0.5) * 1.1, c === 'joueur' ? -0.7 : 0.8, 0)), 0.5, 0.35, 9).then(() => this.retirer(m)));
    }
    while (l.length < vies) {
      const m = this.morceau('dent', [this.plan.dent[0], this.plan.dent[1]], 0.06), fin = this.placeDent(c, l.length, max);
      m.o.position.copy(fin).y += 0.35; l.push(m); attentes.push(this.voler(m, fin, 0.35, 0).then(() => son.dent()));
    }
    await Promise.all(attentes);
  }

  // ---------- cartouches
  async montrer(vives: number, blanches: number): Promise<void> {
    const total = vives + blanches;
    for (let i = 0; i < total; i++) {
      const nom = i < vives ? 'cartVive' : 'cartBlanche', m = this.morceau(nom, this.plan.cartouches[nom], 0.035), fin = v((i - (total - 1) / 2) * 0.052, -0.205, 0);
      m.o.position.copy(fin).y += 0.16; this.cartouches.push(m);
      await this.voler(m, fin, 0.13, 0); son.cartouche();
    }
  }
  /** Les cartouches entrent dans le fusil, dans un ordre qu'on ne voit pas. */
  async charger1(): Promise<void> {
    const pile = this.cartouches.splice(0).sort(() => Math.random() - 0.5), entree = this.arme.position.clone().add(new THREE.Vector3(0.02, 0.02, 0));
    for (const m of pile) { await this.voler(m, entree, 0.16, 0.10); this.retirer(m); son.cartouche(); }
  }
  /** La cartouche sort du fusil, la pompe claque. */
  async ejecter(type: Cartouche): Promise<void> {
    const nom = type === 'vive' ? 'cartVive' : 'cartBlanche', m = this.morceau(nom, this.plan.cartouches[nom], 0.04);
    m.o.position.copy(this.arme.position); m.o.rotation.z = 1.2; son.pompe(); son.douille();
    const fin = v(this.arme.position.x + 0.10 + Math.random() * 0.12, -0.20 - Math.random() * 0.05, 0.012);
    await this.voler(m, fin, 0.45, 0.22, 7);
    void this.regie.attendre(1.6).then(() => this.regie.animer(0.4, k => m.o.scale.setScalar(1 - k))).then(() => this.retirer(m));
  }
  /** Montre de près la cartouche engagée, pour le joueur seulement. */
  async reveler(type: Cartouche): Promise<void> {
    const nom = type === 'vive' ? 'cartVive' : 'cartBlanche', m = this.morceau(nom, this.plan.cartouches[nom], 0.04);
    m.o.position.copy(this.arme.position); m.o.rotation.z = 0.5;
    await this.voler(m, v(0.0, -0.82, 0.50), 0.5, 0.1, 2);
    await this.regie.attendre(1.3);
    await this.voler(m, this.arme.position.clone(), 0.35, 0.05); this.retirer(m);
  }

  // ---------- objets
  private placeObjet(c: Camp, i: number): THREE.Vector3 { const [x, y] = this.plan.slots[c][i]; return v(x, y, 0); }
  async donner(c: Camp, objet: Objet, i: number): Promise<void> {
    const m = this.morceau(objet, this.plan.objets[objet], 0.12), fin = this.placeObjet(c, i);
    m.o.rotation.y = c === 'joueur' ? 0 : Math.PI; m.o.position.copy(v(0, 0.45, 0.45)); this.poses[c][i] = m;
    await this.voler(m, fin, 0.34, 0.12); son.poser();
  }
  souleverObjet(c: Camp, i: number, k: number): void { const m = this.poses[c][i]; if (m) this.lever(m, k > 0); }
  /** L'objet quitte sa case et va vers celui qui s'en sert, puis `pendant` joue son effet. */
  async utiliser(proprietaire: Camp, de: Camp, objet: Objet, i: number, pendant: () => Promise<void>): Promise<void> {
    const m = this.poses[proprietaire][i];
    this.poses[proprietaire][i] = null;
    if (!m) { await pendant(); return; }
    if (objet === 'menottes') {
      const cible: Camp = de === 'joueur' ? 'croupier' : 'joueur';
      await this.voler(m, cible === 'croupier' ? v(0.40, 0.40, 0.07) : v(0.0, -0.72, 0.03), 0.5, 0.25, 3); son.verrou();
      this.liberer(cible); this.menottes[cible] = m; await pendant();
      return;
    }
    const main = de === 'joueur' ? v(0.12, -0.80, 0.42) : v(0.10, 0.50, 0.42);
    m.o.rotation.x = 0;
    await this.voler(m, objet === 'scie' || objet === 'inverseur' ? this.arme.position.clone().add(new THREE.Vector3(0.30, 0.05, 0)) : main, 0.45, 0.08);
    let actif = true;
    const base = m.o.position.clone();
    if (objet === 'scie') void this.regie.animer(1.0, k => { if (actif) m.o.position.z = base.z + Math.sin(k * 40) * 0.05 * Math.sin(Math.PI * k); });
    await pendant(); actif = false;
    await this.empocher(m, de === 'croupier');
  }
  liberer(c: Camp): void { const m = this.menottes[c]; if (m) { delete this.menottes[c]; void this.regie.animer(0.2, k => { m.o.scale.setScalar(1 - k); }).then(() => this.retirer(m)); } }
  vider(): void {
    for (const c of ['joueur', 'croupier'] as const) { this.poses[c].forEach((m, i) => { if (m) this.retirer(m); this.poses[c][i] = null; }); this.liberer(c); }
    this.cartouches.splice(0).forEach(m => this.retirer(m)); this.scier(false);
  }

  // ---------- fusil
  scier(oui: boolean): void { this.objets['canon'].visible = !oui; }
  async couperCanon(): Promise<void> {
    son.scier(); await this.regie.attendre(1.0);
    const bout = this.objets['canon'].clone(); bout.position.add(this.arme.position); this.scene.add(bout); this.scier(true);
    const { x, y } = bout.position; son.poser();
    await this.regie.animer(0.35, k => { const s = k * k; bout.position.y = y - 0.02 * s; bout.position.x = x + 0.08 * k; bout.rotation.z = -0.02 * s; });
    void this.regie.attendre(1.2).then(() => { bout.removeFromParent(); });
  }
  private viser(p: THREE.Vector3, vers: THREE.Vector3): { p: THREE.Vector3; q: THREE.Quaternion } {
    const x = vers.clone().sub(p).normalize(), z = x.clone().cross(HAUT).normalize(), y = z.clone().cross(x);
    return { p, q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)) };
  }
  private poseArme(pose: Pose): { p: THREE.Vector3; q: THREE.Quaternion } {
    const oeil = this.oeilMonde(), moi = this.regie.position;
    switch (pose) {
      case 'repos': return { p: v(...this.plan.fusil), q: new THREE.Quaternion() };
      case 'tenu': return this.viser(v(0.10, -0.86, 0.40), v(-0.5, 0.6, 0.62));
      case 'viseLui': return this.viser(v(0.09, -0.98, 0.64), oeil);
      case 'viseMoi': return this.viser(v(0.04, -0.50, 0.50), moi.clone().add(new THREE.Vector3(0, -0.05, 0)));
      case 'tenuLui': return this.viser(v(-0.05, 0.42, 0.34), v(0.8, 0.1, 0.7));
      case 'luiVersMoi': return this.viser(v(-0.06, -0.06, 0.56), moi.clone().add(new THREE.Vector3(0.10, -0.10, 0)));
      case 'luiVersLui': return this.viser(v(0.05, 0.28, 0.16), oeil);
    }
  }
  private readonly prises = PRISES['tenuLui']!.map(x => new THREE.Vector3(...x));
  private tient = false;
  private geste = 0;
  private readonly appui = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  private leve = 0;
  private recul = 0;
  /** Amène le fusil dans une pose. Un nouveau geste remplace celui en cours, sans saccade. */
  async bouger(pose: Pose, duree = 0.6): Promise<void> {
    const n = ++this.geste, lui = pose.startsWith('lui') || pose === 'tenuLui', repos = pose === 'repos', ombre = this.arme.getObjectByName('ombre')!;
    if (lui && !this.tient) {                                // il pose d'abord les mains sur le fusil, puis le lève
      this.mains.forEach((m, i) => { m.but = this.prises[i].clone().applyQuaternion(this.appui.q).add(this.appui.p); });
      await this.regie.attendre(0.38); this.tient = true;
      if (n !== this.geste) return;
    }
    const { p, q } = this.appui, de = p.clone(), dq = q.clone(), b = this.poseArme(pose), leve = this.leve, bosse = Math.min(0.05, de.distanceTo(b.p) * 0.12);
    const prises = PRISES[pose], avant = this.prises.map(x => x.clone());
    let pose_ = false;
    await this.regie.animer(duree, k => {
      if (n !== this.geste) return;
      const s = doux(k);
      p.lerpVectors(de, b.p, s); p.y += Math.sin(Math.PI * s) * bosse; q.slerpQuaternions(dq, b.q, s);
      this.leve = leve + ((repos ? 0 : 1) - leve) * s; ombre.visible = repos && s > 0.9;
      if (prises) this.prises.forEach((x, i) => x.lerpVectors(avant[i], new THREE.Vector3(...prises[i]), s));
      if (repos && !pose_ && s > 0.97) { pose_ = true; son.poser(); }
    });
    if (n === this.geste && !lui && this.tient) { this.tient = false; for (const m of this.mains) m.but = null; }
  }
  /** Le fusil respire avec celui qui le tient, et saute au coup de feu. */
  private porter(t: number, dt: number): void {
    const { p, q } = this.appui, a = this.arme, s = this.leve;
    this.recul *= Math.exp(-dt * 8);
    a.quaternion.copy(q);
    a.position.set(-0.13 * this.recul, 0, 0).applyQuaternion(q).add(p);
    a.position.y += Math.sin(t * 1.4) * 0.004 * s; a.position.x += Math.sin(t * 0.9 + 1) * 0.003 * s;
    a.rotateZ(0.20 * this.recul + Math.sin(t * 1.1) * 0.006 * s); a.rotateY(Math.sin(t * 0.8) * 0.006 * s);
    this.prise = this.tient ? 26 : 8;
    if (this.tient) this.mains.forEach((m, i) => { m.but = this.prises[i].clone().applyQuaternion(a.quaternion).add(a.position); });
  }
  private bouche(): THREE.Vector3 {
    const [l, court, z] = this.plan.canon;
    return new THREE.Vector3(this.objets['canon'].visible ? l : court, z, 0).applyQuaternion(this.arme.quaternion).add(this.arme.position);
  }
  /** Coup de feu : flamme, fumée, recul. */
  feu(): void {
    son.tir(); this.eclair = 1; const p = this.bouche();
    this.flamme.position.copy(p); this.flamme.visible = true;
    const d = new THREE.Vector3(1, 0, 0).applyQuaternion(this.arme.quaternion);
    for (let i = 0; i < 9; i++) this.particule(p, d.clone().multiplyScalar(0.5 + Math.random() * 0.8).add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.15 + Math.random() * 0.2, (Math.random() - 0.5) * 0.3)), false);
    this.recul = 1;
  }
  get positionArme(): THREE.Vector3 { return this.arme.position; }

  // ---------- à chaque image
  animer(t: number, dt: number): void {
    this.eclair = Math.max(0, this.eclair - dt * 7);
    const l = this.courant.value * vaciller(t, 3, 2.75), feu = this.eclair ** 2;
    this.eclairer(l + feu * 5, 1 + feu * 3);
    this.porter(t, dt);
    this.animerCommun(t, dt, l + feu * 2, l);
    this.flamme.visible = this.eclair > 0.05; this.flamme.scale.setScalar(0.35 + 1.3 * this.eclair); this.flamme.material.opacity = this.eclair;
    this.pales.rotation.z = -t * 1.7;
  }
}
