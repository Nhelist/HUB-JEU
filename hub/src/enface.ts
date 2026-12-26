// Un jeu de cartes face au croupier : la même mise en scène qu'à plusieurs, mais il n'y a que lui et nous.
import * as THREE from 'three';
import { v, vaciller, type P3 } from './cuisson';
import type { Interface } from './interface';
import type { Acteur } from './gestes';
import type { Hote } from './hote';
import { MOBILES, Plateau, type PlanCommun } from './plateau';
import type { Regie } from './regie';
import { son } from './son';

export interface PlanEnFace extends PlanCommun { objets?: Record<string, [number, number]>; revolver?: P3; vues: Record<'jeu' | 'assis' | 'table', [P3, P3]> }
const FIXES = ['plateau', 'table', 'fondS', 'coteG', 'coteD', 'salle', 'corps'];

export class EnFace extends Plateau<PlanEnFace> implements Hote {
  readonly n = 2; readonly moi = 0; eclat = 0; ui!: Interface;
  vivre: (t: number, dt: number, l: number) => void = () => {};
  constructor(regie: Regie, private readonly nomDecor: string, private readonly pieces: string[], private readonly graine: number) { super(regie); }
  async charger(reduit: boolean, avance: (k: number) => void): Promise<void> {
    await this.preparer(this.nomDecor, [...FIXES, ...MOBILES, ...this.pieces], FIXES, reduit, avance);
    if (innerWidth < innerHeight) this.plan.vues.jeu = [[0, -1.12, 0.98], [0, 0.10, 0.20]];         // téléphone debout : on se penche, les cartes grandissent
    await this.monterMains();
  }

  acteur(s: number): Acteur { return s ? this as unknown as Acteur : this.nous!; }
  pt(s: number, cote: number, r: number, z = 0): P3 { return s ? [-cote, r * 0.80, z] : [cote, -r, z]; }
  flanc(s: number): number { return s ? 1 : -1; }
  face(s: number): number { return s ? Math.PI : 0; }
  oeilDe(s: number): THREE.Vector3 { return s ? this.oeilMonde() : this.regie.position.clone(); }
  zone(): { centre: P3; taille: P3 } { return { centre: [0, 0.90, 0.72], taille: [0.62, 0.30, 0.52] }; }
  nom(s: number): string { return s ? 'Lui' : 'Toi'; }
  phrase(s: number, toi: string, autre: string): string { return s ? `Il ${autre}` : toi; }
  dire(t: string, duree?: number): void { this.ui.dire(t, duree); }
  attendre(k: number): Promise<void> { return this.regie.attendre(k); }
  attention(s: number | null): void { this.cible = s === 0 ? this.regie.position.clone() : s === 1 ? v(0, -0.1, 0.1) : null; }
  async cadrer(s: number | null): Promise<void> { if (s === 0) return; const { jeu } = this.plan.vues; await this.regie.aller({ par: [jeu[0]], vers: [s ? [0, 0.60, 0.62] : jeu[1]], duree: 0.9, marche: false }, s ? 54 : 60); }
  sursauter(sauf: number | null): void { if (sauf !== 1) { this.crispe = 1; void this.regie.attendre(0.7).then(() => { this.crispe = 0; }); } }
  /** Son œil cligne trois fois : souvent quand il ment, rarement sinon. */
  async trahir(ment: boolean): Promise<void> {
    if (Math.random() > (ment ? 0.72 : 0.12)) return;
    for (let i = 0; i < 3; i++) { this.paupiereFermee = 1; await this.attendre(0.07); this.paupiereFermee = 0; await this.attendre(0.09); }
  }
  async tuer(s: number): Promise<void> { if (s) await this.toucher(true); else { son.acouphene(); await this.regie.fondu(1, 0.5); } }

  animer(t: number, dt: number): void {
    this.eclat = Math.max(0, this.eclat - dt * 7); const l = this.courant.value * vaciller(t, this.graine, 2.85), feu = this.eclat ** 2;
    this.eclairer(l + feu * 5, 1 + feu * 3); this.animerCommun(t, dt, l + feu * 2, l); this.vivre(t, dt, l);
  }
}
