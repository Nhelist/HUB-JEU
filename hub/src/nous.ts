// Nos propres mains : hors de vue sous l'écran, elles montent quand on se sert d'un objet.
import * as THREE from 'three';
import type { Acteur, Visage } from './gestes';
import type { Mains, MainNue } from './mains';
import { Membre, type Squelette } from './membres';
import type { Regie } from './regie';

const vec = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

export class Nous implements Acteur {
  readonly moi = true;
  /** Notre corps : à la place de la caméra, tourné comme elle, sans pencher la tête. */
  readonly corps = new THREE.Group();
  readonly bras: Membre[] = [];
  readonly nues: MainNue[] = [];
  private penche = 0;

  constructor(mains: Mains, private readonly regie: Regie) {
    for (const s of [1, -1]) {
      const q: Squelette = { epaule: vec(0.26 * s, -0.30, 0.40), coude: vec(0.38 * s, -0.62, 0.66), poignet: vec(0.20 * s, -0.68, -0.05), paume: vec(0, 0, 0), doigts: vec(0, 0, -1), dedans: vec(0, -1, 0) };
      const { doigte, paume, poser } = mains.fabriquer(q, s > 0, 1, 4.5); q.paume = paume;
      const b = new Membre(q, doigte, 1.12, vec(0.8 * s, -0.55, 0.1)), n = poser(b.os, q); this.corps.add(n.peau, n.manche); this.bras.push(b); this.nues.push(n);
    }
    this.corps.visible = false;
  }
  repos(b: Membre): THREE.Vector3 { return this.corps.localToWorld(b.s.paume.clone().add(vec(0, -0.30, 0.25))); }
  renverser(): void {}
  visage(): Visage {
    const oeil = this.regie.position.clone(), avant = this.regie.cible.clone().sub(oeil).normalize(), droite = avant.clone().cross(vec(0, 1, 0)).normalize(), haut = droite.clone().cross(avant);
    return { oeil, avant, droite, haut, bouche: oeil.clone().addScaledVector(avant, 0.27).addScaledVector(haut, -0.125), cou: oeil.clone().addScaledVector(haut, -0.25), oreille: 0.19 };
  }
  placer(): void { const { position: p, cible: c } = this.regie; this.corps.position.copy(p); this.corps.rotation.set(0, Math.atan2(p.x - c.x, p.z - c.z), 0); this.corps.updateMatrixWorld(true); }

  animer(dt: number): void {
    const actif = this.bras.some(b => b.occupee || b.bouge); this.placer();
    if (!actif) { this.corps.visible = false; this.penche = 0; return; }
    const tour = this.corps.quaternion.clone(), avant = vec(0, 0, -1).applyQuaternion(tour); let besoin = 0;
    if (!this.corps.visible) for (const b of this.bras) if (!b.occupee) b.ranger(this.repos(b), tour);
    this.corps.visible = true;
    for (const b of this.bras) { b.avancer(dt, { p: this.repos(b), q: tour, plie: 0.25 }); besoin = Math.max(besoin, b.poignetDe(b.ici).distanceTo(this.corps.localToWorld(b.s.epaule.clone())) - b.portee); }
    this.penche += (Math.min(0.5, Math.max(0, besoin * 1.15)) - this.penche) * (1 - Math.exp(-dt * 10));
    this.corps.position.addScaledVector(avant, this.penche); this.corps.updateMatrixWorld(true);
    const inverse = tour.invert(); for (const b of this.bras) b.plier({ p: this.corps.worldToLocal(b.ici.p.clone()), q: inverse.clone().multiply(b.ici.q), plie: 0, d: b.ici.d });
  }
}
