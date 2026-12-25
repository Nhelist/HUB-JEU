// La table du Puits : la chaîne, ce qu'elle remonte, l'or qui passe de main en main. Aucune règle ici.
import * as THREE from 'three';
import { v, vaciller, type P3 } from '../cuisson';
import { MOBILES, Plateau, type Morceau, type PlanCommun } from '../plateau';
import { son } from '../son';
import { HORREURS, type Camp, type Horreur } from './regles';

export interface PlanPuits extends PlanCommun {
  /** Centre, rayon du trou, rayon de la margelle. */
  puits: [number, number, number, number]; poulie: P3; manivelle: P3;
  sacs: Record<Camp, [number, number]>; prises: Record<Horreur | 'dent' | 'crochet', [number, number]>;
  vues: Record<'jeu' | 'assis' | 'fond', [P3, P3]>;
}
const FIXES = ['plateau', 'table', 'gorge', 'fondS', 'coteG', 'coteD', 'salle', 'corps'];
const GROUPES = [...FIXES, ...MOBILES, 'manivelle', 'dent', 'crochet', ...HORREURS];
/** Où chacun entasse l'or qu'il tient encore. */
const TAS: Record<Camp, [number, number]> = { joueur: [-0.27, -0.44], croupier: [-0.10, 0.44] };
/** Hauteurs du crochet : au fond, et sorti du puits. */
const BAS = -1.15, SORTI = 0.42;
const MAILLON = 0.034, MAILLONS = 66;

export class Table extends Plateau<PlanPuits> {
  protected override manche = 0x1c2a27;
  private readonly crochet = new THREE.Group();
  private readonly pendu = new THREE.Group();
  private readonly manivelle = new THREE.Group();
  private chaine!: THREE.InstancedMesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  private readonly tas: Record<Camp, Morceau[]> = { joueur: [], croupier: [] };
  private readonly auBord: Morceau[] = [];
  private readonly vues = new Map<Horreur, Morceau>();
  private lueur!: THREE.Sprite;
  private hauteur = BAS;

  async charger(reduit: boolean, avance: (k: number) => void): Promise<void> {
    await this.preparer('puits', GROUPES, FIXES, reduit, avance);
    const { prises, puits: [x, y], manivelle } = this.plan;
    for (const n of ['dent', ...HORREURS]) this.objets[n].removeFromParent();
    this.halo.material.color.set(0xffa04a); this.halo.scale.setScalar(0.7);
    this.objets['crochet'].position.sub(v(...prises.crochet, 0.135)); this.crochet.add(this.objets['crochet'], this.pendu); this.scene.add(this.crochet);
    this.grouper(this.manivelle, v(...manivelle), this.objets['manivelle']); this.scene.add(this.manivelle);
    this.chaine = new THREE.InstancedMesh(new THREE.TorusGeometry(0.014, 0.0042, 6, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }), MAILLONS); this.chaine.frustumCulled = false; this.scene.add(this.chaine);
    this.lueur = this.creerHalo(0x1c8a6a, 0.55); this.lueur.position.copy(v(x, y, -0.75));
    this.tendre();
  }

  /** Accroche le crochet à sa hauteur et déroule les maillons jusqu'à la poulie. */
  private tendre(): void {
    const [x, y, haut] = this.plan.poulie, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(1, 1.5, 1), c = new THREE.Color();
    this.crochet.position.copy(v(x, y, this.hauteur));
    for (let i = 0; i < MAILLONS; i++) {
      const z = this.hauteur + 0.02 + i * MAILLON;
      const k = 0.35 + 0.65 * Math.max(0, Math.min(1, (z + 0.5) / 0.9));
      m.compose(v(x, y, z), q.setFromEuler(e.set(0, i % 2 ? Math.PI / 2 : 0.2, 0)), z < haut ? s : new THREE.Vector3(0, 0, 0)); this.chaine.setMatrixAt(i, m);
      this.chaine.setColorAt(i, c.setRGB(0.055, 0.034, 0.020).multiplyScalar(k * (i % 2 ? 1.25 : 0.8)));
    }
    this.chaine.instanceMatrix.needsUpdate = true; if (this.chaine.instanceColor) this.chaine.instanceColor.needsUpdate = true;
  }
  private copie(nom: string): THREE.Object3D { const o = new THREE.Group(), m = this.objets[nom].clone(), [x, y] = this.plan.prises[nom as Horreur]; m.position.copy(v(-x, -y, 0)); o.add(m); return o; }

  /** Un tour de manivelle : le crochet remonte avec sa charge. */
  async remonter(charge: { or: number } | { horreur: Horreur } | null, lent: number): Promise<void> {
    this.pendu.clear();
    if (charge && 'or' in charge) for (let i = 0; i < Math.min(9, charge.or); i++) { const d = this.copie('dent'), a = i * 2.4; d.position.set(0.03 + Math.cos(a) * 0.022, -0.10 - i * 0.008, Math.sin(a) * 0.022); d.rotation.set(a, a * 2, i); this.pendu.add(d); }
    else if (charge && 'horreur' in charge) { const h = this.copie(charge.horreur); h.position.set(0.035, -0.12, 0.02); h.rotation.x = Math.PI / 2; h.rotation.z = 0.25; h.scale.setScalar(1.35); this.pendu.add(h); }
    son.grincer(); const r = this.manivelle.rotation.z, de = this.hauteur, vrille = this.crochet.rotation.y; let cran = 0;
    await this.regie.animer(lent, k => {
      const s = k * k * (3 - 2 * k); this.hauteur = de + (SORTI - de) * s; this.manivelle.rotation.z = r - s * Math.PI * 6; this.crochet.rotation.y = vrille * (1 - s) + Math.sin(k * 9) * 0.5 * Math.sin(Math.PI * k); this.tendre();
      if (Math.floor(s * 9) > cran) { cran = Math.floor(s * 9); son.metal(); }
    });
  }
  async redescendre(): Promise<void> {
    this.pendu.clear(); const de = this.hauteur, r = this.manivelle.rotation.z;
    await this.regie.animer(0.75, k => { const s = k * k * (3 - 2 * k); this.hauteur = de + (BAS - de) * s; this.manivelle.rotation.z = r + s * Math.PI * 6; this.tendre(); });
  }

  // ---------- l'or
  private placeTas(c: Camp, i: number): THREE.Vector3 { const a = i * 2.4, r = 0.026 * Math.sqrt(i); return v(TAS[c][0] + Math.cos(a) * r, TAS[c][1] + Math.sin(a) * r * 0.8, 0.002 + (i % 3 === 2 ? 0.012 : 0)); }
  private creerDent(): Morceau { const m = this.morceau('dent', this.plan.prises.dent, 0.038); m.o.scale.setScalar(1.25); m.o.rotation.set((Math.random() - 0.5) * 0.5, Math.random() * 6, (Math.random() - 0.5) * 0.5); return m; }
  private async lancerDent(m: Morceau, vers: THREE.Vector3, retard: number): Promise<void> { await this.regie.attendre(retard); await this.voler(m, vers, 0.38, 0.16, 4); if (Math.random() < 0.5) son.dent(); }
  /** La prise se décroche : chacun ramasse sa part, le reste roule au bord. */
  async partager(qui: Camp[], part: number, reste: number): Promise<void> {
    this.pendu.clear();
    const [x, y, , rm] = this.plan.puits, vols: Promise<void>[] = []; let n = 0;
    const creer = (vers: THREE.Vector3, dans: Morceau[]): void => { const m = this.creerDent(); this.placer(m, v(x, y, SORTI - 0.1)); dans.push(m); vols.push(this.lancerDent(m, vers, n++ * 0.035)); };
    for (let i = 0; i < part; i++) for (const c of qui) creer(this.placeTas(c, this.tas[c].length), this.tas[c]);
    for (let i = 0; i < reste; i++) { const a = -0.55 - 0.16 * this.auBord.length; creer(v(x + Math.cos(a) * (rm - 0.07), y + Math.sin(a) * (rm - 0.07), 0.056), this.auBord); }
    await Promise.all(vols);
  }
  /** Ceux qui lâchent vident leur tas dans leur sac. */
  async ranger(qui: Camp[], gagne: number): Promise<void> {
    const vols: Promise<void>[] = []; let n = 0;
    for (const c of qui) {
      const l = [...this.tas[c].splice(0), ...this.auBord.splice(0, gagne)], sac = v(...this.plan.sacs[c], 0.13);
      for (const m of l) vols.push(this.lancerDent(m, sac, n++ * 0.03).then(() => this.retirer(m)));
    }
    await Promise.all(vols);
  }

  // ---------- les horreurs
  /** La première fois, on la pose sur la dalle, en guise d'avertissement. */
  async poserHorreur(h: Horreur): Promise<void> {
    this.pendu.clear();
    const [x, y] = this.plan.prises[h], m = this.morceau(h, [x, y], 0.16), [px, py] = this.plan.puits; m.o.scale.setScalar(1.35);
    this.placer(m, v(px, py, SORTI - 0.12)); this.vues.set(h, m); await this.voler(m, v(x, y, 0), 0.55, 0.10); son.poser();
  }
  /** La deuxième fois, elle saute sur la table et emporte tout ce qui traîne. */
  async emporter(h: Horreur, choc: () => void): Promise<void> {
    const [px, py] = this.plan.puits, trou = v(px, py, -0.3), autre = this.vues.get(h);
    this.courant.value = 0.12; son.gresiller(); await this.regie.attendre(0.55);
    if (autre) { this.vues.delete(h); void this.voler(autre, v(px, py, 0.30), 0.30, 0.2, 9); }
    await this.regie.attendre(0.3); this.courant.value = 1; son.claquer(); choc();
    const l = [...this.tas.joueur.splice(0), ...this.tas.croupier.splice(0), ...this.auBord.splice(0)];
    await Promise.all([this.redescendre(), ...(autre ? [this.voler(autre, trou, 0.4, 0)] : []), ...l.map(async (m, i) => { await this.regie.attendre((i % 12) * 0.03); await this.voler(m, trou, 0.45, 0.22, 7); this.retirer(m); })]);
    if (autre) this.retirer(autre);
  }
  /** Entre deux descentes, on rejette tout au fond. */
  async nettoyer(): Promise<void> {
    const [px, py] = this.plan.puits, l = [...this.vues.values(), ...this.auBord.splice(0)]; this.vues.clear();
    await Promise.all(l.map(async (m, i) => { await this.regie.attendre(i * 0.08); await this.voler(m, v(px, py, -0.4), 0.5, 0.25, 5); this.retirer(m); }));
    if (l.length) son.poser();
  }
  /** Son regard le trahit : il fixe son sac quand il pense à lâcher. */
  loucher(oui: boolean): void { this.cible = oui ? v(...this.plan.sacs.croupier, 0.1) : v(this.plan.puits[0], this.plan.puits[1], -0.1); }

  animer(t: number, dt: number): void {
    const l = this.courant.value * vaciller(t, 11, 2.7) * (1 + 0.05 * Math.sin(t * 8.1) * Math.sin(t * 4.7 + 1));
    this.eclairer(l, 1); this.animerCommun(t, dt, l, l);
    this.crochet.rotation.z = Math.sin(t * 1.3) * 0.03; this.lueur.material.opacity = 0.30 + 0.10 * Math.sin(t * 0.8);
  }
}
