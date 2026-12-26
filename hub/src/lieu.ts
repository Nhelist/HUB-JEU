// Le décor : charge les formes et les images de lumière calculées dans Blender, puis anime ce qui bouge.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { chargerDecor, image, LUMIERE, parMatrice, tache, v, vaciller, verre, type P3 } from './cuisson';
import { chaise, copier, separer, Tetes, varier } from './allures';
import { Ecran } from './ecrans';
import { Enseigne } from './enseignes';
import { Neon } from './neon';
import { seuil } from './seuil';
import { Traces } from './souvenirs';
import type { Allure } from './multi/salon';
import type { NomJeu } from './multi/jeu';

export interface Plan {
  porte: number[]; touches: [number, number][]; digicode: [number, number]; leviers: [number, number][]; armoire: [number, number];
  lampe: P3; ampoule: P3; lampeCave: P3; tele: number[][]; table: P3; portes: number[];
  /** L'écran au-dessus de chaque porte : où il est, et comment son image s'y pose. */
  /** Le milieu de chaque lettre du néon de la rue. */
  neon: P3[];
  enseignes: P3[]; ecrans: number[][][];
  /** Les quatre chaises (x, y, tour) : la nôtre, puis celles d'en face, de gauche à droite. */
  chaises: P3[];
  cave: { yc: number; yf: number; zc: number; xg: number; xd: number }; escalier: { y1: number; yb: number; n: number; h: number; g: number };
  fenetre: [number, number]; rl: number; lr: number; vues: Record<string, [P3, P3]>;
}

const RUE = ['rueG', 'rueD', 'rueF', 'rueS', 'rue', 'enseigne', 'digicode', 'armoire', 'levier'];
const PASSAGE = ['porte', 'volet', 'escG', 'escD', 'escalier'];
const INVITES = ['invite0', 'invite1', 'invite2'];            // de gauche à droite
const CAVE = ['caveE', 'caveF', 'caveG', 'caveD', 'caveS', 'caveP', 'cave', 'tele', 'chaise0', ...[0, 1, 2, 3].flatMap(i => [`porteJeu${i}`, `enseigne${i}`]), ...INVITES];
const JEUX_PORTES: NomJeu[] = ['cafards', 'doigts', 'chevrotine', 'menteur'];
const NEONS = ['rueG', 'rueD', 'rueF', 'rueS', 'rue', 'enseigne', 'porte', 'volet', 'digicode', 'armoire'];
const CUITS = [...RUE, ...PASSAGE, ...CAVE];
const lampeDe = (n: string): 'rue' | 'escalier' | 'cave' => (RUE.includes(n) || n === 'porte' || n === 'volet' ? 'rue' : PASSAGE.includes(n) ? 'escalier' : 'cave');

export class Lieu {
  readonly scene = new THREE.Scene();
  readonly tele = new Ecran(640, 512);
  readonly afficheur = new Ecran(320, 112);
  readonly porte = new THREE.Group();
  /** Une porte par jeu, de gauche à droite. */
  readonly portesJeu = [new THREE.Group(), new THREE.Group(), new THREE.Group(), new THREE.Group()];
  /** Les autres joueurs, de gauche à droite. */
  private readonly corps = INVITES.map(() => new THREE.Group());
  /** Les corps modelés, tête à part, et la place où chacun a été modelé. */
  private modeles!: { corps: THREE.BufferGeometry; tete: THREE.BufferGeometry; siege: THREE.Matrix4 }[];
  private readonly habits = ['', '', ''];
  /** Les têtes éclairées en direct. */
  private readonly speciales = new Set<THREE.ShaderMaterial>();
  traces!: Traces;
  readonly leviers: THREE.Object3D[] = [];
  /** Intensité voulue des ampoules, avant vacillement. */
  readonly courant = { rue: 1, escalier: 1, cave: 1 };
  /** Objets surlignés au survol : nom -> 0 à 1. */
  readonly survol: Record<string, number> = {};
  /** Le même, mais qui s'allume et s'éteint en douceur. */
  private readonly eclat: Record<string, number> = {};
  volet = 0;
  /** À vrai, les écrans des portes montrent des yeux qui suivent `regardPortes`. */
  yeux = false;
  readonly regardPortes = new THREE.Vector2();
  /** Lueur du ciel et des fenêtres dans la rue : 0, il ne reste que l'enseigne et la lampe. */
  nuit = 1;
  neon!: Neon;
  /** Force l'enseigne (0 éteinte, 1 normale), ou null pour la laisser grésiller seule. */
  set enseigne(x: number | null) { this.neon.force = x; }
  teleAllumee = 0;
  /** À 1, les autres joueurs te fixent, sans bouger. */
  devant = 0;
  plan!: Plan;

  private mats: Record<string, THREE.ShaderMaterial> = {};
  objets: Record<string, THREE.Mesh> = {};
  private readonly zoneRue = new THREE.Group();
  private readonly zoneCave = new THREE.Group();
  private readonly halos: { m: THREE.SpriteMaterial; b: THREE.MeshBasicMaterial | null; q: keyof Lieu['courant'] | 'neon' | null; f: number }[] = [];
  private readonly temps = { value: 0 };
  private readonly pluieLampe = { value: 1 }; private readonly pluieNeon = { value: 1 };
  private readonly enseignes = [0, 1, 2, 3].map(i => { const e = new Enseigne(i); return { e, verre: verre(e.texture, this.temps) }; });
  private voletObjet!: THREE.Mesh;
  private oeil!: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private verre!: THREE.ShaderMaterial;
  private guetteur!: THREE.Mesh; private rideau!: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  /** Silhouette debout, prêtée aux jeux solo. */
  invite!: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  vitreTele!: THREE.Mesh;
  /** Ce qui s'allume sur le digicode. */
  readonly ecransRue: THREE.Mesh[] = [];
  private reflet!: Reflector;
  private regard = { x: 0, y: 0 };
  private clin = 2;

  async charger(reduit: boolean, avance: (part: number) => void): Promise<void> {
    const [decor, flaques] = await Promise.all([
      chargerDecor<Plan>('lieu', CUITS, { reduit, avance, retournes: ['rueS'], neons: NEONS, gain: g => (CAVE.includes(g) ? 1.9 : g === 'armoire' || g === 'levier' ? 2.6 : 1.25) }),
      image('lieu/flaques.webp', true),
    ]);
    this.plan = decor.plan; this.objets = decor.objets; this.mats = decor.mats;
    this.scene.background = new THREE.Color(0x010202);
    this.scene.add(this.zoneRue, this.zoneCave);
    for (const nom of RUE) if (nom !== 'rueS' && nom !== 'levier') this.zoneRue.add(this.objets[nom]);
    for (const nom of ['escG', 'escD', 'escalier']) this.scene.add(this.objets[nom]);
    for (const nom of CAVE) if (!nom.startsWith('porteJeu') && !INVITES.includes(nom)) this.zoneCave.add(this.objets[nom]);

    this.neon = new Neon(this.objets['neon'], this.plan.neon); this.zoneRue.add(this.neon.groupe);
    this.poserPortes();
    this.modeles = INVITES.map((nom, i) => {
      const [x, y] = this.plan.chaises[i + 1], g = this.corps[i], { geometry } = this.objets[nom], { corps, tete } = separer(geometry, this.plan.cave.zc);
      g.position.copy(v(x, y, this.plan.cave.zc + 0.5)); g.visible = false; this.zoneCave.add(g);
      return { corps: copier(geometry, corps), tete: copier(geometry, tete), siege: this.siegeDe(i) };
    });
    this.traces = new Traces(this.plan.table, [2.86, this.plan.cave.yf - 0.03, this.plan.cave.zc + 1.86], this.portesJeu.map((g, i) => ({ g, x: this.plan.portes[i], y: this.plan.cave.yf - 0.052, z: this.plan.cave.zc + 1.22, jeu: JEUX_PORTES[i] }))); this.zoneCave.add(this.traces.groupe);
    this.poserSol(flaques);
    await this.poserOeil();
    this.poserEcrans();
    this.poserLampes();
    this.poserSilhouettes();
    this.poserPluie();
    for (const [x] of this.plan.leviers) {
      const l = this.objets['levier'].clone(); l.position.x = x - this.plan.leviers[0][0];
      this.leviers.push(l); this.zoneRue.add(l);
    }
  }

  /** Accroche un battant à sa charnière pour pouvoir le faire tourner. */
  private charniere(groupe: THREE.Group, pivot: THREE.Vector3, ...pieces: THREE.Object3D[]): void {
    groupe.position.copy(pivot);
    for (const p of pieces) { p.position.sub(pivot); groupe.add(p); }
  }

  private poserPortes(): void {
    const [px, pl] = this.plan.porte, { cave, portes } = this.plan;
    this.voletObjet = this.objets['volet'];
    this.charniere(this.porte, v(px - pl / 2, 0.05, 0), this.objets['porte'], this.voletObjet);
    this.scene.add(this.porte); this.zoneRue.add(seuil(this.objets['rue'], this.objets['escalier'], px, pl, this.plan.porte[2]));
    this.portesJeu.forEach((g, i) => {
      this.charniere(g, v(portes[i] - 0.47, cave.yf + 0.03, 0), this.objets[`porteJeu${i}`]);
      this.zoneCave.add(g);
      // derrière chaque porte : le noir
      const noir = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.2), new THREE.MeshBasicMaterial({ color: 0x050101 }));
      noir.position.copy(v(portes[i], cave.yf + 1.1, cave.zc + 1.05)); this.zoneCave.add(noir);
    });
  }

  private poserSol(flaques: THREE.Texture): void {
    const { rl, lr } = this.plan;
    this.reflet = new Reflector(new THREE.PlaneGeometry(2 * rl, lr), {
      textureWidth: 640, textureHeight: 640, clipBias: 0.002, multisample: 0,
      shader: {
        name: 'SolMouille',
        uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
        vertexShader: /* glsl */ `uniform mat4 textureMatrix; varying vec4 vProj; varying vec2 vUv; varying vec3 vPos;
          void main() { vUv = uv; vPos = (modelMatrix * vec4(position, 1.0)).xyz; vProj = textureMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `uniform sampler2D tDiffuse, flaques; uniform float temps; varying vec4 vProj; varying vec2 vUv; varying vec3 vPos;
          ${LUMIERE}
          float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          vec2 goutte(vec2 p, float k) { // ronds des gouttes de pluie
            vec2 c = floor(p), f = fract(p) - 0.5; float t = fract(temps * 0.9 + h(c + k)); vec2 o = vec2(h(c + k + floor(temps * 0.9 + h(c + k))), h(c * 1.7 + k)) * 0.6 - 0.3;
            float d = length(f - o); return normalize(f - o + 1e-4) * sin((d - t * 0.42) * 62.0) * exp(-abs(d - t * 0.42) * 26.0) * (1.0 - t); }
          void main() {
            float eau = texture2D(flaques, vUv).r; vec3 base = lumiere(vUv);
            vec2 onde = goutte(vPos.xz * 3.1, 1.0) + goutte(vPos.xz * 4.7 + 3.3, 5.0);
            vec2 u = vProj.xy / vProj.w + onde * 0.012 * eau;
            float grain = dot(base, vec3(6.0)); vec3 r = vec3(0.0);
            for (int i = -3; i <= 3; i++) r += texture2D(tDiffuse, u + vec2(0.0016 * float(i) * (1.0 - eau), (0.0035 + 0.012 * (1.0 - eau)) * float(i))).rgb;
            float rasant = pow(1.0 - clamp(normalize(cameraPosition - vPos).y, 0.0, 1.0), 2.0);
            gl_FragColor = vec4(base + r / 7.0 * (eau * (0.12 + 0.75 * rasant) + (1.0 - eau) * 0.30 * rasant * clamp(grain, 0.15, 1.0)), 1.0);
          }`,
      },
    });
    const m = this.reflet.material as THREE.ShaderMaterial;
    m.defines = { NEON: '' }; Object.assign(m.uniforms, this.mats['rueS'].uniforms, { flaques: { value: flaques }, temps: this.temps });
    this.reflet.rotation.x = -Math.PI / 2;
    this.reflet.position.set(0, 0, lr / 2);
    this.zoneRue.add(this.reflet);
    this.objets['rueS'].removeFromParent();
  }

  private async poserOeil(): Promise<void> {
    const [px, , , jz] = this.plan.porte, t = await image('images/oeil.webp');
    t.colorSpace = THREE.SRGBColorSpace;
    t.repeat.set(1 / 14, -1); t.offset.set(0, 1);
    this.oeil = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.325), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
    this.oeil.position.copy(v(px, 0.13, jz + 0.03));
    const noir = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.6), new THREE.MeshBasicMaterial({ color: 0x040202 }));
    noir.position.set(0, 0, -0.02); this.oeil.add(noir);
    this.scene.add(this.oeil);
  }

  private poserEcrans(): void {
    const { digicode, tele } = this.plan;
    const d = new THREE.Mesh(new THREE.PlaneGeometry(0.235, 0.082), new THREE.MeshBasicMaterial({ map: this.afficheur.texture }));
    d.position.copy(v(digicode[0], -0.1175, digicode[1] + 0.185)); this.zoneRue.add(d); this.ecransRue.push(d);

    this.verre = verre(this.tele.texture, this.temps);
    this.zoneCave.add(this.vitreTele = this.creerVitre(tele, this.verre));
    this.plan.ecrans.forEach((m, i) => this.zoneCave.add(this.creerVitre(m, this.enseignes[i].verre)));
  }
  /** Verre bombé, posé dans l'ouverture d'une télé. */
  private creerVitre(tele: number[][], matiere: THREE.ShaderMaterial): THREE.Mesh {
    const g = new THREE.PlaneGeometry(1, 1, 16, 12), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i) * 2, b = p.getY(i) * 2, q = parMatrice(tele, -0.09 + a * 0.465, 1.68 - 0.09 * (1 - 0.5 * (a * a + b * b)), 1.33 + b * 0.375);
      p.setXYZ(i, q.x, q.y, q.z);
    }
    return new THREE.Mesh(g, matiere);
  }

  private poserLampes(): void {
    const map = tache();
    const ajouter = (p: THREE.Vector3, couleur: number, taille: number, q: keyof Lieu['courant'] | 'neon' | null, f: number, zone: THREE.Object3D, rayon = 0.035) => {
      const m = new THREE.SpriteMaterial({ map, color: couleur, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
      const s = new THREE.Sprite(m); s.position.copy(p); s.scale.setScalar(taille); zone.add(s);
      let b: THREE.MeshBasicMaterial | null = null;
      if (rayon) {
        b = new THREE.MeshBasicMaterial({ color: couleur });
        const o = new THREE.Mesh(new THREE.SphereGeometry(rayon, 16, 12), b); o.position.copy(p); o.scale.y = 1.25; zone.add(o);
      }
      this.halos.push({ m, b, q, f });
    };
    const { lampe, ampoule, lampeCave, enseignes, porte } = this.plan;
    ajouter(v(lampe[0], lampe[1], lampe[2] + 0.01), 0xffd69a, 1.9, 'rue', 0.8, this.zoneRue);
    ajouter(v(porte[0], -0.5, 3.22), 0xff2a12, 3.4, 'neon', 0.30, this.zoneRue, 0);
    ajouter(v(ampoule[0], ampoule[1], ampoule[2]), 0xffc67c, 1.2, 'escalier', 0.75, this.scene, 0.03);
    ajouter(v(lampeCave[0], lampeCave[1], lampeCave[2]), 0xffd08a, 1.3, 'cave', 0.75, this.zoneCave);
    enseignes.forEach(l => ajouter(v(...l), 0x6fae4c, 1.3, null, 0.10, this.zoneCave, 0));
    // cône de lumière sale sous la lampe de la ruelle
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 1.25, 2.4, 40, 1, true), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { f: { value: 1 } },
      vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 n, w; void main() { vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; w = -p.xyz; gl_Position = projectionMatrix * p; }`,
      fragmentShader: /* glsl */ `uniform float f; varying vec2 vUv; varying vec3 n, w; void main() { float a = pow(abs(dot(normalize(n), normalize(w))), 2.0); gl_FragColor = vec4(vec3(1.0, 0.78, 0.45) * a * pow(vUv.y, 1.8) * 0.055 * f, 1.0); }`,
    }));
    cone.position.copy(v(lampe[0], lampe[1], lampe[2] - 1.2)); cone.name = 'cone'; this.zoneRue.add(cone);
  }

  private poserSilhouettes(): void {
    const { fenetre, table, lampeCave, cave } = this.plan;
    this.guetteur = this.objets['guetteur'];
    this.guetteur.material = new THREE.MeshBasicMaterial({ color: 0x030201 });
    this.zoneRue.add(this.guetteur);
    // tant que la ruelle est éteinte, la fenêtre l'est aussi
    this.rideau = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.02), new THREE.MeshBasicMaterial({ color: 0x050202, transparent: true }));
    this.rideau.position.copy(v(fenetre[0], 0.015, fenetre[1])); this.zoneRue.add(this.rideau);
    let g = this.guetteur.geometry.clone();
    for (const nom of Object.keys(g.attributes)) if (nom !== 'position') g.deleteAttribute(nom);
    g = mergeVertices(g, 1e-4); g.computeVertexNormals();
    g.translate(-(fenetre[0] + 0.04), -(fenetre[1] - 1.16 - 0.0), 0.55);
    this.invite = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { lampe: { value: v(...lampeCave) }, vive: { value: 1 } },
      vertexShader: /* glsl */ `varying vec3 n, p; void main() { n = mat3(modelMatrix) * normal; vec4 q = modelMatrix * vec4(position, 1.0); p = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }`,
      fragmentShader: /* glsl */ `uniform vec3 lampe; uniform float vive; varying vec3 n, p;
        void main() { vec3 l = lampe - p; float d = max(dot(normalize(n), normalize(l)), 0.0) / (0.4 + dot(l, l));
          gl_FragColor = vec4(vec3(0.085, 0.066, 0.036) * d * vive + vec3(0.0016, 0.0020, 0.0014), 1.0); }`,
    }));
    this.invite.position.copy(v(table[0] - 1.12, table[1] + 0.78, cave.zc)); this.invite.rotation.y = 0.9; this.invite.visible = false;
    this.zoneCave.add(this.invite);
  }

  private poserPluie(): void {
    const n = 520, p = new Float32Array(n * 6), a = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const x = (Math.random() - 0.5) * 3.4, z = 0.35 + Math.random() * 7.4, y = Math.random();
      p.set([x, y, z, x, y, z], i * 6); a.set([0, 1], i * 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('bout', new THREE.BufferAttribute(a, 1));
    const pluie = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { temps: this.temps, vive: this.pluieLampe, neon: this.pluieNeon },
      vertexShader: /* glsl */ `attribute float bout; uniform float temps; varying float a; varying vec3 q;
        void main() { float s = fract(position.y - temps * (1.25 + fract(position.x * 7.3) * 0.4)); vec3 p = vec3(position.x + 0.02 * bout, s * 5.4 + bout * 0.20, position.z); a = bout; q = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: /* glsl */ `uniform float vive, neon; varying float a; varying vec3 q;
        void main() { float d = distance(q, vec3(0.25, 2.4, 0.5)); float r = distance(q, vec3(0.25, 3.2, 0.6));
          gl_FragColor = vec4((vec3(0.9, 0.72, 0.45) * 0.34 * vive / (0.5 + d * d) + vec3(0.9, 0.1, 0.05) * 0.24 * neon / (0.6 + r * r) + vec3(0.010, 0.013, 0.013)) * (0.25 + a), 1.0); }`,
    }));
    pluie.frustumCulled = false; this.zoneRue.add(pluie);
  }

  /** Direction du regard dans le judas, de -1 à 1. */
  regarder(x: number, y: number): void { this.regard = { x, y }; }
  set guetteurVisible(oui: boolean) { this.guetteur.visible = oui; }
  get guetteurVisible(): boolean { return this.guetteur.visible; }
  /** Combien d'autres joueurs sont à table. */
  set presents(l: readonly (Allure | null)[]) { this.corps.forEach((g, i) => { const a = l[i] ?? null; g.visible = a !== null; if (a) void this.habiller(i, a); }); }
  /** Les chaises, de 0 à 2, où il manque une tête. */
  readonly sansTete = new Set<number>();
  corpsDe(i: number): THREE.Group { return this.corps[i]; }
  private siegeDe(i: number): THREE.Matrix4 { const [x, y, a] = this.plan.chaises[i + 1]; return chaise(x, y, this.plan.cave.zc, a - Math.PI); }
  /** Assoit quelqu'un sur la chaise `i`, avec la tête et le manteau qu'il a choisis. */
  async habiller(i: number, { tete, tenue }: Allure): Promise<void> {
    const cle = `${tete},${tenue}`, g = this.corps[i], ici = this.siegeDe(i); if (this.habits[i] === cle) return; this.habits[i] = cle;
    const vers = (m: THREE.Matrix4): THREE.Matrix4 => ici.clone().multiply(m.clone().invert()), corps = new THREE.Mesh(copier(this.modeles[tenue].corps, undefined, vers(this.modeles[tenue].siege)), varier(this.mats[INVITES[tenue]]));
    const crane = tete < INVITES.length ? new THREE.Mesh(copier(this.modeles[tete].tete, undefined, vers(this.modeles[tete].siege)), varier(this.mats[INVITES[tete]])) : await Tetes.creer(tete, ici, v(...this.plan.lampeCave));
    if (this.habits[i] !== cle) return;                      // on a changé d'avis pendant le chargement
    for (const o of [...g.children] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[]) { this.speciales.delete(o.material); o.geometry.dispose(); o.material.dispose(); o.removeFromParent(); }
    if (tete >= INVITES.length) { crane.material.uniforms['gain'].value = 1.35; this.speciales.add(crane.material); }
    crane.name = 'crane'; const cou = Tetes.moignon(ici, v(...this.plan.lampeCave)); cou.name = 'cou'; cou.visible = false; this.speciales.add(cou.material);
    for (const o of [corps, crane, cou]) { o.position.sub(g.position); g.add(o); }
  }
  /** Une fois assis, on ne voit plus sa propre chaise. */
  set assis(oui: boolean) { this.objets['chaise0'].visible = !oui; }

  animer(t: number, dt: number, oeilZ: number): void {
    this.temps.value = t;
    this.neon.animer(t, dt);
    const l = { neon: this.neon.niveau, rue: this.courant.rue * vaciller(t, 1, 2.35), escalier: this.courant.escalier * vaciller(t, 4, 2.5), cave: this.courant.cave * vaciller(t, 9, 2.72) };
    this.rideau.material.opacity = 1 - this.nuit; this.rideau.visible = this.nuit < 1;
    this.pluieLampe.value = Math.max(0, l.rue); this.pluieNeon.value = l.neon;
    for (const nom of CUITS) {
      this.eclat[nom] = (this.eclat[nom] ?? 0) + ((this.survol[nom] ?? 0) - (this.eclat[nom] ?? 0)) * (1 - Math.exp(-dt * 10));
      const u = this.mats[nom].uniforms, s = 1 + 0.55 * this.eclat[nom];
      u['vive'].value = l[lampeDe(nom)] * s; u['fond'].value = s * (NEONS.includes(nom) ? this.nuit : 1);
      if (u['neon']) u['neon'].value = l.neon * s;
    }
    this.corps.forEach((g, i) => { const c = g.getObjectByName('crane'), m = g.getObjectByName('cou'); if (c && m) { m.visible = this.sansTete.has(i); c.visible = !m.visible; } });
    for (const { uniforms: u } of this.speciales) u['vive'].value = l.cave;
    this.traces.animer(l.cave);
    this.enseignes.forEach(({ e, verre: { uniforms: u } }, i) => {
      if (this.zoneCave.visible) e.dessiner(t);
      e.regard = this.yeux ? [this.regardPortes.x, this.regardPortes.y] : null;
      const saute = Math.sin(t * 1.3 + i * 2.1) + Math.sin(t * 3.7 + i) > 1.93;      // de temps en temps, l'image se perd dans la neige
      u['marche'].value = 1.15 + 0.85 * this.eclat[`enseigne${i}`]; u['neige'].value = saute ? 0.8 : 0.10;
    });
    this.corps.forEach((g, i) => { const d = 1 - this.devant; g.rotation.set(0.008 * d * Math.sin(t * 1.3 + i * 2) + 0.10 * this.devant, 0.03 * d * Math.sin(t * 0.23 + i * 1.7) + [0.30, 0, -0.30][i] * this.devant, 0.006 * d * Math.sin(t * 0.61 + i)); });
    for (const h of this.halos) {
      const f = h.q ? l[h.q] : 1;
      h.m.opacity = h.f * Math.max(0, f);
      h.b?.color.setHex(h.m.color.getHex()).multiplyScalar(0.05 + 1.5 * Math.max(0, f));
    }
    const cone = this.zoneRue.getObjectByName('cone') as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    cone.material.uniforms['f'].value = l.rue;
    this.invite.material.uniforms['vive'].value = l.cave;
    this.verre.uniforms['marche'].value = this.teleAllumee;

    this.voletObjet.position.x = -this.porte.position.x + 0.40 * this.volet;
    this.oeil.visible = this.volet > 0.01;
    this.clin -= dt;
    if (this.clin < -0.2) this.clin = 1.8 + Math.random() * 3.5;
    const a = Math.round(((Math.atan2(this.regard.x, this.regard.y) / (2 * Math.PI) + 1) % 1) * 12) % 12;
    const pose = this.clin < -0.04 ? 12 : this.clin < 0.04 ? 13 : a;
    this.oeil.material.map!.offset.x = pose / 14;
    this.oeil.material.color.setRGB(0.95, 0.9, 0.75).multiplyScalar(0.75);

    this.zoneRue.visible = oeilZ < 2.4;                       // y de la scène : on ne calcule que ce qui peut se voir
    this.zoneCave.visible = oeilZ > 0.2 || this.porte.rotation.y > 0.02;
  }
}
