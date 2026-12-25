// La table de Chevrotine : ce qu'on voit et ce qui bouge. Aucune règle ici.
import * as THREE from 'three';
import { chargerDecor, image, parMatrice, tache, v, vaciller, verre, type P3 } from '../cuisson';
import { Ecran } from '../ecrans';
import type { Regie } from '../regie';
import { son } from '../son';
import { PLACES, type Camp, type Cartouche, type Objet } from './regles';

export interface PlanDuel {
  slots: Record<Camp, [number, number][]>; objets: Record<Objet, [number, number]>; fusil: P3; canon: [number, number, number];
  cartouches: Record<'cartVive' | 'cartBlanche', [number, number]>; dent: P3; lampe: P3; oeil: [number, number, number, number];
  compteur: number[][]; ventilateur: P3; ecran: number[][]; vues: Record<'assis' | 'table' | 'face', [P3, P3]>;
}

const OBJETS: Objet[] = ['loupe', 'cigarettes', 'biere', 'scie', 'menottes', 'telephone', 'inverseur', 'adrenaline', 'pilules'];
const FIXES = ['tapis', 'table', 'fondS', 'coteG', 'coteD', 'salle', 'corps', 'tete'];
const GROUPES = [...FIXES, 'pales', 'paupiere', 'mainD', 'mainG', 'fusil', 'canon', 'cartVive', 'cartBlanche', 'dent', ...OBJETS];
const HAUT = new THREE.Vector3(0, 1, 0);
const OMBRE = 0.75;

export type Pose = 'repos' | 'viseLui' | 'viseMoi' | 'luiVersMoi' | 'luiVersLui' | 'tenu' | 'tenuLui';
interface Morceau { o: THREE.Object3D; ombre: THREE.Mesh }

export class Table {
  readonly scene = new THREE.Scene();
  readonly compteur = new Ecran(384, 256);
  readonly courant = { value: 1 };
  plan!: PlanDuel;
  /** Où regarde le croupier : un point de la scène, ou null pour suivre le pointeur. */
  cible: THREE.Vector3 | null = null;
  paupiereFermee = 0;

  private mats!: Record<string, THREE.ShaderMaterial>;
  private objets!: Record<string, THREE.Mesh>;
  private readonly temps = { value: 0 };
  private readonly arme = new THREE.Group();
  private readonly tete = new THREE.Group();
  private readonly mains: { g: THREE.Group; base: THREE.Vector3; bras: THREE.Mesh; coude: THREE.Vector3; prise: THREE.Vector3; but: THREE.Vector3 | null }[] = [];
  private oeil!: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private vitre!: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private pales!: THREE.Group;
  private readonly dents: Record<Camp, Morceau[]> = { joueur: [], croupier: [] };
  private readonly poses: Record<Camp, (Morceau | null)[]> = { joueur: Array(PLACES).fill(null), croupier: Array(PLACES).fill(null) };
  private readonly menottes: Partial<Record<Camp, Morceau>> = {};
  private cartouches: Morceau[] = [];
  private eclair = 0;
  private flamme!: THREE.Sprite;
  private halo!: THREE.Sprite;
  private readonly fumees: { s: THREE.Sprite; vie: number; vit: THREE.Vector3; sang: boolean }[] = [];
  private tachePart!: THREE.Texture;
  private tacheOmbre!: THREE.Texture;
  private clin = 2;
  private readonly regard = new THREE.Vector3();

  constructor(private readonly regie: Regie) {}

  async charger(reduit: boolean, avance: (k: number) => void): Promise<void> {
    const [d, iris] = await Promise.all([chargerDecor<PlanDuel>('duel', GROUPES, { reduit, avance, gain: g => (g === 'tete' || g === 'paupiere' ? 1.7 : 1.45) }), image('duel/oeil.webp', true)]);
    this.plan = d.plan; this.objets = d.objets; this.mats = d.mats; this.tachePart = tache(); this.tacheOmbre = tache(true);
    this.scene.background = new THREE.Color(0x010101);
    for (const g of FIXES) if (g !== 'tete') this.scene.add(this.objets[g]);

    const { fusil, oeil, ventilateur, lampe } = this.plan;
    this.grouper(this.arme, v(...fusil), this.objets['fusil'], this.objets['canon']);
    this.arme.add(this.creerOmbre(0.62, 0.10, -fusil[2]));
    this.scene.add(this.arme);
    this.grouper(this.pales = new THREE.Group(), v(...ventilateur), this.objets['pales']); this.scene.add(this.pales);

    // tête : l'œil est une vraie boule, la paupière fermée se montre d'un coup
    const centre = v(oeil[0], oeil[1], oeil[2]);
    this.oeil = new THREE.Mesh(new THREE.SphereGeometry(oeil[3], 48, 32), new THREE.ShaderMaterial({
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

    for (const [nom, s] of [['mainD', 1], ['mainG', -1]] as const) {
      const m = new THREE.Group(); this.grouper(m, v(0.60 * s, 0.70, 0.05), this.objets[nom]);
      m.add(this.creerOmbre(0.5, 0.34, -0.05, -0.14 * s, 0.10));
      const bras = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.070, 1, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0x060505 }));
      bras.visible = false; this.scene.add(m, bras);
      this.mains.push({ g: m, base: m.position.clone(), bras, coude: v(0.70 * s, 0.90, 0.16), prise: v(-0.23 * s, -0.31, 0.015), but: null });
    }

    const c = parMatrice(this.plan.compteur, 0, -0.0535, 0), e = new THREE.Mesh(new THREE.PlaneGeometry(0.180, 0.115), new THREE.MeshBasicMaterial({ map: this.compteur.texture }));
    e.position.copy(c); const n = parMatrice(this.plan.compteur, 0, -1, 0).sub(parMatrice(this.plan.compteur, 0, 0, 0)), x = parMatrice(this.plan.compteur, 1, 0, 0).sub(parMatrice(this.plan.compteur, 0, 0, 0));
    e.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, n.clone().cross(x), n)); this.scene.add(e);

    this.halo = this.creerHalo(0xffd08a, 0.9); this.halo.position.copy(v(lampe[0], lampe[1], lampe[2]));
    this.flamme = this.creerHalo(0xffe2a8, 0.01); this.flamme.visible = false;
    for (const nom of ['cartVive', 'cartBlanche', 'dent', ...OBJETS]) this.objets[nom].removeFromParent();
  }

  // ---------- petites pièces
  private grouper(g: THREE.Group, pivot: THREE.Vector3, ...pieces: THREE.Object3D[]): void {
    g.position.copy(pivot);
    for (const p of pieces) { p.position.sub(pivot); g.add(p); }
  }
  private creerHalo(couleur: number, taille: number): THREE.Sprite {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tachePart, color: couleur, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    s.scale.setScalar(taille); this.scene.add(s);
    return s;
  }
  /** Ombre floue posée sur le tapis, sous un objet qui bouge. */
  private creerOmbre(l: number, p: number, z = 0, x = 0, y = 0): THREE.Mesh {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(l * 1.5, p * 1.5), new THREE.MeshBasicMaterial({ color: 0x000000, map: this.tacheOmbre, transparent: true, depthWrite: false, opacity: OMBRE }));
    o.rotation.x = -Math.PI / 2; o.position.copy(v(x, y, z + 0.0035)); o.renderOrder = 1; o.name = 'ombre';
    return o;
  }
  private morceau(nom: string, base: [number, number], l: number, p = l): Morceau {
    const o = new THREE.Group(), m = this.objets[nom].clone();
    m.position.copy(v(-base[0], -base[1], 0)); o.add(m);
    const ombre = this.creerOmbre(l, p); this.scene.add(o, ombre);
    return { o, ombre };
  }
  private placer(m: Morceau, p: THREE.Vector3): void { m.o.position.copy(p); m.ombre.position.set(p.x, 0.0035, p.z); }
  private retirer(m: Morceau): void { m.o.removeFromParent(); m.ombre.removeFromParent(); }
  private async voler(m: Morceau, vers: THREE.Vector3, duree: number, bosse = 0.12, tourne = 0): Promise<void> {
    const de = m.o.position.clone(), r = m.o.rotation.y;
    await this.regie.animer(duree, k => {
      const s = k * k * (3 - 2 * k);
      m.o.position.lerpVectors(de, vers, s); m.o.position.y += Math.sin(Math.PI * s) * bosse; m.o.rotation.y = r + tourne * s;
      const h = m.o.position.y;
      m.ombre.position.x = m.o.position.x; m.ombre.position.z = m.o.position.z;
      (m.ombre.material as THREE.MeshBasicMaterial).opacity = OMBRE * Math.max(0, 1 - h * 5);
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
  souleverObjet(c: Camp, i: number, k: number): void { const m = this.poses[c][i]; if (m) m.o.position.y = 0.035 * k; }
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
    if (objet === 'scie') void this.regie.animer(1.0, k => { if (actif) m.o.position.z = base.z + Math.sin(k * 40) * 0.05; });
    await pendant(); actif = false;
    const e = m.o.scale.x;
    await this.regie.animer(0.2, k => { m.o.scale.setScalar(e * (1 - k)); });
    this.retirer(m);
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
    const y = bout.position.y; son.poser();
    await this.regie.animer(0.35, k => { bout.position.y = y - 0.02 * k; bout.position.x += 0.004; bout.rotation.z = -0.02 * k; });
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
      case 'luiVersMoi': return this.viser(v(-0.04, 0.34, 0.40), moi);
      case 'luiVersLui': return this.viser(v(0.05, 0.28, 0.16), oeil);
    }
  }
  async bouger(pose: Pose, duree = 0.6): Promise<void> {
    const de = this.arme.position.clone(), q = this.arme.quaternion.clone(), b = this.poseArme(pose), lui = pose.startsWith('lui') || pose === 'tenuLui';
    if (lui) for (const [i, m] of this.mains.entries()) m.but = b.p.clone().add(new THREE.Vector3(i === 0 ? -0.12 : 0.16, -0.055, 0).applyQuaternion(b.q));
    else for (const m of this.mains) m.but = null;
    if (pose === 'repos') son.poser();
    await this.regie.animer(duree, k => {
      const s = k * k * (3 - 2 * k);
      this.arme.position.lerpVectors(de, b.p, s); this.arme.position.y += Math.sin(Math.PI * s) * 0.05; this.arme.quaternion.slerpQuaternions(q, b.q, s);
      this.arme.getObjectByName('ombre')!.visible = s > 0.95 && pose === 'repos';
    });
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
    const base = this.arme.position.clone();
    void this.regie.animer(0.35, k => { this.arme.position.copy(base).addScaledVector(d, -0.12 * Math.sin(Math.PI * Math.min(1, k * 1.6)) * (1 - k)); });
  }
  private particule(p: THREE.Vector3, vit: THREE.Vector3, sang: boolean): void {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tachePart, color: sang ? 0x4a0502 : 0x4a4436, transparent: true, depthWrite: false, opacity: sang ? 1 : 0.35 }));
    s.position.copy(p); s.scale.setScalar(sang ? 0.05 + Math.random() * 0.09 : 0.14); this.scene.add(s); this.fumees.push({ s, vie: 1, vit, sang });
  }
  /** Le croupier prend la décharge : sa tête part en arrière, l'écran se brouille. */
  async toucher(mortel: boolean): Promise<void> {
    const o = this.oeilMonde();
    for (let i = 0; i < 26; i++) this.particule(o, new THREE.Vector3((Math.random() - 0.5) * 1.6, Math.random() * 1.5, (Math.random() - 0.3) * 1.4), true);
    this.vitre.visible = true; son.gresiller();
    await this.regie.animer(0.16, k => { this.tete.rotation.x = -0.75 * k; this.tete.position.z = -1.0 - 0.10 * k; });
    if (mortel) { await this.regie.animer(0.9, k => { this.tete.rotation.x = -0.75 + 1.5 * k * k; this.vitre.material.uniforms['neige'].value = 1 - 0.95 * k; }); return; }
    await this.regie.attendre(0.7);
    await this.revenir();
  }
  async revenir(): Promise<void> {
    const r = this.tete.rotation.x, z = this.tete.position.z; son.tele();
    await this.regie.animer(0.8, k => { const s = k * k * (3 - 2 * k); this.tete.rotation.x = r * (1 - s); this.tete.position.z = z + (-1.0 - z) * s; this.vitre.visible = Math.random() > k; });
    this.vitre.visible = false; this.vitre.material.uniforms['neige'].value = 1;
  }

  oeilMonde(): THREE.Vector3 { return this.oeil.getWorldPosition(new THREE.Vector3()); }
  get positionArme(): THREE.Vector3 { return this.arme.position; }

  // ---------- à chaque image
  animer(t: number, dt: number): void {
    this.temps.value = t;
    this.eclair = Math.max(0, this.eclair - dt * 7);
    const l = this.courant.value * vaciller(t, 3, 2.75), feu = this.eclair ** 2;
    for (const g of GROUPES) { const u = this.mats[g].uniforms; u['vive'].value = l + feu * 5; u['fond'].value = 1 + feu * 3; }
    this.halo.material.opacity = 0.65 * Math.max(0, l);
    this.oeil.material.uniforms['vive'].value = l + feu * 2;
    this.flamme.visible = this.eclair > 0.05; this.flamme.scale.setScalar(0.35 + 1.3 * this.eclair); this.flamme.material.opacity = this.eclair;
    this.pales.rotation.z = -t * 1.7;

    for (let i = this.fumees.length - 1; i >= 0; i--) {
      const f = this.fumees[i];
      f.vie -= dt * (f.sang ? 1.1 : 0.55); f.s.position.addScaledVector(f.vit, dt);
      if (f.sang) f.vit.y -= dt * 4.5; else { f.vit.multiplyScalar(1 - dt * 2.2); f.s.scale.addScalar(dt * 0.35); }
      f.s.material.opacity = (f.sang ? 1 : 0.32) * Math.max(0, f.vie);
      if (f.vie <= 0) { f.s.removeFromParent(); this.fumees.splice(i, 1); }
    }

    // mains : elles suivent le fusil quand il le tient, au bout de bras trop longs
    for (const [i, m] of this.mains.entries()) {
      const but = m.but ? m.but.clone().sub(m.prise) : m.base;
      m.g.position.lerp(but, 1 - Math.exp(-dt * 7));
      const loin = m.g.position.distanceTo(m.base) > 0.02;
      m.g.position.y += m.but ? 0 : Math.max(0, Math.sin(t * 0.9 + i * 2)) * 0.0006;
      m.g.getObjectByName('ombre')!.visible = !loin; m.bras.visible = loin;
      if (loin) {
        const poignet = m.g.position.clone().add(v(0.04 * (i ? -1 : 1), 0.02, 0.09)), d = m.coude.clone().sub(poignet), n = d.length();
        m.bras.position.copy(poignet).addScaledVector(d, 0.5); m.bras.scale.set(1, n + 0.06, 1); m.bras.quaternion.setFromUnitVectors(HAUT, d.normalize().negate());
      }
    }

    // regard et clignements
    const but = this.cible ?? new THREE.Vector3(this.regie.pointeur.x * 0.9, 0.55 + this.regie.pointeur.y * 0.8, 1.0);
    this.regard.lerp(but, 1 - Math.exp(-dt * 9));
    this.oeil.lookAt(this.regard);
    this.clin -= dt; if (this.clin < -0.13) this.clin = 1.5 + Math.random() * 4;
    this.objets['paupiere'].visible = this.clin < 0 || this.paupiereFermee > 0;
    if (!this.vitre.visible) { this.tete.rotation.z = Math.sin(t * 0.55) * 0.018; this.tete.rotation.y = -this.regard.x * 0.10; }
  }
}
