// Ce que toutes les tables ont en commun : le croupier à tête de télé, son moniteur, les pièces qui volent et leurs ombres.
import * as THREE from 'three';
import { chargerDecor, image, parMatrice, tache, v, verre, type P3 } from './cuisson';
import { Ecran } from './ecrans';
import { attacher, eclaircir, Membre, partsBras, partsHaut, type Prise, type Squelette } from './membres';
import { doux, type Regie } from './regie';
import { son } from './son';

export interface PlanTable { lampe: P3; compteur: number[][]; vues: Record<string, [P3, P3]> }
export interface PlanCommun extends PlanTable { oeil: [number, number, number, number]; ecran: number[][] }
/** Un objet qui se déplace, avec son ombre posée sur la table. */
export interface Morceau { o: THREE.Object3D; ombre: THREE.Mesh; /** Numéro du dernier déplacement : un nouveau remplace celui en cours. */ vol?: number; /** À quoi il sert, quand on passe dessus. */ note?: string }

export const HAUT = new THREE.Vector3(0, 1, 0);
/** Les morceaux du croupier qui bougent. */
export const MOBILES = ['tete', 'paupiere', 'mainD', 'mainG'];
const OMBRE = 0.75;

/** Pièces petites ou à l'ombre, qu'il faut relever pour qu'on les voie. */
const SOMBRES: Record<string, number> = { tete: 1.7, paupiere: 1.7, doigt: 3.4, hachoir: 3.2, gobelet: 2, dent: 2, main: 2.4, globe: 2, poupee: 1.7, cheveux: 2.8, crane: 2 };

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
  private readonly fumees: { s: THREE.Sprite; vie: number; vit: THREE.Vector3; sang: boolean }[] = [];
  private readonly tachePart = tache();
  private readonly tacheOmbre = tache(true);
  /** Objets que l'on survole : ils se soulèvent et se reposent en douceur. */
  private readonly leves = new Map<Morceau, { sol: number; but: number }>();

  constructor(protected readonly regie: Regie) {}

  protected poserCompteur(): void {
    const c = parMatrice(this.plan.compteur, 0, -0.0535, 0), e = new THREE.Mesh(new THREE.PlaneGeometry(0.180, 0.115), new THREE.MeshBasicMaterial({ map: this.compteur.texture }));
    e.position.copy(c); const n = parMatrice(this.plan.compteur, 0, -1, 0).sub(parMatrice(this.plan.compteur, 0, 0, 0)), x = parMatrice(this.plan.compteur, 1, 0, 0).sub(parMatrice(this.plan.compteur, 0, 0, 0));
    e.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, n.clone().cross(x), n)); this.scene.add(e);
  }

  // ---------- petites pièces
  protected grouper(g: THREE.Group, pivot: THREE.Vector3, ...pieces: THREE.Object3D[]): void {
    g.position.copy(pivot);
    for (const p of pieces) { p.position.sub(pivot); g.add(p); }
  }
  protected creerHalo(couleur: number, taille: number): THREE.Sprite {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tachePart, color: couleur, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    s.scale.setScalar(taille); this.scene.add(s);
    return s;
  }
  /** Ombre floue posée sur le tapis, sous un objet qui bouge. */
  protected creerOmbre(l: number, p: number, z = 0, x = 0, y = 0): THREE.Mesh {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(l * 1.5, p * 1.5), new THREE.MeshBasicMaterial({ color: 0x000000, map: this.tacheOmbre, transparent: true, depthWrite: false, opacity: OMBRE }));
    o.rotation.x = -Math.PI / 2; o.position.copy(v(x, y, z + 0.0035)); o.renderOrder = 1; o.name = 'ombre';
    return o;
  }
  protected morceau(nom: string, base: [number, number], l: number, p = l): Morceau {
    const o = new THREE.Group(), m = this.objets[nom].clone();
    m.position.copy(v(-base[0], -base[1], 0)); o.add(m);
    const ombre = this.creerOmbre(l, p); this.scene.add(o, ombre);
    return { o, ombre };
  }
  /** Les objets que l'on peut consulter à tout moment, à qui qu'ils soient. */
  private readonly notes = new Set<Morceau>();
  protected noter(m: Morceau, texte: string): Morceau { m.note = texte; this.notes.add(m); return m; }
  get consultables(): { p: THREE.Vector3; note: string }[] { return [...this.notes].filter(m => m.o.visible).map(m => ({ p: m.o.position, note: m.note! })); }
  protected placer(m: Morceau, p: THREE.Vector3): void { m.o.position.copy(p); m.ombre.position.set(p.x, 0.0035, p.z); }
  protected retirer(m: Morceau): void { this.leves.delete(m); this.notes.delete(m); this.lacher(m); m.o.removeFromParent(); m.ombre.removeFromParent(); }
  /** Déplace une pièce. Lancée vers la table, elle retombe avec son poids ; sinon, une main la porte. */
  protected async voler(m: Morceau, vers: THREE.Vector3, duree: number, bosse = 0.12, tourne = 0, lancee = true): Promise<void> {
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
  protected lever(m: Morceau, haut: boolean): void {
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
  protected suivre(m: Morceau, main: { p: THREE.Vector3; q: THREE.Quaternion }): void {
    const inverse = main.q.clone().invert(); m.vol = (m.vol ?? 0) + 1; this.leves.delete(m);
    this.tenues.set(m, { main, ecart: m.o.position.clone().sub(main.p).applyQuaternion(inverse), tour: inverse.multiply(m.o.quaternion) });
  }
  protected lacher(m: Morceau): void { this.tenues.delete(m); }
  protected porterPieces(): void { for (const [m, { main, ecart, tour }] of this.tenues) { m.o.position.copy(ecart).applyQuaternion(main.q).add(main.p); m.o.quaternion.copy(main.q).multiply(tour); this.ombrer(m); } }

  protected particule(p: THREE.Vector3, vit: THREE.Vector3, sang: boolean): void {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tachePart, color: sang ? 0x4a0502 : 0x4a4436, transparent: true, depthWrite: false, opacity: sang ? 1 : 0.35 }));
    s.position.copy(p); s.scale.setScalar(sang ? 0.05 + Math.random() * 0.09 : 0.14); this.scene.add(s); this.fumees.push({ s, vie: 1, vit, sang });
  }
  protected eclairer(vive: number, fond: number): void { for (const m of Object.values(this.mats)) { m.uniforms['vive'].value = vive; m.uniforms['fond'].value = fond; } }
  protected animerPieces(dt: number): void {
    for (let i = this.fumees.length - 1; i >= 0; i--) {
      const f = this.fumees[i];
      f.vie -= dt * (f.sang ? 1.1 : 0.55); f.s.position.addScaledVector(f.vit, dt);
      if (f.sang) f.vit.y -= dt * 4.5; else { f.vit.multiplyScalar(1 - dt * 2.2); f.s.scale.addScalar(dt * 0.35); }
      f.s.material.opacity = (f.sang ? 1 : 0.32) * Math.max(0, f.vie);
      if (f.vie <= 0) { f.s.removeFromParent(); this.fumees.splice(i, 1); }
    }

    for (const [m, l] of this.leves) {
      m.o.position.y += (l.but - m.o.position.y) * (1 - Math.exp(-dt * 14)); this.ombrer(m);
      if (l.but === l.sol && Math.abs(m.o.position.y - l.sol) < 0.0004) { m.o.position.y = l.sol; this.leves.delete(m); }
    }
  }
}

/** Les bras du croupier, d'après scene/croupier.py et la sculpture. `s` : 1 à droite de l'écran, -1 à gauche. */
const squelette = (s: number): Squelette => {
  const p = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x * s, y, z);
  return { epaule: p(0.40, 0.215, -1.045), coude: p(0.76, 0.17, -0.96), poignet: p(0.65, 0.058, -0.74), paume: p(0.45, 0.035, -0.53), jointures: p(0.49, 0.083, -0.566), doigts: p(-0.7, 0, 0.7), dedans: p(0, -1, 0) };
};

export class Plateau<Plan extends PlanCommun> extends Etabli<Plan> {
  /** Où regarde le croupier : un point de la scène, ou null pour suivre le pointeur. */
  cible: THREE.Vector3 | null = null;
  paupiereFermee = 0;
  readonly tete = new THREE.Group();
  /** Sa main à droite de l'écran, puis l'autre (celle de la gâchette). */
  readonly mains: { bras: Membre; ombre: THREE.Mesh; leve: { value: number } }[] = [];
  protected oeil!: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private vitre!: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private clin = 2;
  private readonly regard = new THREE.Vector3();
  /** Charge le décor `nom`, pose ce qui ne bouge pas et assemble le croupier. */
  protected async preparer(nom: string, groupes: string[], fixes: string[], reduit: boolean, avance: (k: number) => void): Promise<void> {
    const [d, iris] = await Promise.all([chargerDecor<Plan>(nom, groupes, { reduit, avance, gain: g => (SOMBRES[g] ?? 1.45) }), image(`${nom}/oeil.webp`, true)]);
    this.plan = d.plan; this.objets = d.objets; this.mats = d.mats;
    this.scene.background = new THREE.Color(0x010101);
    for (const g of fixes) this.scene.add(this.objets[g]);

    // tête : l'œil est une vraie boule, la paupière fermée se montre d'un coup
    const centre = v(...(this.plan.oeil.slice(0, 3) as P3));
    this.oeil = new THREE.Mesh(new THREE.SphereGeometry(this.plan.oeil[3], 48, 32), new THREE.ShaderMaterial({
      uniforms: { iris: { value: iris }, vive: { value: 1 } },
      vertexShader: 'varying vec3 n, mm; void main() { n = normal; mm = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `uniform sampler2D iris; uniform float vive; varying vec3 n, mm;
        void main() { vec3 m = normalize(mm); vec3 c = pow(texture2D(iris, normalize(n).xy * 0.5 + 0.5).rgb, vec3(2.2)); float d = 0.30 + 0.75 * max(dot(m, normalize(vec3(0.15, 0.75, 0.65))), 0.0);
          float reflet = pow(max(dot(m, normalize(vec3(-0.25, 0.42, 0.87))), 0.0), 220.0);
          gl_FragColor = vec4(c * d * (0.25 + 0.42 * vive) + reflet * 0.7 * vive, 1.0); }`,
    }));
    this.oeil.position.copy(centre);
    const g = new THREE.PlaneGeometry(1, 1, 12, 10), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i) * 2, b = p.getY(i) * 2, q = parMatrice(this.plan.ecran, -0.09 + a * 0.455, 1.55 - 0.05 * (1 - 0.5 * (a * a + b * b)), 1.33 + b * 0.365);
      p.setXYZ(i, q.x, q.y, q.z);
    }
    this.vitre = new THREE.Mesh(g, verre(new THREE.Texture(), this.temps)); this.vitre.visible = false;
    this.vitre.material.uniforms['neige'].value = 1; this.vitre.material.uniforms['marche'].value = 1;
    this.grouper(this.tete, v(0, 1.0, 0.36), this.objets['tete'], this.objets['paupiere'], this.oeil, this.vitre);
    this.scene.add(this.tete);

    // un manteau d'un seul morceau : ses manches suivent les bras
    const [d_, g_] = [1, -1].map(s => new Membre(squelette(s), 1.5, new THREE.Vector3(0.75 * s, 0.45, 0.1)));
    for (const [nom, bras, s] of [['mainD', d_, 1], ['mainG', g_, -1]] as const) {
      const ombre = this.creerOmbre(0.5, 0.34, 0, 0.46 * s, 0.60); attacher(this.objets[nom], bras.os, partsBras(bras.s, 0.05));
      this.scene.add(this.objets[nom], ombre); this.mains.push({ bras, ombre, leve: eclaircir(this.objets[nom]) });
    }
    const [hd, hg] = [partsHaut(d_.s, 0.13), partsHaut(g_.s, 0.13)], os = [d_.haut, d_.os[0], g_.haut, g_.os[0]];
    attacher(this.objets['corps'], os, p => (p.x > 0 ? [...hd(p), 0, 0] : [0, 0, ...hg(p)]));

    this.poserCompteur();
    this.halo = this.creerHalo(0xffd08a, 0.9); this.halo.position.copy(v(...this.plan.lampe));
  }

  /** L'objet a servi : le croupier ou le joueur le range. */
  protected empocher(m: Morceau, lui: boolean): Promise<void> { return this.mettreDeCote(m, lui ? v(0.22, 0.95, 0.10) : v(0.20, -1.45, 0.12)); }

  /** Le croupier prend la décharge : sa tête part en arrière, l'écran se brouille. */
  async toucher(mortel: boolean): Promise<void> {
    const o = this.oeilMonde();
    for (let i = 0; i < 26; i++) this.particule(o, new THREE.Vector3((Math.random() - 0.5) * 1.6, Math.random() * 1.5, (Math.random() - 0.3) * 1.4), true);
    this.vitre.visible = true; son.gresiller();
    // le choc est sec, puis la tête balance au bout du cou
    await this.regie.animer(0.75, k => { const s = 1 - Math.exp(-11 * k) * Math.cos(13 * k); this.tete.rotation.x = -0.75 * s; this.tete.position.z = -1.0 - 0.10 * s; });
    if (mortel) { await this.regie.animer(0.9, k => { const c = k < 0.62 ? (k / 0.62) ** 2 : 1 - 0.10 * Math.sin((k - 0.62) / 0.38 * Math.PI); this.tete.rotation.x = -0.75 + 1.5 * c; this.vitre.material.uniforms['neige'].value = 1 - 0.95 * k; }); return; }
    await this.regie.attendre(0.15);
    await this.revenir();
  }
  async revenir(): Promise<void> {
    const r = this.tete.rotation.x, z = this.tete.position.z; son.tele();
    await this.regie.animer(0.8, k => { const s = doux(k); this.tete.rotation.x = r * (1 - s); this.tete.position.z = z + (-1.0 - z) * s; this.vitre.visible = Math.random() > k; });
    this.vitre.visible = false; this.vitre.material.uniforms['neige'].value = 1;
  }

  // ---------- ses gestes
  /** Une main au-dessus d'un point, paume vers la table. */
  protected dessus(i: number, p: THREE.Vector3, plie = 0.35): Prise {
    const b = this.mains[i].bras, f = p.clone().sub(b.s.epaule).setY(0).normalize(); f.x -= (i ? -1 : 1) * 0.35; f.y = -0.10;
    return { p: p.clone(), q: b.orienter(f, new THREE.Vector3(0, -1, 0)), plie };
  }
  protected plusProche(p: THREE.Vector3): number { return p.x >= 0 ? 0 : 1; }
  /** Il tend une main vers un point de la table, ou ramène les deux. */
  tendre(vers: P3 | null, duree = 0.45): void {
    if (!vers) { for (const m of this.mains) if (m.bras.occupee) m.bras.vers(null, duree); return; }
    const p = v(...vers), i = this.plusProche(p), prise = this.dessus(i, p); this.mains[i].bras.vers(() => prise, duree, 0.06);
  }
  /** Il prend une pièce : la main descend dessus, puis la pièce reste dans la main. Rend la main qui la tient. */
  protected async saisir(m: Morceau, duree = 0.42): Promise<number> {
    const p = m.o.position.clone().add(new THREE.Vector3(0, 0.06, 0)), i = this.plusProche(p), prise = this.dessus(i, p);
    this.mains[i].bras.vers(() => prise, duree, 0.08); await this.regie.attendre(duree + 0.05);
    this.suivre(m, this.mains[i].bras.ici); return i;
  }
  /** La main `i` va quelque part, avec ce qu'elle tient. */
  protected async mener(i: number, p: THREE.Vector3, duree = 0.5): Promise<void> { const prise = this.dessus(i, p); this.mains[i].bras.vers(() => prise, duree, 0.05); await this.regie.attendre(duree); }

  oeilMonde(): THREE.Vector3 { return this.oeil.getWorldPosition(new THREE.Vector3()); }

  // ---------- à chaque image
  protected animerCommun(t: number, dt: number, oeil: number, lampe: number): void {
    this.temps.value = t;
    this.oeil.material.uniforms['vive'].value = oeil;
    this.halo.material.opacity = 0.65 * Math.max(0, lampe);
    this.animerPieces(dt);

    for (const [i, { bras, ombre, leve }] of this.mains.entries()) {
      bras.repos.p.y = bras.s.paume.y + Math.max(0, Math.sin(t * 0.9 + i * 2)) * 0.0006;
      bras.avancer(dt); bras.plier(bras.ici);
      const { p } = bras.ici, haut = p.y - bras.s.paume.y; leve.value = THREE.MathUtils.smoothstep(haut, 0.01, 0.12); ombre.position.x = p.x; ombre.position.z = p.z;
      (ombre.material as THREE.MeshBasicMaterial).opacity = OMBRE * Math.max(0, 1 - haut * 4) * (p.z > -0.70 ? 1 : 0);
    }
    this.porterPieces();

    // regard et clignements
    const but = this.cible ?? new THREE.Vector3(this.regie.pointeur.x * 0.9, 0.55 + this.regie.pointeur.y * 0.8, 1.0);
    this.regard.lerp(but, 1 - Math.exp(-dt * 9));
    this.oeil.lookAt(this.regard);
    this.clin -= dt; if (this.clin < -0.13) this.clin = 1.5 + Math.random() * 4;
    this.objets['paupiere'].visible = this.clin < 0 || this.paupiereFermee > 0;
    if (!this.vitre.visible) { const s = 1 - Math.exp(-dt * 6); this.tete.rotation.z += (Math.sin(t * 0.55) * 0.018 - this.tete.rotation.z) * s; this.tete.rotation.y += (-this.regard.x * 0.10 - this.tete.rotation.y) * s; }
  }
}
