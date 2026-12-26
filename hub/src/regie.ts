// La caméra : déplacements à pied, regard à la souris, et image finale (filtre, coins sombres).
import * as THREE from 'three';
import { ecranFiltre } from './filtre';
import { reglages } from './reglages';
import { son } from './son';
import { v, type P3 } from './cuisson';

export interface Trajet { par: P3[]; vers: P3[]; duree: number; marche?: boolean }

/** Part et arrive en douceur, sans à-coup. */
// borné : l'arrondi dépasse parfois 1 d'un rien tout au bout, et une trajectoire n'a pas de point au-delà de sa fin
export const doux = (t: number): number => Math.min(1, t * t * t * (t * (t * 6 - 15) + 10));
/** Allure de marche : on prend son élan, on garde le pas, on ralentit. */
const allure = (t: number, r = 0.24): number => (t < r ? t * t / (2 * r * (1 - r)) : t > 1 - r ? 1 - (1 - t) ** 2 / (2 * r * (1 - r)) : (t - r / 2) / (1 - r));

/** Le champ vertical le plus large, atteint sur un téléphone tenu droit : au-delà, l'image se déforme. */
const LARGE = 98;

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
  /** Sur un écran très bas (téléphone couché), on voit plus large, pour que la phrase du haut ne cache pas celui d'en face. */
  ouvre = false;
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
    this.ecran = ecranFiltre(this.toile.texture);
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
      if (longueur > 1e-4) a.getPointAt(s, this.position);  // déjà sur place : la courbe n'a pas de longueur
      b.getPoint(s, this.cible); this.champ = champ0 + (champ - champ0) * s;
      if (marche) {
        const q = s * nbPas; this.balancement = q * Math.PI; this.pas = k < 1 ? 1 : 0;
        if (Math.floor(q) > dernier && k < 0.99) { dernier = Math.floor(q); son.pas(); }
      }
      surTrajet?.(k);
    });
  }

  /** Notre propre tête : elle dit oui, non, ou rit. */
  hocher(g: 'oui' | 'non' | 'rire'): void {
    if (!reglages.secousses) return;
    void this.animer(g === 'rire' ? 1.5 : 1, k => { const f = Math.sin(Math.PI * k); this.tangue.set(g === 'non' ? 0.055 * f * Math.sin(k * Math.PI * 5) : 0, g === 'oui' ? -0.022 * f * (1 - Math.cos(k * Math.PI * 6)) : g === 'rire' ? 0.007 * f * Math.sin(k * 60) : 0); });
  }
  private readonly tangue = new THREE.Vector2();
  /** Le regard suit la souris. Au doigt, il revient droit devant un peu après qu'on a relâché. */
  suivreLePointeur(): void {
    let retour = 0;
    const viser = (e: PointerEvent): void => {
      window.clearTimeout(retour); this.pointeur.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2);
      if (e.pointerType === 'touch') retour = window.setTimeout(() => this.pointeur.set(0, 0), 1500);
    };
    addEventListener('pointermove', viser); addEventListener('pointerdown', viser);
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
    c.fov = THREE.MathUtils.clamp(vert, this.ouvre && innerHeight < 460 ? 58 : 50, LARGE); c.updateProjectionMatrix();
    this.elan += (this.pas - this.elan) * suit(4);
    this.tete.lerp(this.position, suit(13));
    this.regard.slerp(this.voulu.setFromRotationMatrix(this.viseur.lookAt(this.position, this.cible, c.up)), suit(9));
    this.retrait += ((this.recule && vert > LARGE ? 1 - Math.tan(THREE.MathUtils.degToRad(vert) / 2) / Math.tan(THREE.MathUtils.degToRad(LARGE) / 2) : 0) - this.retrait) * suit(5);
    this.ampleur.x += ((this.grosPlan ? 0.05 : c.aspect < 1 ? 0.42 : 0.17) - this.ampleur.x) * suit(3); this.ampleur.y += ((this.grosPlan ? 0.04 : 0.10) - this.ampleur.y) * suit(3);
    this.coupe = false;
    c.position.copy(this.tete).addScaledVector(this.recul.subVectors(this.cible, this.position), this.retrait);
    c.position.y += bouge * ((0.5 - 0.5 * Math.cos(this.balancement * 2)) * 0.034 * this.elan + Math.sin(t * 1.1) * 0.006);
    c.quaternion.copy(this.regard);
    c.rotateY(-this.suivi.x * this.ampleur.x + this.tangue.x); c.rotateX(this.suivi.y * this.ampleur.y + this.tangue.y);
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
