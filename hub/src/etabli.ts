// Ce qui sert à toutes les tables : des pièces qui volent ou qu'une main porte, leurs ombres, la fumée, le petit écran.
import * as THREE from 'three';
import { parMatrice, tache, v, type P3 } from './cuisson';
import { Ecran } from './ecrans';
import { doux, type Regie } from './regie';

export interface PlanTable { lampe: P3; compteur: number[][]; vues: Record<string, [P3, P3]> }
/** Un objet qui se déplace, avec son ombre posée sur la table. */
export interface Morceau { o: THREE.Object3D; ombre: THREE.Mesh; /** Numéro du dernier déplacement : un nouveau remplace celui en cours. */ vol?: number; /** À quoi il sert, quand on passe dessus. */ note?: string }

export const HAUT = new THREE.Vector3(0, 1, 0);
export const OMBRE = 0.75;

/** Les formes simples servent à toutes les pièces de même taille : en créer une par pièce remplirait peu à peu la mémoire de la carte graphique. */
const communes = new Map<string, THREE.BufferGeometry>();
export function commune<T extends THREE.BufferGeometry>(cle: string, creer: () => T): T { let g = communes.get(cle); if (!g) communes.set(cle, g = creer()); return g as T; }

/** Ce qui sert à toutes les tables : des pièces qui volent, leurs ombres, la fumée, le petit écran. */
export class Etabli<Plan extends PlanTable> {
  readonly scene = new THREE.Scene();
  readonly compteur = new Ecran(384, 256);
  readonly courant = { value: 1 };
  plan!: Plan;
  protected mats!: Record<string, THREE.ShaderMaterial>;
  objets!: Record<string, THREE.Mesh>;
  protected readonly temps = { value: 0 };
  protected halo!: THREE.Sprite;
  private readonly fumees: { s: THREE.Sprite; vie: number; vit: THREE.Vector3; sang: boolean; /** Plus elle est fine, moins elle s'étale. */ fin?: number }[] = [];
  private readonly tachePart = tache();
  private readonly tacheOmbre = tache(true);
  /** Objets que l'on survole : ils se soulèvent et se reposent en douceur. */
  private readonly leves = new Map<Morceau, { sol: number; but: number }>();

  constructor(readonly regie: Regie) {}

  protected poserCompteur(): void {
    const c = parMatrice(this.plan.compteur, 0, -0.0535, 0), e = new THREE.Mesh(new THREE.PlaneGeometry(0.180, 0.115), new THREE.MeshBasicMaterial({ map: this.compteur.texture }));
    e.position.copy(c); const n = parMatrice(this.plan.compteur, 0, -1, 0).sub(parMatrice(this.plan.compteur, 0, 0, 0)), x = parMatrice(this.plan.compteur, 1, 0, 0).sub(parMatrice(this.plan.compteur, 0, 0, 0));
    e.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, n.clone().cross(x), n)); this.scene.add(e);
  }

  // ---------- petites pièces
  grouper(g: THREE.Group, pivot: THREE.Vector3, ...pieces: THREE.Object3D[]): void {
    g.position.copy(pivot);
    for (const p of pieces) { p.position.sub(pivot); g.add(p); }
  }
  creerHalo(couleur: number, taille: number): THREE.Sprite {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tachePart, color: couleur, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    s.scale.setScalar(taille); this.scene.add(s);
    return s;
  }
  /** Ombre floue posée sur le tapis, sous un objet qui bouge. */
  creerOmbre(l: number, p: number, z = 0, x = 0, y = 0): THREE.Mesh {
    const o = new THREE.Mesh(commune(`ombre ${l} ${p}`, () => new THREE.PlaneGeometry(l * 1.5, p * 1.5)), new THREE.MeshBasicMaterial({ color: 0x000000, map: this.tacheOmbre, transparent: true, depthWrite: false, opacity: OMBRE }));
    o.rotation.x = -Math.PI / 2; o.position.copy(v(x, y, z + 0.0035)); o.renderOrder = 1; o.name = 'ombre';
    return o;
  }
  morceau(nom: string, base: [number, number], l: number, p = l): Morceau {
    const o = new THREE.Group(), m = this.objets[nom].clone();
    m.position.copy(v(-base[0], -base[1], 0)); o.add(m);
    const ombre = this.creerOmbre(l, p); this.scene.add(o, ombre);
    return { o, ombre };
  }
  /** Les objets que l'on peut consulter à tout moment, à qui qu'ils soient. */
  private readonly notes = new Set<Morceau>();
  noter(m: Morceau, texte: string): Morceau { m.note = texte; this.notes.add(m); return m; }
  get consultables(): { p: THREE.Vector3; note: string }[] { return [...this.notes].filter(m => m.o.visible).map(m => ({ p: m.o.position, note: m.note! })); }
  placer(m: Morceau, p: THREE.Vector3): void { m.o.position.copy(p); m.ombre.position.set(p.x, 0.0035, p.z); }
  retirer(m: Morceau): void { this.leves.delete(m); this.notes.delete(m); this.lacher(m); m.o.removeFromParent(); m.ombre.removeFromParent(); }
  /** Déplace une pièce. Lancée vers la table, elle retombe avec son poids ; sinon, une main la porte. */
  async voler(m: Morceau, vers: THREE.Vector3, duree: number, bosse = 0.12, tourne = 0, lancee = true): Promise<void> {
    const de = m.o.position.clone(), r = m.o.rotation.y, n = m.vol = (m.vol ?? 0) + 1, pose = lancee && vers.y < 0.06, chute = pose && !bosse && de.y - vers.y > 0.1;
    this.leves.delete(m); this.lacher(m);
    await this.regie.animer(duree, k => {
      if (m.vol !== n) return;
      const s = chute ? k * k : pose && bosse ? 1 - (1 - k) ** 1.35 : doux(k), t = pose ? 4 * k * (1 - k) : Math.sin(Math.PI * s);
      m.o.position.lerpVectors(de, vers, s); if (pose && bosse) m.o.position.y = de.y + (vers.y - de.y) * k;
      m.o.position.y += t * bosse; m.o.rotation.y = r + tourne * s;
      this.ombrer(m);
    });
    const saut = Math.min(0.016, chute ? 0.012 : bosse * 0.1);
    if (pose && saut > 0.004) void this.regie.animer(0.16, k => { if (m.vol === n && !this.leves.has(m)) m.o.position.y = vers.y + saut * 4 * k * (1 - k); });
  }
  private ombrer(m: Morceau): void {
    m.ombre.position.x = m.o.position.x; m.ombre.position.z = m.o.position.z;
    (m.ombre.material as THREE.MeshBasicMaterial).opacity = OMBRE * Math.max(0, 1 - m.o.position.y * 5);
  }
  /** Survol d'un objet posé : 1 le soulève, 0 le repose. */
  lever(m: Morceau, haut: boolean): void {
    const l = this.leves.get(m);
    if (l) l.but = l.sol + (haut ? 0.035 : 0); else if (haut) this.leves.set(m, { sol: m.o.position.y, but: m.o.position.y + 0.035 });
  }
  /** L'objet a servi : celui qui le tient le range hors de vue, vers `ou`. */
  protected async mettreDeCote(m: Morceau, ou: THREE.Vector3): Promise<void> {
    const e = m.o.scale.x;
    await Promise.all([this.voler(m, ou, 0.42, 0.02), this.regie.animer(0.42, k => { m.o.scale.setScalar(e * (1 - Math.max(0, k - 0.7) / 0.3 * 0.98)); })]);
    this.retirer(m);
  }

  /** Ce que les mains tiennent : la pièce garde sa place dans la paume. */
  private readonly tenues = new Map<Morceau, { main: { p: THREE.Vector3; q: THREE.Quaternion }; ecart: THREE.Vector3; tour: THREE.Quaternion }>();
  /** La pièce glisse dans la main jusqu'à la place voulue. */
  recaler(m: Morceau, main: { p: THREE.Vector3; q: THREE.Quaternion }, ecart: THREE.Vector3, tour: THREE.Quaternion, duree: number): Promise<void> {
    if (!this.tenues.has(m)) this.suivre(m, main);
    const t = this.tenues.get(m)!, e = t.ecart.clone(), q = t.tour.clone();
    return this.regie.animer(duree, k => { const s = doux(Math.min(1, k * 1.3)); t.ecart.lerpVectors(e, ecart, s); t.tour.slerpQuaternions(q, tour, s); });
  }
  suivre(m: Morceau, main: { p: THREE.Vector3; q: THREE.Quaternion }): void {
    const inverse = main.q.clone().invert(); m.vol = (m.vol ?? 0) + 1; this.leves.delete(m);
    this.tenues.set(m, { main, ecart: m.o.position.clone().sub(main.p).applyQuaternion(inverse), tour: inverse.multiply(m.o.quaternion) });
  }
  lacher(m: Morceau): void { this.tenues.delete(m); }
  protected porterPieces(): void { for (const [m, { main, ecart, tour }] of this.tenues) { m.o.position.copy(ecart).applyQuaternion(main.q).add(main.p); m.o.quaternion.copy(main.q).multiply(tour); this.ombrer(m); } }

  particule(p: THREE.Vector3, vit: THREE.Vector3, sang: boolean): void {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tachePart, color: sang ? 0x4a0502 : 0x4a4436, transparent: true, depthWrite: false, opacity: sang ? 1 : 0.35 }));
    s.position.copy(p); s.scale.setScalar(sang ? 0.05 + Math.random() * 0.09 : 0.14); this.scene.add(s); this.fumees.push({ s, vie: 1, vit, sang });
  }
  /** Un filet de fumée, presque rien. */
  protected volute(p: THREE.Vector3): void { this.particule(p, new THREE.Vector3((Math.random() - 0.5) * 0.02, 0.12, (Math.random() - 0.5) * 0.02), false); const f = this.fumees.at(-1)!; f.s.scale.setScalar(0.02); f.fin = 0.35; }
  protected eclairer(vive: number, fond: number): void { for (const m of Object.values(this.mats)) { m.uniforms['vive'].value = vive; m.uniforms['fond'].value = fond; } }
  protected animerPieces(dt: number): void {
    for (let i = this.fumees.length - 1; i >= 0; i--) {
      const f = this.fumees[i];
      f.vie -= dt * (f.sang ? 1.1 : 0.55); f.s.position.addScaledVector(f.vit, dt);
      if (f.sang) f.vit.y -= dt * 4.5; else { f.vit.multiplyScalar(1 - dt * 2.2); f.s.scale.addScalar(dt * 0.35 * (f.fin ?? 1)); }
      f.s.material.opacity = (f.sang ? 1 : 0.32 * (f.fin ?? 1)) * Math.max(0, f.vie);
      if (f.vie <= 0) { f.s.removeFromParent(); this.fumees.splice(i, 1); }
    }

    for (const [m, l] of this.leves) {
      m.o.position.y += (l.but - m.o.position.y) * (1 - Math.exp(-dt * 14)); this.ombrer(m);
      if (l.but === l.sol && Math.abs(m.o.position.y - l.sol) < 0.0004) { m.o.position.y = l.sol; this.leves.delete(m); }
    }
  }
}
