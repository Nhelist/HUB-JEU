// Le meuble du standard : vingt prises, des cordons, une feuille de consignes, un miroir. Aucune règle ici.
import * as THREE from 'three';
import { chargerDecor, image, tache, v, vaciller, type P3 } from '../cuisson';
import { presence } from '../presence';
import type { Regie } from '../regie';
import { son } from '../son';

export interface PlanStandard {
  prises: P3[]; /** Centre, largeur, hauteur. */ feuille: [number, number, number, number, number];
  /** Centre, rayon, angle. */ miroir: [number, number, number, number, number];
  trous: [number, number][]; levier: P3; lampe: P3; vues: Record<string, [P3, P3]>;
}
const FIXES = ['tablette', 'meuble', 'fondS', 'coteG', 'coteD', 'salle'];
const PX = 1100;
interface Cordon { corps: THREE.Mesh; fiche: THREE.Group; trou: THREE.Vector3; bout: THREE.Vector3 }

export class Standard {
  readonly scene = new THREE.Scene();
  plan!: PlanStandard;
  courant = 1;
  /** De 0 (personne) à 1 (juste derrière toi). */
  menace = 0;
  suivre: (dt: number) => void = () => {};
  private mats!: Record<string, THREE.ShaderMaterial>;
  private readonly temps = { value: 0 };
  private readonly voyants: { s: THREE.Sprite; b: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>; urgence: number }[] = [];
  private readonly survols: THREE.Sprite[] = [];
  private readonly croix: THREE.Mesh[] = [];
  private readonly cordons: Cordon[] = [];
  private cuir!: THREE.MeshBasicMaterial;
  private readonly metal: THREE.MeshBasicMaterial[] = [];
  private readonly numeros: THREE.MeshBasicMaterial[] = [];
  private levier!: THREE.Group;
  private halo!: THREE.Sprite;
  private readonly feuille = document.createElement('canvas').getContext('2d')!;
  private readonly papier = new THREE.CanvasTexture(this.feuille.canvas);
  private papierMat!: THREE.MeshBasicMaterial;
  private miroir!: THREE.Mesh<THREE.CircleGeometry, THREE.ShaderMaterial>;
  private presence = 0;

  constructor(private readonly regie: Regie) {}

  async charger(reduit: boolean, avance: (k: number) => void): Promise<void> {
    const [d, yeux] = await Promise.all([chargerDecor<PlanStandard>('standard', [...FIXES, 'levier'], { reduit, avance, gain: () => 1.75 }), image('images/oeil.webp', true)]);
    await document.fonts.load('40px "Special Elite"').catch(() => []);
    this.plan = d.plan; this.mats = d.mats; this.scene.background = new THREE.Color(0x010101);
    for (const g of FIXES) this.scene.add(d.objets[g]);
    const { prises, trous, levier, lampe, miroir, feuille } = this.plan, map = tache();
    const halo = (couleur: number, taille: number, p: THREE.Vector3): THREE.Sprite => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: couleur, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.setScalar(taille); s.position.copy(p); this.scene.add(s); return s;
    };
    const barre = this.dessinerCroix();
    for (const [i, [x, y, z]] of prises.entries()) {
      const p = v(x - 0.062, y - 0.012, z + 0.012), b = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 14, 10), new THREE.MeshBasicMaterial({ color: 0xff5a22 }));
      b.position.copy(p); b.scale.z = 0.7; b.visible = false; this.scene.add(b);
      const s = halo(0xff4a18, 0.17, v(x - 0.062, y - 0.022, z + 0.012)); s.visible = false; this.voyants.push({ s, b, urgence: 0 });
      const q = halo(0xffd28a, 0.16, v(x, y - 0.016, z)); q.material.opacity = 0; this.survols.push(q);
      const c = new THREE.Mesh(new THREE.PlaneGeometry(0.20, 0.10), barre); c.position.copy(v(x + 0.015, y - 0.018, z + 0.004)); c.rotation.z = Math.sin(i * 7.3) * 0.12; c.visible = false; this.scene.add(c); this.croix.push(c);
    }
    prises.forEach(([x, y, z], i) => { const n = new THREE.Mesh(new THREE.PlaneGeometry(0.084, 0.063), this.dessinerNumero(i + 1)); n.position.copy(v(x + 0.078, y - 0.0125, z + 0.006)); n.rotation.z = Math.sin(i * 5.1) * 0.05; this.scene.add(n); });
    // cordons tressés
    const t = document.createElement('canvas'); t.width = 32; t.height = 32; const k = t.getContext('2d')!;
    k.fillStyle = '#3a1410'; k.fillRect(0, 0, 32, 32); k.strokeStyle = '#7c3a22'; k.lineWidth = 5; for (let i = -32; i < 64; i += 16) { k.beginPath(); k.moveTo(i, 0); k.lineTo(i + 32, 32); k.stroke(); } k.fillStyle = 'rgba(0,0,0,.55)'; k.fillRect(0, 18, 32, 14);
    const tresse = new THREE.CanvasTexture(t); tresse.wrapS = tresse.wrapT = THREE.RepeatWrapping; tresse.repeat.set(26, 1); tresse.colorSpace = THREE.SRGBColorSpace; this.cuir = new THREE.MeshBasicMaterial({ map: tresse });
    for (const [x, y] of trous) {
      const fiche = new THREE.Group();
      for (const [r, l, z, c] of [[0.0165, 0.052, 0.034, 0x1c1714], [0.0125, 0.012, 0.004, 0x7a5a20]] as const) {
        const m = new THREE.MeshBasicMaterial({ color: c }); m.userData['base'] = new THREE.Color(c); this.metal.push(m);
        const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.92, l, 18), m); o.rotation.x = Math.PI / 2; o.position.z = z; fiche.add(o);
      }
      const corps = new THREE.Mesh(new THREE.BufferGeometry(), this.cuir), trou = v(x, y, 0.012), c: Cordon = { corps, fiche, trou, bout: this.repos(x, y) };
      this.scene.add(corps, fiche); this.cordons.push(c); this.tendre(c);
    }
    this.levier = new THREE.Group(); const pl = v(...levier); this.levier.position.copy(pl); d.objets['levier'].position.sub(pl); this.levier.add(d.objets['levier']); this.scene.add(this.levier);
    this.halo = halo(0xffc27a, 0.40, v(lampe[0], lampe[1], lampe[2] - 0.02));

    this.feuille.canvas.width = feuille[3] * PX; this.feuille.canvas.height = feuille[4] * PX; this.papier.colorSpace = THREE.SRGBColorSpace; this.papier.anisotropy = 8;
    this.papierMat = new THREE.MeshBasicMaterial({ map: this.papier, transparent: true, depthWrite: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(feuille[3], feuille[4]), this.papierMat); m.position.copy(v(feuille[0], feuille[1] - 0.001, feuille[2])); this.scene.add(m);

    yeux.colorSpace = THREE.SRGBColorSpace;
    this.miroir = new THREE.Mesh(new THREE.CircleGeometry(miroir[3], 40), presence(yeux, this.temps)); this.miroir.position.copy(v(miroir[0], miroir[1], miroir[2])); this.miroir.rotation.y = miroir[4]; this.miroir.translateZ(0.003); this.scene.add(this.miroir);
  }

  /** Étiquette de papier collée sur celle du décor, assez grosse pour être lue sur un téléphone. */
  private dessinerNumero(n: number): THREE.MeshBasicMaterial {
    const c = document.createElement('canvas'); c.width = 128; c.height = 96; const x = c.getContext('2d')!;
    x.fillStyle = '#b5a77c'; x.fillRect(0, 0, 128, 96);
    for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(50,34,14,${Math.random() * 0.12})`; x.beginPath(); x.arc(Math.random() * 128, Math.random() * 96, 2 + Math.random() * 12, 0, 7); x.fill(); }
    x.fillStyle = x.strokeStyle = '#120c06'; x.lineWidth = 3.5; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '82px "Special Elite", monospace'; x.fillText(`${n}`, 64, 54); x.strokeText(`${n}`, 64, 54);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const m = new THREE.MeshBasicMaterial({ map: t }); this.numeros.push(m); return m;
  }

  private dessinerCroix(): THREE.MeshBasicMaterial {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d')!;
    x.strokeStyle = 'rgba(122,14,8,.93)'; x.lineCap = 'round';
    for (const [a, b, d, e] of [[18, 22, 236, 104], [226, 18, 26, 108]]) for (let i = 0; i < 9; i++) { x.lineWidth = 3 + Math.random() * 7; const o = () => (Math.random() - 0.5) * 9; x.beginPath(); x.moveTo(a + o(), b + o()); x.lineTo(d + o(), e + o()); x.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, color: 0xb0b0b0 });
  }

  // ---------- cordons
  private repos(x: number, y: number): THREE.Vector3 { return v(x, y - 0.075, 0.018); }
  /** Redessine un cordon entre son trou et le bout de sa fiche. */
  private tendre(c: Cordon): void {
    const { trou, bout } = c, mur = v(0, this.plan.prises[0][1], 0).z, branche = bout.y > 0.06, dos = bout.clone().add(branche ? new THREE.Vector3(0, -0.004, 0.062) : new THREE.Vector3(0, 0.004, 0.058));
    c.fiche.position.copy(bout); c.fiche.rotation.x = branche ? 0.10 : 0;
    const mou = Math.max(0.02, 0.10 - 0.05 * bout.distanceTo(trou)), a = trou.clone().add(new THREE.Vector3(0, 0.05, 0.015)), m = trou.clone().lerp(dos, 0.55); m.z = Math.max(m.z, mur) + 0.075; m.y -= mou * (branche ? 1 : 0); m.y = Math.max(0.012, m.y);
    const courbe = new THREE.CatmullRomCurve3(branche ? [trou, a, m, dos.clone().add(new THREE.Vector3(0, -0.012, 0.03)), dos] : [trou, trou.clone().add(new THREE.Vector3(0.03, 0.02, 0.03)), dos.clone().add(new THREE.Vector3(0.02, 0, 0.02)), dos]);
    c.corps.geometry.dispose(); c.corps.geometry = new THREE.TubeGeometry(courbe, 28, 0.0068, 8);
  }
  /** Branche un cordon sur une prise (de 1 à 20), ou le range (null). */
  async brancher(i: 0 | 1, prise: number | null): Promise<void> {
    const c = this.cordons[i], de = c.bout.clone(), vers = prise === null ? this.repos(...this.plan.trous[i]) : v(...this.plan.prises[prise - 1]).add(new THREE.Vector3(0, 0, 0.012));
    if (de.distanceTo(vers) < 0.001) return;
    if (prise !== null) son.poser();
    await this.regie.animer(prise === null ? 0.22 : 0.26, k => { const s = k * k * (3 - 2 * k); c.bout.lerpVectors(de, vers, s); c.bout.z += Math.sin(Math.PI * s) * 0.09; this.tendre(c); });
    if (prise !== null) son.clic();
  }
  async couper(): Promise<void> {
    son.levier();
    await this.regie.animer(0.12, k => { this.levier.rotation.x = 0.95 * k; });
    await Promise.all([this.brancher(0, null), this.brancher(1, null)]);
    void this.regie.animer(0.35, k => { this.levier.rotation.x = 0.95 * (1 - k); });
  }

  // ---------- ce qui change
  /** Une ligne sonne (urgence de 0 à 1) ou se tait (null). */
  sonner(ligne: number, urgence: number | null): void { const x = this.voyants[ligne - 1]; x.b.visible = x.s.visible = urgence !== null; x.urgence = urgence ?? 0; }
  eteindre(): void { for (let i = 1; i <= this.voyants.length; i++) this.sonner(i, null); }
  barrer(morts: number[]): void { this.croix.forEach((c, i) => { c.visible = morts.includes(i + 1); }); }
  survoler(ligne: number, k: number): void { this.survols[ligne - 1].material.opacity = 0.32 * k; }
  ecrire(titre: string, droite: string, lignes: string[], nouvelle: number): void {
    const c = this.feuille, L = c.canvas.width, H = c.canvas.height, m = 58;
    c.clearRect(0, 0, L, H); c.textBaseline = 'alphabetic'; c.fillStyle = '#1a140c'; c.textAlign = 'left'; c.font = '40px "Special Elite", monospace'; c.fillText(titre, m, 52);
    c.textAlign = 'right'; c.fillStyle = '#7a1a10'; c.fillText(droite, L - m, 52); c.fillStyle = 'rgba(26,20,12,.5)'; c.fillRect(m, 60, L - 2 * m, 2); c.textAlign = 'left';
    const couper = (taille: number): { t: string; rouge: boolean; tiret: boolean }[] => {
      c.font = `${taille}px "Special Elite", monospace`; const r: { t: string; rouge: boolean; tiret: boolean }[] = [];
      lignes.forEach((l, i) => { let ligne = '', premier = true; for (const mot of l.split(' ')) { if (c.measureText(`${ligne} ${mot}`).width > L - 2 * m - 24) { r.push({ t: ligne, rouge: i >= nouvelle, tiret: premier }); ligne = mot; premier = false; } else ligne = ligne ? `${ligne} ${mot}` : mot; } r.push({ t: ligne, rouge: i >= nouvelle, tiret: premier }); });
      return r;
    };
    let taille = 42, l = couper(taille); while ((l.length > lignes.length || l.length * taille * 1.12 > H - 74) && taille > 26) l = couper(--taille);
    l.forEach(({ t, rouge, tiret }, i) => { const y = 66 + (i + 0.92) * taille * 1.12; c.fillStyle = rouge ? '#8a1a10' : '#1a140c'; c.fillText(t, m + (tiret ? 0 : 24), y); c.lineWidth = 1.4; c.strokeStyle = c.fillStyle; c.strokeText(t, m + (tiret ? 0 : 24), y); });
    this.papier.needsUpdate = true;
  }

  animer(t: number, dt: number): void {
    this.suivre(dt); this.temps.value = t;
    const l = this.courant * vaciller(t, 8, 2.8 - 0.5 * this.menace), f = Math.max(0, l);
    for (const m of Object.values(this.mats)) { m.uniforms['vive'].value = l; m.uniforms['fond'].value = 0.35 + 0.65 * Math.min(1, this.courant); }
    this.papierMat.color.setScalar(0.10 + 0.16 * f); this.cuir.color.setScalar(0.22 + 0.45 * f); for (const m of this.metal) m.color.copy(m.userData['base'] as THREE.Color).multiplyScalar(0.3 + 0.8 * f);
    this.numeros.forEach((m, i) => m.color.setScalar(0.10 + (0.30 + 0.05 * (i % 5)) * f));
    this.halo.material.opacity = 0.75 * f;
    for (const x of this.voyants) if (x.b.visible) { const k = 0.5 + 0.5 * Math.sign(Math.sin(t * (5 + 16 * x.urgence))); x.s.material.opacity = 0.18 + 0.72 * k; x.b.material.color.setRGB(0.25 + 0.75 * k, 0.05 + 0.28 * k, 0.02 + 0.06 * k); }
    this.presence += (this.menace - this.presence) * (1 - Math.exp(-dt * 1.2));
    const u = this.miroir.material.uniforms; u['la'].value = this.presence; u['pose'].value = Math.sin(t * 0.9) + Math.sin(t * 2.3) > 1.72 ? 12 : 9;
  }
}
