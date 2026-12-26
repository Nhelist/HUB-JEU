// Ce que la cave garde de la soirée : les victoires à la craie sur le mur du fond, du sang sur les portes, et des restes de chaque jeu.
import * as THREE from 'three';
import { tache, v, type P3 } from './cuisson';
import { dessinerPoints } from './ecrans';
import type { NomJeu } from './multi/jeu';
import type { Assis, Souvenirs } from './multi/salon';

const hasard = (graine: number) => (): number => { graine = (graine * 1664525 + 1013904223) % 4294967296; return graine / 4294967296; };
const toile = (l: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => { const t = document.createElement('canvas'); t.width = l; t.height = h; return [t, t.getContext('2d')!]; };
const texture = (t: HTMLCanvasElement): THREE.CanvasTexture => { const x = new THREE.CanvasTexture(t); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 4; return x; };

/** Où traînent les restes sur la table, depuis son milieu : dans l'ordre où ils s'ajoutent. */
const RESTES: Partial<Record<NomJeu, [number, number, number][]>> = {
  cafards: [[-0.33, 0.00, 0.7], [0.80, 0.16, 2.6], [-0.62, 0.12, 4.1]],
  doigts: [[0.30, 0.03, 0.4], [0.35, 0.11, 1.1], [-0.28, 0.14, 2.2]],
  menteur: [[0.42, 0.17, 0.35], [0.54, 0.22, -0.5], [0.32, 0.25, 1.2]],
  chevrotine: [[-0.50, 0.03, 0.5], [-0.45, 0.11, 1.9], [0.86, 0.02, 2.7]],
};
const JEUX = Object.keys(RESTES) as NomJeu[];

export class Traces {
  readonly groupe = new THREE.Group();
  /** Chaque matière, et sa couleur en pleine lumière. */
  private readonly mats: { m: THREE.MeshBasicMaterial; c: THREE.Color }[] = [];
  private readonly restes = new Map<NomJeu, THREE.Object3D[]>();
  private readonly sangs: { m: THREE.Mesh; seuil: number }[] = [];
  private readonly portes: (THREE.Mesh | null)[] = [];
  private readonly bois: [HTMLCanvasElement, CanvasRenderingContext2D] = toile(576, 480);
  private readonly gravure = texture(this.bois[0]);
  private grave = '';

  /** `mur` : où l'on compte les victoires. `portes` : le battant de chaque jeu, avec le milieu de sa face. */
  constructor(table: P3, mur: P3, portes: { g: THREE.Group; x: number; y: number; z: number; jeu: NomJeu }[]) {
    const [tx, ty, tz] = table, plat = (l: number, h: number, m: THREE.Material, x: number, y: number, a: number, haut = 0.002): THREE.Mesh => { const o = new THREE.Mesh(new THREE.PlaneGeometry(l, h), m); o.rotation.set(-Math.PI / 2, 0, a); o.position.copy(v(tx + x, ty + y, tz + haut)); o.visible = false; this.groupe.add(o); return o; };
    const craie = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.60), this.matiere({ map: this.gravure })); craie.position.copy(v(...mur)); this.groupe.add(craie);
    // le sang : d'abord quelques gouttes, puis des flaques
    for (const [i, [x, y, t]] of ([[0.36, 0.02, 0.16], [-0.42, -0.02, 0.24], [0.52, -0.12, 0.30], [-0.20, 0.22, 0.22], [0.78, 0.12, 0.34], [-0.60, 0.22, 0.36]] as const).entries())
      this.sangs.push({ m: plat(t, t, this.matiere({ map: this.eclaboussure(i + 3, false) }), x, y, i * 1.3, 0.0012 + i * 0.0001), seuil: 1 + i * 2 });
    const carte = this.matiere({ map: this.carte() }), dos = this.matiere({ map: this.dos() }), bete = this.matiere({ map: this.bete() }), os = this.matiere({ map: this.de() }), rouge = this.matiere({ map: this.tube() }), laiton = this.matiere({ color: 0x8a6526 }), ombre = new THREE.MeshBasicMaterial({ map: tache(true), color: 0, transparent: true, opacity: 0.6, depthWrite: false });
    for (const jeu of JEUX) this.restes.set(jeu, RESTES[jeu]!.map(([x, y, a], i) => {
      const o = new THREE.Group(); o.position.copy(v(tx + x, ty + y, tz)); o.rotation.y = a; o.visible = false; this.groupe.add(o);
      const pose = (l: number, h: number, m: THREE.Material, z: number, dx = 0, r = 0): void => { const p = new THREE.Mesh(new THREE.PlaneGeometry(l, h), m); p.rotation.set(-Math.PI / 2, 0, r); p.position.set(dx, z, 0); o.add(p); };
      if (jeu === 'menteur') { pose(0.085, 0.10, ombre, 0.0016, 0.004); pose(0.058, 0.082, i % 2 ? dos : carte, 0.0032); if (!i) pose(0.058, 0.082, dos, 0.0038, 0.034, -0.45); }
      else if (jeu === 'cafards') { pose(0.075, 0.075, ombre, 0.0018); pose(0.066, 0.066, bete, 0.0060); }
      else if (jeu === 'doigts') { pose(0.055, 0.055, ombre, 0.0017); const d = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.026, 0.026), os); d.position.y = 0.013; o.add(d); }
      else { pose(0.10, 0.042, ombre, 0.0019); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.0115, 0.046, 16), rouge), k = new THREE.Mesh(new THREE.CylinderGeometry(0.0122, 0.0122, 0.013, 16), laiton); for (const m of [c, k]) { m.rotation.z = Math.PI / 2; m.position.y = 0.012; o.add(m); } k.position.x = 0.028; }
      return o;
    }));
    for (const [i, { g, x, y, z, jeu }] of portes.entries()) {
      const m = this.matiere({ map: this.eclaboussure(20 + i, true) }), o = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.24), m); o.position.copy(v(x, y, z)).sub(g.position); o.userData['jeu'] = jeu; o.visible = false; g.add(o); this.portes.push(o);
    }
  }
  private matiere(o: THREE.MeshBasicMaterialParameters): THREE.MeshBasicMaterial { const m = new THREE.MeshBasicMaterial({ transparent: !!o.map, depthWrite: !o.map, ...o }); this.mats.push({ m, c: m.color.clone() }); return m; }

  // ---------- les dessins
  private eclaboussure(graine: number, coule: boolean): THREE.CanvasTexture {
    const [t, c] = toile(coule ? 256 : 200, coule ? 512 : 200), h = hasard(graine * 7919), l = t.width, x0 = l * (0.4 + 0.2 * h()), y0 = coule ? 120 : 100, sang = (a: number): string => `rgba(${46 + 26 * h()},${3 + 4 * h()},${2 + 3 * h()},${a})`;
    const rond = (x: number, y: number, r: number, a: number): void => { c.fillStyle = sang(a); c.beginPath(); for (let k = 0; k <= 14; k++) { const q = k / 14 * 2 * Math.PI, s = r * (0.75 + 0.5 * h()); c.lineTo(x + s * Math.cos(q), y + s * Math.sin(q)); } c.fill(); };
    if (coule) {                                             // une main posée, puis traînée vers le bas
      for (let k = 0; k < 5; k++) { const x = x0 - 44 + k * 21, haut = y0 - [8, 40, 48, 40, 14][k]; for (let j = 0; j < 9; j++) rond(x + 2 * h(), haut + j * 7, 8 - 0.25 * j, 0.55); const long = 70 + 210 * h(); for (let j = 0; j < 40; j++) rond(x + 5 * Math.sin(j * 0.2 + k), y0 + 34 + j * long / 40, 7.5 * (1 - j / 46), 0.26 * (1 - j / 44)); }
      for (let j = 0; j < 16; j++) rond(x0 + (h() - 0.5) * 60, y0 + 34 + (h() - 0.5) * 44, 13, 0.4);
    } else { for (let j = 0; j < 14; j++) rond(l / 2 + (h() - 0.5) * 46, l / 2 + (h() - 0.5) * 46, 14 + 18 * h(), 0.6); for (let j = 0; j < 34; j++) { const q = h() * 6.3, d = 30 + 66 * h() * h(); rond(l / 2 + d * Math.cos(q), l / 2 + d * Math.sin(q), 1 + 5 * h(), 0.8); } }
    return texture(t);
  }
  private carte(): THREE.CanvasTexture { const [t, c] = toile(116, 164); c.fillStyle = '#a4946c'; c.beginPath(); c.roundRect(1, 1, 114, 162, 9); c.fill(); c.fillStyle = '#4e130d'; c.font = '30px "Special Elite", monospace'; c.fillText('A', 10, 34); c.beginPath(); c.roundRect(48, 58, 20, 54, 9); c.fill(); c.fillStyle = 'rgba(60,8,4,.55)'; c.beginPath(); c.arc(92, 132, 24, 0, 7); c.fill(); return texture(t); }
  private dos(): THREE.CanvasTexture { const [t, c] = toile(116, 164); c.fillStyle = '#3f0f0c'; c.beginPath(); c.roundRect(1, 1, 114, 162, 9); c.fill(); c.strokeStyle = '#7d5a3a'; c.lineWidth = 2; c.strokeRect(10, 10, 96, 144); for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(10, 10 + i * 16); c.lineTo(106, 26 + i * 16); c.stroke(); } return texture(t); }
  private de(): THREE.CanvasTexture { const [t, c] = toile(64, 64); c.fillStyle = '#9a8c68'; c.fillRect(0, 0, 64, 64); c.fillStyle = 'rgba(60,30,10,.35)'; c.fillRect(0, 48, 64, 16); dessinerPoints(c, 32, 32, 60, 5, '#1c0a06'); return texture(t); }
  private tube(): THREE.CanvasTexture { const [t, c] = toile(64, 8), d = c.createLinearGradient(0, 0, 64, 0); for (const [k, x] of [[0, '#2a0604'], [0.25, '#8a1a10'], [0.4, '#c4402a'], [0.6, '#5a100a'], [1, '#2a0604']] as const) d.addColorStop(k, x); c.fillStyle = d; c.fillRect(0, 0, 64, 8); return texture(t); }
  /** Un cafard sur le dos, les pattes repliées. */
  private bete(): THREE.CanvasTexture {
    const [t, c] = toile(128, 128); c.strokeStyle = '#1d0d06'; c.lineCap = 'round'; c.lineWidth = 3;
    for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(64 + 8 * s, 50 + i * 14); c.lineTo(64 + 30 * s, 40 + i * 15); c.lineTo(64 + 22 * s, 30 + i * 20); c.stroke(); } c.lineWidth = 1.5; c.beginPath(); c.moveTo(64 + 4 * s, 24); c.quadraticCurveTo(64 + 12 * s, 4, 64 + 34 * s, 8); c.stroke(); c.lineWidth = 3; }
    const d = c.createRadialGradient(58, 56, 4, 64, 66, 42); d.addColorStop(0, '#7a4522'); d.addColorStop(0.5, '#42200d'); d.addColorStop(1, '#180a04'); c.fillStyle = d; c.beginPath(); c.ellipse(64, 66, 17, 38, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(64, 28, 9, 8, 0, 0, 7); c.fill();
    c.strokeStyle = 'rgba(12,5,2,.8)'; c.lineWidth = 2; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(49, 50 + i * 9); c.quadraticCurveTo(64, 55 + i * 9, 79, 50 + i * 9); c.stroke(); } return texture(t);
  }

  /** L'initiale de chacun et ses victoires, à la craie. */
  private graver(joueurs: readonly Assis[]): void {
    const l = joueurs.filter(j => j.victoires).sort((a, b) => b.victoires - a.victoires), cle = l.map(j => `${j.nom}:${j.victoires}`).join('|'); if (cle === this.grave) return; this.grave = cle;
    const [t, c] = this.bois; c.clearRect(0, 0, t.width, t.height); c.font = '104px "Special Elite", monospace'; c.textBaseline = 'middle'; c.lineCap = 'round'; c.fillStyle = c.strokeStyle = '#d8d4bc'; c.lineWidth = 9;
    l.forEach((j, i) => {
      const y = 66 + i * 116, g = hasard(j.place * 31 + 5), n = Math.min(15, j.victoires); c.globalAlpha = 0.9; c.fillText(j.nom.slice(0, 2), 10, y + 8, 120);
      for (let k = 0; k < n; k++) { const x = 164 + Math.floor(k / 5) * 142 + (k % 5) * 27, q = (g() - 0.5) * 14; c.globalAlpha = 0.7 + 0.3 * g(); c.beginPath(); if (k % 5 === 4) { c.moveTo(x - 122, y + 26); c.lineTo(x - 12, y - 30); } else { c.moveTo(x + q / 2, y - 40); c.lineTo(x - q / 2, y + 36); } c.stroke(); }
    });
    c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; const h = hasard(77); for (let k = 0; k < 2600; k++) { c.globalAlpha = 0.5 * h(); c.fillRect(h() * t.width, h() * t.height, 1 + 5 * h(), 1 + 3 * h()); } c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    this.gravure.needsUpdate = true;
  }

  montrer({ morts, parties }: Souvenirs, joueurs: readonly Assis[]): void {
    this.graver(joueurs);
    for (const { m, seuil } of this.sangs) m.visible = morts >= seuil;
    for (const [jeu, l] of this.restes) l.forEach((o, i) => { o.visible = (parties[jeu] ?? 0) > i; });
    for (const o of this.portes) if (o) { const n = parties[o.userData['jeu'] as NomJeu] ?? 0; o.visible = n > 0; (o.material as THREE.MeshBasicMaterial).opacity = Math.min(1, 0.55 + 0.2 * n); }
  }
  /** `l` : force de la lampe. */
  animer(l: number): void { const k = 0.05 + 0.34 * Math.max(0, l); for (const { m, c } of this.mats) m.color.setRGB(c.r * k, c.g * k * 0.86, c.b * k * 0.62); }
}
