// La caméra : déplacements à pied, regard à la souris, et image finale (filtre, coins sombres).
import * as THREE from 'three';
import { reglages } from './reglages';
import { son } from './son';
import { v, type P3 } from './cuisson';

export interface Trajet { par: P3[]; vers: P3[]; duree: number; marche?: boolean }

/** Part et arrive en douceur, sans à-coup. */
export const doux = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
/** Allure de marche : on prend son élan, on garde le pas, on ralentit. */
const allure = (t: number, r = 0.24): number => (t < r ? t * t / (2 * r * (1 - r)) : t > 1 - r ? 1 - (1 - t) ** 2 / (2 * r * (1 - r)) : (t - r / 2) / (1 - r));

export class Regie {
  readonly camera = new THREE.PerspectiveCamera(50, 1, 0.03, 40);
  readonly position = new THREE.Vector3();
  readonly cible = new THREE.Vector3();
  /** Largeur, en degrés, qui doit toujours rester visible (utile sur téléphone). */
  champ = 40;
  noir = 0;
  /** En gros plan, le regard suit moins le doigt, pour que rien ne sorte de l'écran. */
  grosPlan = false;
  /** Sur un écran très étroit, la caméra recule plutôt que de couper les bords de la table. */
  recule = false;
  readonly pointeur = new THREE.Vector2();
  private readonly suivi = new THREE.Vector2();
  /** Fièvre de l'image, de 0 à 1 : coins plus noirs, ombres rouges, respiration. Suivie en douceur. */
  malaise = 0.45;
  private fievre = 0.45;
  private secousse = 0;
  private balancement = 0;
  /** Force du balancement des pas, de 0 (arrêté) à 1. */
  private elan = 0;
  private pas = 0;
  /** Ce que la caméra montre vraiment : elle suit `position` et `cible` avec un peu de retard, comme une tête. */
  private readonly tete = new THREE.Vector3();
  private readonly regard = new THREE.Quaternion();
  private readonly voulu = new THREE.Quaternion();
  private readonly viseur = new THREE.Matrix4();
  private readonly recul = new THREE.Vector3();
  private coupe = true;
  private readonly ampleur = new THREE.Vector2(0.17, 0.10);
  private retrait = 0;
  private taches: ((dt: number) => boolean)[] = [];
  private readonly toile: THREE.WebGLRenderTarget;
  private readonly ecran: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly oeilEcran = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private echelle = 1;
  private lent = 0;

  constructor(readonly rendu: THREE.WebGLRenderer) {
    rendu.outputColorSpace = THREE.LinearSRGBColorSpace;     // la conversion finale se fait dans le filtre ci-dessous
    this.toile = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2 });
    this.ecran = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      depthTest: false,
      uniforms: { image: { value: this.toile.texture }, t: { value: 0 }, noir: { value: 0 }, filtre: { value: 1 }, malaise: { value: 0 }, taille: { value: new THREE.Vector2() } },
      vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      // Le filtre : gros pixels, halo sale, couleurs réduites et tramées, lignes de vieil écran. Il cache le côté lisse de la 3D.
      fragmentShader: /* glsl */ `uniform sampler2D image; uniform float t, noir, filtre, malaise; uniform vec2 taille; varying vec2 u;
        float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float trame2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
        float trame(vec2 a) { return trame2(a * 0.25) / 16.0 + trame2(a * 0.5) / 4.0 + trame2(a); }
        void main() {
          float lignes = mix(taille.y, min(taille.y, LIGNES), filtre); vec2 grille = vec2(floor(lignes * taille.x / taille.y), lignes);
          vec2 pix = floor(u * grille), p = (pix + 0.5) / grille;
          // l'image respire, comme si on avait de la fièvre
          p += malaise * 0.0016 * vec2(sin(p.y * 7.0 + t * 0.7), cos(p.x * 6.0 + t * 0.53)); p = 0.5 + (p - 0.5) * (1.0 - malaise * 0.006 * (1.0 + sin(t * 0.9)));
          p.x += filtre * (h(vec2(pix.y, floor(t * 12.0))) - 0.5) * 0.0007;
          vec2 d = p - 0.5; float r = dot(d, d); vec2 k = d * r * 0.006 + vec2(0.0007, 0.0) * filtre;
          vec3 c = vec3(texture2D(image, p + k).r, texture2D(image, p).g, texture2D(image, p - k).b);
          vec3 halo = vec3(0.0);
          for (int i = 0; i < 12; i++) { float a = float(i) * 2.39996, q = sqrt(float(i) + 0.5) * 0.0065; halo += max(texture2D(image, p + vec2(cos(a) * taille.y / taille.x, sin(a)) * q).rgb - 0.10, 0.0); }
          c += halo / 12.0 * 0.45 * filtre;
          c = c * 1.25 / (1.0 + c * 0.35);
          float coeur = pow(max(sin(t * 5.6), 0.0), 12.0) + 0.6 * pow(max(sin(t * 5.6 - 1.1), 0.0), 12.0);
          c *= mix(1.0, 0.22 - 0.10 * malaise, smoothstep(0.12 - 0.05 * malaise, 0.52 - 0.08 * malaise * (0.6 + 0.4 * coeur), r));
          // les ombres tournent au rouge sale, les couleurs saines s'en vont
          float gris = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(c, vec3(gris) * vec3(1.10, 0.98, 0.80), 0.16 * malaise); c += malaise * vec3(0.0060, 0.0004, 0.0) * smoothstep(0.10, 0.0, gris) * (0.7 + 0.5 * coeur);
          c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
          c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))) * vec3(1.03, 1.0, 0.88), 0.14 * filtre);
          c += (h(pix + floor(t * 18.0) * 37.0) - 0.5) * filtre * (0.040 + 0.045 * (1.0 - c.g));
          c = mix(c, floor(c * NIVEAUX + trame(pix)) / NIVEAUX, filtre);
          c *= 1.0 - filtre * 0.10 * step(0.5, fract(u.y * grille.y * 0.5));
          gl_FragColor = vec4(c * (1.0 - noir), 1.0);
        }`,
      defines: { LIGNES: '450.0', NIVEAUX: '26.0' },
    }));
    this.ecran.frustumCulled = false;
  }

  tailler(l: number, h: number): void {
    const d = Math.min(devicePixelRatio, 1.5) * this.echelle;
    this.rendu.setPixelRatio(d); this.rendu.setSize(l, h, false);
    this.toile.setSize(Math.round(l * d), Math.round(h * d));
    this.ecran.material.uniforms['taille'].value.set(l * d, h * d);
    this.camera.aspect = l / h;
  }

  /** Numéro du trajet en cours : poser la caméra ailleurs l'annule. */
  private trajet = 0;
  poser(p: P3, c: P3): void { this.trajet++; this.pas = 0; this.position.copy(v(...p)); this.cible.copy(v(...c)); this.coupe = true; }

  /** Lance une animation : f reçoit l'avancement de 0 à 1. */
  animer(duree: number, f: (k: number) => void): Promise<void> {
    return new Promise(fin => {
      let t = 0;
      this.taches.push(dt => { t += dt; const k = Math.min(1, t / duree); f(k); if (k >= 1) fin(); return k >= 1; });
    });
  }
  attendre(duree: number): Promise<void> { return this.animer(duree, () => {}); }
  fondu(vers: number, duree: number): Promise<void> { const de = this.noir; return this.animer(duree, k => { this.noir = de + (vers - de) * k; }); }

  /** Marche le long d'une courbe. Sans secousses, on coupe au noir et on arrive directement. */
  async aller({ par, vers, duree, marche = true }: Trajet, champ = 40, surTrajet?: (k: number) => void): Promise<void> {
    const champ0 = this.champ, n = ++this.trajet;
    if (!reglages.secousses) {
      await this.fondu(1, 0.3); if (n !== this.trajet) return;
      this.position.copy(v(...par.at(-1)!)); this.cible.copy(v(...vers.at(-1)!)); this.champ = champ; this.coupe = true; surTrajet?.(1);
      await this.fondu(0, 0.4);
      return;
    }
    const a = new THREE.CatmullRomCurve3([this.position.clone(), ...par.map(p => v(...p))], false, 'centripetal');
    const b = new THREE.CatmullRomCurve3([this.cible.clone(), ...vers.map(p => v(...p))], false, 'centripetal');
    const longueur = a.getLength(), nbPas = Math.max(1, Math.round(longueur / 0.62));
    let dernier = 0;
    await this.animer(duree, k => {
      if (n !== this.trajet) return;                        // on a été posé ailleurs entre-temps
      const s = marche ? allure(k) : doux(k);
      a.getPointAt(s, this.position); b.getPoint(s, this.cible); this.champ = champ0 + (champ - champ0) * s;
      if (marche) {
        const q = s * nbPas; this.balancement = q * Math.PI; this.pas = k < 1 ? 1 : 0;
        if (Math.floor(q) > dernier && k < 0.99) { dernier = Math.floor(q); son.pas(); }
      }
      surTrajet?.(k);
    });
  }

  trembler(force: number): void { if (reglages.secousses) this.secousse = force; }

  image(scene: THREE.Scene, t: number, dt: number): void {
    // une animation peut en lancer une autre : celle-ci s'ajoute à la liste neuve, sans se perdre
    const encours = this.taches; this.taches = [];
    const reste = encours.filter(f => !f(dt)); this.taches = [...reste, ...this.taches];
    this.suivi.lerp(this.pointeur, 1 - Math.exp(-dt * 5));
    this.secousse *= Math.exp(-dt * 6);
    const c = this.camera, bouge = reglages.secousses ? 1 : 0, suit = (x: number) => (this.coupe ? 1 : 1 - Math.exp(-dt * x));
    const vert = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(this.champ) / 2) / c.aspect) * THREE.MathUtils.RAD2DEG;
    c.fov = THREE.MathUtils.clamp(vert, 50, 90); c.updateProjectionMatrix();
    this.elan += (this.pas - this.elan) * suit(4);
    this.tete.lerp(this.position, suit(13));
    this.regard.slerp(this.voulu.setFromRotationMatrix(this.viseur.lookAt(this.position, this.cible, c.up)), suit(9));
    this.retrait += ((this.recule && vert > 90 ? 1 - Math.tan(THREE.MathUtils.degToRad(vert) / 2) : 0) - this.retrait) * suit(5);
    this.ampleur.x += ((this.grosPlan ? 0.05 : c.aspect < 1 ? 0.42 : 0.17) - this.ampleur.x) * suit(3); this.ampleur.y += ((this.grosPlan ? 0.04 : 0.10) - this.ampleur.y) * suit(3);
    this.coupe = false;
    c.position.copy(this.tete).addScaledVector(this.recul.subVectors(this.cible, this.position), this.retrait);
    c.position.y += bouge * ((0.5 - 0.5 * Math.cos(this.balancement * 2)) * 0.034 * this.elan + Math.sin(t * 1.1) * 0.006);
    c.quaternion.copy(this.regard);
    c.rotateY(-this.suivi.x * this.ampleur.x); c.rotateX(this.suivi.y * this.ampleur.y);
    c.rotateZ(bouge * (Math.sin(this.balancement) * 0.006 * this.elan + Math.sin(t * 0.7) * 0.002));
    if (this.secousse > 0.001) { c.rotateX(Math.sin(t * 71) * this.secousse); c.rotateY(Math.sin(t * 57) * this.secousse); }
    c.updateMatrixWorld();
    const u = this.ecran.material.uniforms;
    u['t'].value = t; u['noir'].value = this.noir; u['filtre'].value = reglages.filtre ? 1 : 0;
    this.fievre += (this.malaise - this.fievre) * (1 - Math.exp(-dt * 1.6)); u['malaise'].value = this.fievre;
    this.rendu.setRenderTarget(this.toile); this.rendu.render(scene, c);
    this.rendu.setRenderTarget(null); this.rendu.render(this.ecran, this.oeilEcran);
  }

  /** Baisse la finesse de l'image si l'appareil ne suit pas. */
  surveiller(dt: number): boolean {
    this.lent = this.lent * 0.96 + dt * 0.04;
    if (this.lent < 0.03 || this.echelle < 0.55) return false;
    this.echelle *= 0.8; this.lent = 0.016;
    return true;
  }
}
