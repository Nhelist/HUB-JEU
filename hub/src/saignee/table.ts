// La table de La Saignée : ce qu'on voit et ce qui bouge. Aucune règle ici.
import * as THREE from 'three';
import { image, SOMMETS, v, vaciller, type P3 } from '../cuisson';
import { MOBILES, Plateau, type Morceau, type PlanCommun } from '../plateau';
import { son } from '../son';
import { INSTRUMENTS, type Camp, type Instrument } from './regles';

export interface PlanSaignee extends PlanCommun {
  slots: Record<Camp, [number, number][]>; objets: Record<Instrument, [number, number]>; bocaux: Record<Camp, [number, number]>;
  /** Rayon et hauteur d'un bocal. */
  bocal: [number, number]; paquet: [number, number]; lampes: [number, number][]; vues: Record<'jeu' | 'assis' | 'table', [P3, P3]>;
}

const FIXES = ['plateau', 'table', 'fondS', 'coteG', 'coteD', 'salle', 'corps'];
const GROUPES = [...FIXES, ...MOBILES, ...INSTRUMENTS];
const LC = 0.112, HC = 0.161, EP = 0.0016;
const CAMPS: Camp[] = ['joueur', 'croupier'];
const RANGEE: Record<Camp, number> = { joueur: -0.40, croupier: 0.17 };

interface Carte extends Morceau { retournee: boolean }
interface Bocal { sang: THREE.Mesh; matiere: THREE.ShaderMaterial; niveau: number }

export class Table extends Plateau<PlanSaignee> {
  protected override manche = 0x5a5844;
  private planche!: THREE.Texture;
  private readonly cartes: Record<Camp, Carte[]> = { joueur: [], croupier: [] };
  private readonly poses: Record<Camp, Morceau[]> = { joueur: [], croupier: [] };
  private readonly bocaux = {} as Record<Camp, Bocal>;
  private readonly paquet: THREE.Object3D[] = [];
  private ombrePaquet!: THREE.Mesh;
  private readonly matieres: THREE.MeshBasicMaterial[] = [];
  private readonly halos: THREE.Sprite[] = [];

  async charger(reduit: boolean, avance: (k: number) => void): Promise<void> {
    const [planche] = await Promise.all([image('saignee/cartes.webp'), this.preparer('saignee', GROUPES, FIXES, reduit, avance)]);
    this.planche = planche; planche.colorSpace = THREE.SRGBColorSpace;
    for (const x of INSTRUMENTS) this.objets[x].removeFromParent();
    this.halo.removeFromParent();
    for (const [x, y] of this.plan.lampes) { const h = this.creerHalo(0xdcffd0, 0.34); h.position.copy(v(x, y, 1.35)); this.halos.push(h); }
    for (const c of CAMPS) this.creerBocal(c);
    for (let i = 0; i < 11; i++) { const c = this.creerCarte(0); c.position.copy(v(...this.plan.paquet, EP * (i + 0.5))); c.rotation.set(0, Math.sin(i * 5) * 0.05, Math.PI); this.scene.add(c); this.paquet.push(c); }
    this.ombrePaquet = this.creerOmbre(LC * 1.25, HC * 1.2, 0, ...this.plan.paquet); this.scene.add(this.ombrePaquet);
  }

  // ---------- bocaux
  private creerBocal(c: Camp): void {
    const [x, y] = this.plan.bocaux[c], [r, h] = this.plan.bocal, matiere = new THREE.ShaderMaterial({
      uniforms: { vive: { value: 1 }, haut: { value: h } }, vertexShader: SOMMETS,
      fragmentShader: /* glsl */ `uniform float vive, haut; varying vec3 vPos; varying vec2 vUv;
        void main() { vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos))), oeil = normalize(cameraPosition - vPos); float dessus = step(0.8, n.y);
          float reflet = pow(max(dot(reflect(-oeil, n), normalize(vec3(0.1, 0.7, 0.45))), 0.0), 18.0);
          vec3 c = mix(vec3(0.050, 0.0035, 0.002), vec3(0.17, 0.011, 0.006), dessus) * (0.45 + 0.8 * clamp(vPos.y / haut, 0.0, 1.0));
          gl_FragColor = vec4(c * (0.25 + 0.95 * vive) + reflet * 0.10 * vive, 1.0); }`,
    });
    const sang = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.94, r * 0.94, 1, 40), matiere); sang.position.copy(v(x, y, 0.012));
    const verre = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h - 0.01, 40, 1, true), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 n, o; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; o = -p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying vec3 n, o; void main() { float k = abs(dot(normalize(n), normalize(o))); vec3 m = normalize(n); float r = smoothstep(0.90, 0.98, dot(m, normalize(vec3(-0.45, 0.0, 0.9)))) * 0.10; gl_FragColor = vec4(vec3(0.62, 0.72, 0.55) * (0.012 + 0.14 * pow(1.0 - k, 3.0) + r), 1.0); }',
    }));
    verre.position.copy(v(x, y, 0.010 + h / 2)); verre.renderOrder = 3;
    this.scene.add(sang, verre, this.creerOmbre(r * 2.6, r * 2.6, 0, x, y));
    this.bocaux[c] = { sang, matiere, niveau: 0 }; this.niveler(c, 1);
  }
  private niveler(c: Camp, niveau: number): void {
    const b = this.bocaux[c], h = Math.max(0.0008, (this.plan.bocal[1] - 0.022) * niveau);
    b.niveau = niveau; b.sang.scale.y = h; b.sang.position.y = 0.012 + h / 2; b.sang.visible = niveau > 0;
  }
  /** Le bocal se vide (ou se remplit) jusqu'à `niveau`, de 0 à 1. */
  async saigner(c: Camp, niveau: number, duree = 1.3): Promise<void> {
    const de = this.bocaux[c].niveau;
    if (de === niveau) return;
    son.couler();
    await this.regie.animer(duree, k => this.niveler(c, de + (niveau - de) * k * k * (3 - 2 * k)));
  }

  // ---------- cartes
  private creerCarte(n: number): THREE.Object3D {
    const face = (k: number): THREE.Mesh => {
      const g = new THREE.PlaneGeometry(LC, HC), uv = g.attributes.uv, x = k % 4, y = Math.floor(k / 4);
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i)) / 4, (y + 1 - uv.getY(i)) / 3);
      const m = new THREE.MeshBasicMaterial({ map: this.planche }); this.matieres.push(m);
      return new THREE.Mesh(g, m);
    };
    const g = new THREE.Group(), a = face(n), b = face(0);
    a.rotation.x = -Math.PI / 2; a.position.y = EP / 2; b.rotation.set(Math.PI / 2, 0, 0); b.position.y = -EP / 2;
    g.add(a, b);
    return g;
  }
  /** La carte cachée de chacun est un peu à l'écart, à gauche. */
  private place(c: Camp, i: number, n: number): THREE.Vector3 {
    const pas = Math.min(LC + 0.012, 0.60 / Math.max(1, n - 1)), x = -0.05 + (i - (n - 1) / 2) * pas - (i === 0 ? 0.02 : 0);
    return v(x, RANGEE[c], 0.003 + i * 0.0022);
  }
  private async ranger(c: Camp): Promise<void> {
    const l = this.cartes[c];
    await Promise.all(l.map((m, i) => this.voler(m, this.place(c, i, l.length), 0.22, 0)));
  }
  private async retourner(m: Carte, dos: boolean, duree = 0.35): Promise<void> {
    if (m.retournee === dos) return;
    m.retournee = dos; son.carte();
    const de = m.o.rotation.z, y = m.o.position.y, vol = m.vol;
    await this.regie.animer(duree, k => { const s = k * k * (3 - 2 * k); m.o.rotation.z = de + ((dos ? Math.PI : 0) - de) * s; if (m.vol === vol) m.o.position.y = y + Math.sin(Math.PI * s) * 0.075; });
  }
  async distribuer(c: Camp, valeur: number, cachee: boolean): Promise<void> {
    const o = this.creerCarte(valeur), ombre = this.creerOmbre(LC * 1.1, HC * 1.1), m: Carte = { o, ombre, retournee: true }, l = this.cartes[c];
    this.scene.add(o, ombre); this.placer(m, v(...this.plan.paquet, 0.016)); o.rotation.z = Math.PI;
    l.push(m); son.carte();
    this.epaisseur(-1);
    await Promise.all([this.voler(m, this.place(c, l.length - 1, l.length), 0.34, 0.09, (Math.random() - 0.5) * 0.09, false), ...l.slice(0, -1).map((x, i) => this.voler(x, this.place(c, i, l.length), 0.3, 0))]);
    if (!cachee) await this.retourner(m, false, 0.26);
  }
  /** La dernière carte visible retourne dans le paquet. */
  async reprendre(c: Camp): Promise<void> {
    const m = this.cartes[c].pop()!;
    await this.retourner(m, true, 0.25);
    await this.voler(m, v(...this.plan.paquet, 0.016), 0.35, 0.10, 0, false); this.retirerCarte(m); this.epaisseur(1);
    await this.ranger(c);
  }
  /** Montre la carte cachée du croupier ; elle reste visible jusqu'à la fin de la donne. */
  async devoiler(): Promise<void> { const m = this.cartes.croupier[0]; if (m) await this.retourner(m, false, 0.5); }
  async ramasser(): Promise<void> {
    const l = CAMPS.flatMap(c => this.cartes[c].splice(0));
    if (l.length) son.carte();
    await Promise.all(l.map(async m => { void this.retourner(m, true, 0.2); await this.voler(m, v(...this.plan.paquet, 0.016), 0.4, 0.06, 0, false); this.retirerCarte(m); }));
    this.refaire();
  }
  private retirerCarte(m: Carte): void {
    this.retirer(m);
    m.o.traverse(x => { if (x instanceof THREE.Mesh) { x.geometry.dispose(); x.material.dispose(); this.matieres.splice(this.matieres.indexOf(x.material), 1); } });
  }
  private refaire(): void { for (const p of [...this.paquet, this.ombrePaquet]) p.visible = true; }
  private epaisseur(sens: 1 | -1): void {
    const l = sens < 0 ? [...this.paquet].reverse().find(p => p.visible) : this.paquet.find(p => !p.visible);
    if (l) l.visible = sens > 0;
    this.ombrePaquet.visible = this.paquet[0].visible;
  }

  // ---------- instruments
  private placeInstrument(c: Camp, i: number): THREE.Vector3 { return v(...this.plan.slots[c][i], 0.002); }
  async donner(c: Camp, x: Instrument): Promise<void> {
    const m = this.morceau(x, this.plan.objets[x], 0.12), l = this.poses[c];
    m.o.rotation.y = c === 'joueur' ? 0 : Math.PI; m.o.position.copy(v(0, 0.45, 0.45)); l.push(m);
    await this.voler(m, this.placeInstrument(c, l.length - 1), 0.36, 0.12); son.metal();
  }
  soulever(i: number, k: number): void { const m = this.poses.joueur[i]; if (m) this.lever(m, k > 0); }
  async employer(de: Camp, rang: number, vers: P3, pendant: () => Promise<void>): Promise<void> {
    const [m] = this.poses[de].splice(rang, 1);
    son.metal();
    await this.voler(m, v(...vers), 0.5, 0.10);
    await pendant();
    await this.empocher(m, de === 'croupier');
    await Promise.all(this.poses[de].map((x, i) => this.voler(x, this.placeInstrument(de, i), 0.2, 0)));
  }
  vider(): void { for (const c of CAMPS) { this.poses[c].splice(0).forEach(m => this.retirer(m)); this.cartes[c].splice(0).forEach(m => this.retirerCarte(m)); } this.refaire(); }

  /** Le croupier tend la main vers un point de la table, ou la ramène. */
  tendre(vers: P3 | null): void { this.mains[0].but = vers && v(...vers); }

  // ---------- à chaque image
  animer(t: number, dt: number): void {
    const l = this.courant.value * vaciller(t, 11, 2.8);
    this.eclairer(l, 1); this.animerCommun(t, dt, l, l);
    for (const m of this.matieres) m.color.setRGB(0.10 + 0.40 * l, 0.11 + 0.42 * l, 0.09 + 0.36 * l);
    for (const c of CAMPS) this.bocaux[c].matiere.uniforms['vive'].value = l;
    for (const h of this.halos) h.material.opacity = 0.5 * Math.max(0, l);
  }
}
