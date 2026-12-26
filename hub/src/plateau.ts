// Le croupier à tête de télé, commun à toutes les tables : ses bras, son œil, sa tête.
import * as THREE from 'three';
import { chargerDecor, image, parMatrice, v, verre, type P3 } from './cuisson';
import { fremir, Doigte } from './doigte';
import { OMBRE, type Morceau, type PlanTable } from './etabli';
import { Gestes, type Acteur, type Visage } from './gestes';
import { Interface } from './interface';
import { attacher, eclaircir, Membre, partsBras, partsHaut, type Prise, type Squelette } from './membres';
import { doux } from './regie';
import { Mains } from './mains';
import { derriere } from './derriere';
import { Nous } from './nous';
import { son } from './son';

export { HAUT, type Morceau, type PlanTable } from './etabli';
export interface PlanCommun extends PlanTable { oeil: [number, number, number, number]; ecran: number[][] }
/** Les morceaux du croupier qui bougent. */
export const MOBILES = ['tete', 'paupiere', 'mainD', 'mainG'];
/** Pièces petites ou à l'ombre, qu'il faut relever pour qu'on les voie. */
const SOMBRES: Record<string, number> = { tete: 1.7, paupiere: 1.7, revolver: 3, barillet: 3, insecte: 0.7, doigt: 3.4, hachoir: 3.2, gobelet: 2, dent: 2, main: 2.4, globe: 2, poupee: 1.7, cheveux: 2.8, crane: 2 };

/** Le haut de son cou. */
const PIVOT = v(0, 1.0, 0.36);
/** Les bras du croupier, d'après scene/croupier.py et la sculpture. `s` : 1 à droite de l'écran, -1 à gauche. */
const squelette = (s: number): Squelette => {
  const p = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x * s, y, z);
  return { epaule: p(0.40, 0.215, -1.045), coude: p(0.76, 0.17, -0.96), poignet: p(0.65, 0.058, -0.74), paume: p(0.45, 0.035, -0.53), doigts: p(-0.7, 0, 0.7), dedans: p(0, -1, 0) };
};

/** Ses doigts, d'après la même sculpture : le pouce, puis de l'index à l'auriculaire. */
const DOIGTS: P3[][] = [[[1.22, 1.06, 0.38], [1.36, 0.86, 0.36], [1.33, 0.66, 0.27], [1.21, 0.52, 0.19]], ...([[0.80, 1.24, 0.45, 1.05, 24], [0.93, 1.13, 0.48, 1.03, 36], [1.05, 1.02, 0.46, 1.04, 48], [1.15, 0.90, 0.41, 1.07, 60]] as const).map(([x, y, z, r, a]): P3[] => {
  const t = THREE.MathUtils.degToRad(a), d = [r * Math.sin(t) - x, r * Math.cos(t) - y, 0.20 - z], p = (k: number, h: number): P3 => [x + d[0] * k, y + d[1] * k, z + d[2] * k + h];
  return [p(0, 0), p(0.30, 0.17), p(0.78, 0.12), p(1, 0)];
})];
const doigte = (s: number, q: Squelette): Doigte => new Doigte(DOIGTS.map((l, i) => ({ j: l.map(([x, y, z]) => new THREE.Vector3(x / 2 * s, z / 2 - 0.142, -y / 2 - 0.03)), r: (i ? [0.054, 0.042, 0.033, 0.023] : [0.056, 0.048, 0.041, 0.028]).map(r => r / 2) })), q.doigts, q.dedans);

export class Plateau<Plan extends PlanCommun> extends Gestes<Plan> implements Acteur {
  readonly geant = true;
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
  /** De combien sa tête part en arrière quand il boit. */
  private bascule = 0; private voulue = 0;
  /** Nos mains, quand le jeu les montre. */
  protected nous: Nous | null = null;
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
    this.grouper(this.tete, PIVOT.clone(), this.objets['tete'], this.objets['paupiere'], this.oeil, this.vitre);
    this.scene.add(this.tete);

    // un manteau d'un seul morceau : ses manches suivent les bras
    const [d_, g_] = [1, -1].map(s => new Membre(squelette(s), doigte(s, squelette(s)), 1.5, new THREE.Vector3(0.75 * s, 0.45, 0.1)));
    for (const [nom, bras, s] of [['mainD', d_, 1], ['mainG', g_, -1]] as const) {
      const ombre = this.creerOmbre(0.5, 0.34, 0, 0.46 * s, 0.60); attacher(this.objets[nom], bras.os, partsBras(bras.s, 0.05, bras.doigte));
      this.scene.add(this.objets[nom], ombre); this.mains.push({ bras, ombre, leve: eclaircir(this.objets[nom], v(...this.plan.lampe)) });
    }
    const [hd, hg] = [partsHaut(d_.s, 0.13), partsHaut(g_.s, 0.13)], os = [d_.haut, d_.os[0], g_.haut, g_.os[0]];
    attacher(this.objets['corps'], os, p => [[0, 1, 2, 3], p.x > 0 ? [...hd(p), 0, 0] : [0, 0, ...hg(p)]]);

    this.poserCompteur();
    this.halo = this.creerHalo(0xffd08a, 0.9); this.halo.position.copy(v(...this.plan.lampe));
  }

  // ---------- il agit
  /** On le met en joue : ses doigts se crispent. De 0 à 1. */
  protected crispe = 0;
  get bras(): Membre[] { return this.mains.map(m => m.bras); }
  repos(b: Membre): THREE.Vector3 { return b.s.paume.clone(); }
  renverser(k: number): void { this.voulue = k; }
  visage(): Visage {
    const pt = (x: number, y: number, z: number): THREE.Vector3 => this.tete.localToWorld(v(x, y, z).sub(PIVOT)), q = this.tete.getWorldQuaternion(new THREE.Quaternion()), dir = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyQuaternion(q);
    return { bouche: pt(-0.045, 0.745, 0.375), oeil: pt(...(this.plan.oeil.slice(0, 3) as P3)), cou: v(0, 0.93, 0.36), avant: dir(0, 0, 1), droite: dir(-1, 0, 0), haut: dir(0, 1, 0), oreille: 0.33 };
  }
  /** La fumée ressort par les fentes de la télé. */
  souffle(): { p: THREE.Vector3; vers: THREE.Vector3 } { return { p: this.tete.localToWorld(v(-0.045 + (Math.random() - 0.5) * 0.3, 0.86, 0.80).sub(PIVOT)), vers: new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.55, 0.25) }; }

  /** Fait venir nos mains, éclairées par la lampe de la table. */
  protected async monterMains(): Promise<void> {
    this.nous = new Nous(await Mains.charger(), this.regie); this.scene.add(this.nous.corps);
    this.nous.nues.forEach(({ matieres }, i) => matieres.forEach((m, k) => { m.uniforms['lampe'].value.copy(v(...this.plan.lampe)); this.mats[`nous${i}${k}`] = m; }));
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

    // on hésite trop : il tambourine, par moments
    const attend = Interface.attente ? (performance.now() - Interface.attente) / 1000 : 0, impatience = THREE.MathUtils.smoothstep(attend, 9, 10) * THREE.MathUtils.smoothstep(Math.sin(attend * 0.9), -0.1, 0.2);
    for (const [i, { bras, ombre, leve }] of this.mains.entries()) {
      bras.repos.p.y = bras.s.paume.y + Math.max(0, Math.sin(t * 0.9 + i * 2)) * 0.0006;
      bras.repos.d = fremir(bras.doigte.repos, t, i * 0.5, i ? 0 : impatience, this.crispe); bras.avancer(dt); bras.plier(bras.ici);
      const { p } = bras.ici, haut = p.y - bras.s.paume.y; leve.value = THREE.MathUtils.smoothstep(haut, 0.01, 0.12); ombre.position.x = p.x; ombre.position.z = p.z;
      (ombre.material as THREE.MeshBasicMaterial).opacity = OMBRE * Math.max(0, 1 - haut * 4) * (p.z > -0.70 ? 1 : 0);
    }
    this.nous?.animer(dt); this.porterPieces();

    // regard et clignements
    const la = derriere(this.regie), but = la ?? this.cible ?? new THREE.Vector3(this.regie.pointeur.x * 0.9, 0.55 + this.regie.pointeur.y * 0.8, 1.0);
    this.regard.lerp(but, 1 - Math.exp(-dt * 9));
    this.oeil.lookAt(this.regard);
    this.clin -= dt; if (this.clin < -0.13) this.clin = 1.5 + Math.random() * 4;
    this.objets['paupiere'].visible = this.clin < 0 || this.paupiereFermee > 0;
    if (!this.vitre.visible) { const s = 1 - Math.exp(-dt * 6); this.tete.rotation.z += (Math.sin(t * 0.55) * 0.018 - this.tete.rotation.z) * s; this.tete.rotation.y += (-this.regard.x * (la ? 0.16 : 0.10) - this.tete.rotation.y) * s; this.bascule += (this.voulue - this.bascule) * s; this.tete.rotation.x = -0.42 * this.bascule; }
  }
}
