// La loge du veilleur : le gros moniteur, les six touches, la fiche, et la porte vitrée. Aucune règle ici.
import * as THREE from 'three';
import { chargerDecor, image, parMatrice, SOMMETS, tache, v, vaciller, type P3 } from '../cuisson';
import type { Regie } from '../regie';
import { son } from '../son';
import { Films } from './films';
import { CAMERAS, GENRES, type Camera, type Genre } from './regles';

export interface PlanVeille {
  boutons: [number, number][]; pupitre: number[][]; fiche: number[][]; tele: number[][]; lampe: P3; telephone: [number, number];
  /** Carreau de la porte : centre, largeur, hauteur. */
  vitre: [number, number, number, number, number]; vues: Record<string, [P3, P3]>;
}
const FIXES = ['bureau', 'table', 'moniteur', 'fondV', 'coteG', 'coteD', 'salle'];
const GROUPES = [...FIXES, 'bouton', 'combine'];
const TITRES: Record<Camera, string> = { rue: 'RUELLE', escalier: 'ESCALIER', cave: 'CAVE', duel: 'SALLE DU FUSIL', bloc: 'BLOC', four: 'CHAUFFERIE' };
export const LIGNES: Record<Genre, string> = {
  disparu: 'Il manque quelque chose', bouge: 'Quelque chose a bougé', quelquun: 'Il y a quelqu’un',
  lumiere: 'La lumière est coupée', ouvert: 'C’est resté ouvert', regard: 'On me regarde',
};
/** Ce qui est écrit sur la fiche : court, pour rester lisible de loin. */
const COURTS: Record<Genre, string> = { disparu: 'Disparu', bouge: 'Déplacé', quelquun: 'Quelqu’un', lumiere: 'Noir', ouvert: 'Ouvert', regard: 'Un œil' };
/** Papier de la fiche : 46 × 27 cm dessinés en 736 × 432. */
const LP = 0.46, HP = 0.27, PX = 1600;
const IMAGES_PAR_SECONDE = 12;

export class Loge {
  readonly scene = new THREE.Scene();
  plan!: PlanVeille;
  readonly films: Films;
  camera: Camera = 'rue';
  heure = '00:00';
  /** Ce que montre le moniteur : une pièce, rien, ou la loge vue de derrière. */
  montre: 'piece' | 'rien' | 'loge' = 'rien';
  /** De 0 (personne) à 1 (contre la porte). */
  menace = 0;
  courant = 1;
  suivre: (dt: number) => void = () => {};
  private mats!: Record<string, THREE.ShaderMaterial>;
  private readonly temps = { value: 0 };
  private readonly touches: { g: THREE.Group; voyant: THREE.Sprite; z: number; enfoncee: number }[] = [];
  private combine!: THREE.Group;
  private readonly fiche = document.createElement('canvas').getContext('2d')!;
  private readonly papier = new THREE.CanvasTexture(this.fiche.canvas);
  private papierMat!: THREE.MeshBasicMaterial;
  private readonly texte = document.createElement('canvas').getContext('2d')!;
  private readonly incruste = new THREE.CanvasTexture(this.texte.canvas);
  private ecran!: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private lueur!: THREE.Sprite;
  private halo!: THREE.Sprite;
  private carreau!: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private derriere!: (oui: boolean) => void;
  private neige = 1;
  private neigeVoulue = 0;
  private dernier = 0;
  private presence = 0;
  private coches: Partial<Record<Genre, 'attente' | 'juste' | 'faux'>> = {};

  constructor(private readonly regie: Regie) { this.films = new Films(regie); }

  async charger(reduit: boolean, avance: (k: number) => void): Promise<void> {
    let a = 0, b = 0;
    const [d, yeux] = await Promise.all([
      chargerDecor<PlanVeille>('veille', GROUPES, { reduit, avance: k => { a = k; avance((a + 4 * b) / 5); }, gain: () => 1.5 }), image('images/oeil.webp', true),
      this.films.charger(k => { b = k; avance((a + 4 * b) / 5); }),
    ]);
    this.plan = d.plan; this.mats = d.mats;
    this.scene.background = new THREE.Color(0x010101);
    for (const g of FIXES) this.scene.add(d.objets[g]);
    const { pupitre, boutons, tele, lampe, vitre, telephone } = this.plan, map = tache();
    const halo = (couleur: number, taille: number, p: THREE.Vector3): THREE.Sprite => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: couleur, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.setScalar(taille); s.position.copy(p); this.scene.add(s); return s;
    };
    const base = parMatrice(pupitre, ...boutons[0], 0);
    boutons.forEach(([x, y]) => {
      const g = new THREE.Group(), m = d.objets['bouton'].clone(), p = parMatrice(pupitre, x, y, 0);
      m.position.copy(base).negate(); g.add(m); g.position.copy(p); this.scene.add(g);
      const voyant = halo(0xff3a16, 0.13, parMatrice(pupitre, x, y - 0.012, 0.052)); voyant.visible = false;
      this.touches.push({ g, voyant, z: p.y, enfoncee: 0 });
    });
    this.combine = new THREE.Group(); const pc = v(telephone[0], telephone[1], 0.14); this.combine.position.copy(pc); d.objets['combine'].position.sub(pc); this.combine.add(d.objets['combine']); this.scene.add(this.combine);
    this.halo = halo(0xffc27a, 0.42, v(lampe[0], lampe[1], lampe[2] - 0.02));
    this.lueur = halo(0x7fae86, 1.5, parMatrice(tele, -0.09, 1.45, 1.33)); this.lueur.renderOrder = -1;

    // verre bombé du moniteur
    this.texte.canvas.width = 560; this.texte.canvas.height = 452; this.incruste.colorSpace = THREE.SRGBColorSpace;
    const g = new THREE.PlaneGeometry(1, 1, 20, 16), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) * 2, y = p.getY(i) * 2, q = parMatrice(tele, -0.09 + x * 0.465, 1.68 - 0.09 * (1 - 0.5 * (x * x + y * y)), 1.33 + y * 0.375);
      p.setXYZ(i, q.x, q.y, q.z);
    }
    this.ecran = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { film: { value: this.films.toile.texture }, texte: { value: this.incruste }, temps: this.temps, neige: { value: 1 }, gain: { value: 1.6 } }, vertexShader: SOMMETS,
      // vieille caméra de surveillance : presque sans couleur, baveuse, lignée, avec de la neige quand on change
      fragmentShader: /* glsl */ `uniform sampler2D film, texte; uniform float temps, neige, gain; varying vec2 vUv;
        float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        void main() {
          vec2 u = vUv; float ligne = floor(u.y * 226.0);
          u.x += (h(vec2(ligne, floor(temps * 15.0))) - 0.5) * (0.0022 + 0.10 * neige * neige) + 0.012 * step(0.992, h(vec2(floor(temps * 6.0), 3.0))) * sin(u.y * 30.0 + temps * 40.0);
          vec3 c = vec3(0.0); for (int i = 0; i < 4; i++) c += texture2D(film, u - vec2(float(i) * 0.0016, 0.0)).rgb * (0.42 - 0.115 * float(i));
          c *= gain; float g = dot(c, vec3(0.45, 0.42, 0.13)); c = mix(vec3(g) * vec3(0.80, 1.02, 0.82), c, 0.30);
          c = c * 2.1 / (1.0 + c * 1.35) + vec3(0.007, 0.012, 0.008);
          float n = h(floor(vUv * vec2(280.0, 226.0)) + floor(temps * 15.0) * 7.0);
          c *= 0.80 + 0.40 * n; c = mix(c, vec3(0.34, 0.40, 0.34) * n * n, clamp(neige, 0.0, 1.0));
          c *= 1.0 + 0.35 * smoothstep(0.10, 0.0, abs(fract(temps * 0.11) - vUv.y));
          vec4 t = texture2D(texte, vUv); c = mix(c, t.rgb * vec3(0.72, 0.95, 0.70), t.a);
          float bord = smoothstep(0.0, 0.07, vUv.x) * smoothstep(1.0, 0.93, vUv.x) * smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
          gl_FragColor = vec4(c * bord, 1.0); }`,
    }));
    this.scene.add(this.ecran);

    this.creerFiche();

    // derrière le carreau : le noir, puis lui
    const [cx, cy, cz, l, h] = vitre;
    yeux.colorSpace = THREE.SRGBColorSpace;
    this.carreau = new THREE.Mesh(new THREE.PlaneGeometry(l * 1.12, h * 1.06), new THREE.ShaderMaterial({
      uniforms: { yeux: { value: yeux }, temps: this.temps, la: { value: 0 }, pose: { value: 0 } }, vertexShader: SOMMETS,
      fragmentShader: /* glsl */ `uniform sampler2D yeux; uniform float temps, la, pose; varying vec2 vUv;
        float boite(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
        void main() {
          vec2 p = (vUv - vec2(0.5, 0.40)) * vec2(0.72, 1.0); float pres = la * la, e = mix(0.22, 1.02, pres);
          vec2 q = (p - vec2(0.05 * sin(temps * 0.31) * (1.0 - la), mix(-0.03, 0.02, pres))) / e;
          float flou = mix(0.09, 0.02, pres);
          float tete = smoothstep(flou, -flou, boite(q, vec2(0.36, 0.29), 0.07)), corps = smoothstep(flou, -flou, boite(q - vec2(0.0, -0.95), vec2(0.62, 0.62), 0.25));
          vec3 fond = vec3(0.020, 0.006, 0.004) * (0.5 + vUv.y) * (0.8 + 0.2 * sin(temps * 13.0) * sin(temps * 7.1));
          vec3 c = mix(fond, vec3(0.0015), max(tete, corps) * smoothstep(0.0, 0.25, la));
          vec2 o = q / vec2(0.58, 0.46) + 0.5; vec4 y = texture2D(yeux, vec2((clamp(o.x, 0.0, 1.0) + pose) / 14.0, o.y));
          float dans = step(abs(o.x - 0.5), 0.5) * step(abs(o.y - 0.5), 0.5);
          c = mix(c, y.rgb * vec3(0.9, 0.62, 0.5) * mix(0.10, 0.62, pres), y.a * dans * smoothstep(0.15, 0.45, la));
          gl_FragColor = vec4(c, 1.0); }`,
    }));
    this.carreau.position.copy(v(cx, cy + 0.035, cz)); this.scene.add(this.carreau);
    this.derriere = this.films.silhouette(this.scene, [-0.20, -0.98, -0.62], Math.PI + 0.1, [0.62, -0.36, 0.43]);
    this.ecrire(null);
  }

  // ---------- fiche
  private creerFiche(): void {
    const c = this.fiche.canvas, { fiche } = this.plan; c.width = LP * PX; c.height = HP * PX;
    this.papier.colorSpace = THREE.SRGBColorSpace; this.papier.anisotropy = 8;
    this.papierMat = new THREE.MeshBasicMaterial({ map: this.papier, transparent: true, depthWrite: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(LP, HP), this.papierMat), o = parMatrice(fiche, 0, 0, 0), x = parMatrice(fiche, 1, 0, 0).sub(o), y = parMatrice(fiche, 0, 1, 0).sub(o);
    m.position.copy(parMatrice(fiche, 0, -0.012, 0.0095)); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))); this.scene.add(m);
  }
  /** Place d'une ligne de la fiche : deux colonnes de trois. Rend centre et taille dans la scène. */
  placeLigne(g: Genre): { centre: P3; taille: P3 } {
    const i = GENRES.indexOf(g), p = parMatrice(this.plan.fiche, (i % 2 ? 0.27 : -0.225) * LP, HP * (0.21 - 0.27 * Math.floor(i / 2)) - 0.012, 0.01);
    return { centre: [p.x, -p.z, p.y], taille: [LP * (i % 2 ? 0.44 : 0.53), HP * 0.24, 0.002] };
  }
  placeTouche(i: number): P3 { const p = parMatrice(this.plan.pupitre, this.plan.boutons[i][0], this.plan.boutons[i][1], 0.04); return [p.x, -p.z, p.y]; }
  cocher(g: Genre | null, etat: 'attente' | 'juste' | 'faux' = 'attente'): void { this.coches = g ? { [g]: etat } : {}; this.ecrire(null); }
  ecrire(survol: Genre | null): void {
    const c = this.fiche, L = c.canvas.width, H = c.canvas.height;
    c.clearRect(0, 0, L, H); c.textBaseline = 'middle'; c.fillStyle = '#1a140c'; c.textAlign = 'left';
    c.font = '38px "Special Elite", monospace'; c.fillText('Incident', L * 0.05, H * 0.10);
    c.textAlign = 'right'; c.fillStyle = '#7a1a10'; c.fillText(TITRES[this.camera].toLowerCase(), L * 0.95, H * 0.10);
    c.fillStyle = 'rgba(26,20,12,.55)'; c.fillRect(L * 0.05, H * 0.165, L * 0.90, 2);
    c.textAlign = 'left';
    GENRES.forEach((g, i) => {
      const x = L * (i % 2 ? 0.555 : 0.03), y = H * (0.29 + 0.27 * Math.floor(i / 2)), t = 44, etat = this.coches[g];
      if (survol === g) { c.fillStyle = 'rgba(120,30,16,.16)'; c.fillRect(x - 8, y - H * 0.115, L * (i % 2 ? 0.43 : 0.505), H * 0.23); }
      c.strokeStyle = '#1a140c'; c.lineWidth = 3; c.strokeRect(x, y - t / 2, t, t);
      if (etat) { c.strokeStyle = etat === 'faux' ? '#1a140c' : '#8a1a10'; c.lineWidth = 6; c.beginPath(); c.moveTo(x - 5, y - 24); c.lineTo(x + t + 10, y + 26); c.moveTo(x + t + 7, y - 27); c.lineTo(x - 7, y + 25); c.stroke(); }
      c.fillStyle = '#1a140c'; c.font = '55px "Special Elite", monospace'; c.fillText(COURTS[g], x + t + 18, y + 6);
    });
    this.papier.needsUpdate = true;
  }

  // ---------- moniteur
  /** Texte vert dans l'image. */
  private incruster(): void {
    const c = this.texte, L = c.canvas.width, H = c.canvas.height; c.clearRect(0, 0, L, H);
    c.fillStyle = '#d8efc4'; c.font = '30px "Special Elite", monospace'; c.textBaseline = 'middle';
    if (this.montre === 'piece') {
      c.textAlign = 'left'; c.fillText(`CAM ${CAMERAS.indexOf(this.camera) + 1}`, 46, 52); c.fillText(TITRES[this.camera], 46, H - 50);
      c.textAlign = 'right'; c.fillText(this.heure, L - 46, 52);
    } else if (this.montre === 'loge') { c.textAlign = 'left'; c.fillText('CAM 7', 46, 52); c.textAlign = 'right'; c.fillText(this.heure, L - 46, 52); c.textAlign = 'left'; c.fillText('LOGE', 46, H - 50); }
    this.incruste.needsUpdate = true;
  }
  choisir(cam: Camera): void {
    const i = CAMERAS.indexOf(cam);
    son.clic(); this.touches[i].enfoncee = 1; this.camera = cam; this.montre = 'piece'; this.neige = 1; this.dernier = -1;
    this.coches = {}; this.ecrire(null); this.incruster();
  }
  /** Brouille l'image tant que c'est vrai (pendant un appel). */
  brouiller(oui: boolean): void { this.neigeVoulue = oui ? 1 : 0; if (oui) son.gresiller(); }
  eteindre(): void { this.montre = 'rien'; this.neige = 1; this.incruster(); }
  /** Le moniteur montre la loge, filmée dans le dos du joueur. Il n'est pas seul. */
  montrerLoge(): void { this.montre = 'loge'; this.neige = 1; this.dernier = -1; this.neigeVoulue = 0; this.incruster(); }

  async decrocher(oui: boolean): Promise<void> {
    son.poser(); const g = this.combine, de = g.position.clone(), r = g.rotation.x, vers = v(...this.plan.telephone, 0.14).add(oui ? new THREE.Vector3(0.05, 0.16, 0.16) : new THREE.Vector3());
    await this.regie.animer(0.35, k => { const s = k * k * (3 - 2 * k); g.position.lerpVectors(de, vers, s); g.rotation.x = r + ((oui ? 0.5 : 0) - r) * s; });
  }

  animer(t: number, dt: number): void {
    this.suivre(dt);
    this.temps.value = t;
    const l = this.courant * vaciller(t, 6, 2.8 - 0.5 * this.menace), film = this.montre !== 'rien';
    for (const g of GROUPES) { const u = this.mats[g].uniforms; u['vive'].value = l; u['fond'].value = 0.25 + (film ? 0.75 : 0.25) * (0.94 + 0.06 * Math.sin(t * 31)); }
    this.papierMat.color.setScalar(0.12 + 0.30 * Math.max(0, l)); this.halo.material.opacity = 0.75 * Math.max(0, l); this.lueur.material.opacity = film ? 0.05 : 0.01;
    for (const [i, b] of this.touches.entries()) {
      const active = film && this.montre === 'piece' && CAMERAS[i] === this.camera; b.voyant.visible = active; b.voyant.material.opacity = 0.75;
      b.enfoncee += ((active ? 1 : 0) - b.enfoncee) * (1 - Math.exp(-dt * 16)); b.g.position.y = b.z - 0.008 * b.enfoncee;
    }
    this.presence += (this.menace - this.presence) * (1 - Math.exp(-dt * 1.2));
    const u = this.carreau.material.uniforms; u['la'].value = this.presence; u['pose'].value = Math.sin(t * 0.9) + Math.sin(t * 2.3) > 1.72 ? 12 : 7;

    this.neige += (this.neigeVoulue - this.neige) * (1 - Math.exp(-dt * (this.neigeVoulue ? 14 : 7))); this.ecran.material.uniforms['neige'].value = film ? this.neige : 0.55;
    if (film && t - this.dernier > 1 / IMAGES_PAR_SECONDE) {
      const pas = this.dernier < 0 ? 0 : Math.min(0.2, t - this.dernier); this.dernier = t;
      if (this.montre === 'piece') this.ecran.material.uniforms['gain'].value = this.films.filmer(this.regie.rendu, this.camera, t, pas);
      else {
        this.ecran.visible = false; this.derriere(true);
        this.films.filmerScene(this.regie.rendu, this.scene, [0.42, -1.56, 1.30], [-0.15, 0.2, 0.22], 66);
        this.ecran.visible = true; this.derriere(false); this.ecran.material.uniforms['gain'].value = 1.6;
      }
      this.incruster();
    }
  }
}
