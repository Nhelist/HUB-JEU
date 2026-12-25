// La ruelle du menu, rejouée : le judas qui surveille, et celui qui marche derrière. Aucun décor nouveau.
import * as THREE from 'three';
import { image, tache, v, type P3 } from '../cuisson';
import { Lieu, type Plan } from '../lieu';
import { presence } from '../presence';
import type { Regie } from '../regie';
import { reglages } from '../reglages';
import { LONGUEUR } from './regles';

/** Où l'on s'arrête, devant la porte. */
const ARRIVEE = -1.25;
export const DEPART = ARRIVEE - LONGUEUR;

export class Ruelle {
  private readonly lieu = new Lieu();
  readonly scene = this.lieu.scene;
  plan!: Plan;
  /** Appelé à chaque image, avant le dessin. */
  suivre: (dt: number) => void = () => {};
  /** Ouverture voulue du volet, et force du regard : de 0 à 1. */
  volet = 0;
  pas = 0;
  private regard = 0;
  /** Ampoule voulue pour cette ruelle ; elle baisse quand l'œil s'ouvre. */
  lampe = 1;
  private oeilPorte!: THREE.Mesh;
  private lueur!: THREE.Sprite;
  private lui!: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private homme!: THREE.Mesh;
  private readonly temps = { value: 0 };

  constructor(private readonly regie: Regie) {}

  async charger(reduit: boolean, avance: (k: number) => void): Promise<void> {
    const [yeux] = await Promise.all([image('images/oeil.webp', true), this.lieu.charger(reduit, avance)]);
    yeux.colorSpace = THREE.SRGBColorSpace;
    this.plan = this.lieu.plan; this.plan.vues['depart'] = [this.oeil(0), [0.2, 0, 1.75]];
    const { porte: [px, , , jz] } = this.plan;
    this.lueur = new THREE.Sprite(new THREE.SpriteMaterial({ map: tache(), color: 0xffb04a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    this.lueur.position.copy(v(px, -0.22, jz + 0.03)); this.lueur.scale.set(1.5, 0.9, 1); this.scene.add(this.lueur);
    const t = yeux.clone(); t.repeat.set(1 / 14, 1); t.needsUpdate = true;      // un œil bien plus grand que le judas
    this.oeilPorte = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.74), new THREE.MeshBasicMaterial({ map: t, transparent: true, color: 0xffe2ae }));
    this.oeilPorte.position.copy(v(px, -0.12, jz - 0.02)); this.oeilPorte.visible = false; this.scene.add(this.oeilPorte);
    this.lui = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), presence(yeux, this.temps)); this.lui.visible = false; this.scene.add(this.lui);
    const de = this.lieu.invite; this.homme = new THREE.Mesh(de.geometry, de.material.clone()); this.homme.visible = false; this.scene.add(this.homme);
    (this.homme.material as THREE.ShaderMaterial).uniforms['lampe'].value = v(...this.plan.lampe);
  }

  /** Place des yeux quand on a fait `pos` mètres. */
  oeil(pos: number): P3 { return [0.05 + 0.17 * pos / LONGUEUR, DEPART + pos, 1.62]; }

  avancer(pos: number): void {
    const [x, y, z] = this.oeil(pos), k = reglages.secousses ? 1 : 0;
    this.pas = pos / 0.62 * Math.PI;
    this.regie.position.copy(v(x + k * Math.sin(this.pas) * 0.012, y, z + k * Math.abs(Math.sin(this.pas)) * 0.03));
    this.regie.cible.copy(v(0.2 + 0.05 * pos / LONGUEUR, 0, 1.75 - 0.2 * pos / LONGUEUR));
    this.regie.champ = 30 + 8 * pos / LONGUEUR;
  }

  /** Chaque ruelle ressemble à la précédente, à quelque chose près. */
  changer(n: number): void {
    const { objets, ecransRue, leviers } = this.lieu, sans = (oui: boolean, ...o: THREE.Object3D[]) => { for (const x of o) x.visible = !oui; };
    sans(n >= 3, objets['digicode'], ...ecransRue); sans(n >= 5, objets['armoire'], ...leviers);
    this.lieu.guetteurVisible = n % 2 === 0;
    this.homme.visible = n >= 4; this.homme.position.copy(v(-0.42, n % 2 ? -0.55 : -2.3, 0)); this.homme.rotation.y = 0.2;
    this.lampe = n >= 6 ? 0.45 : 1;
    this.lieu.enseigne = null; this.volet = 0; this.lui.visible = false;
  }
  set porte(x: number) { this.lieu.porte.rotation.y = 1.5 * x; }

  /** Il se tient juste derrière : `la` va de 0 (loin) à 1 (tout contre). */
  montrer(la: number): void {
    const { x, y, z } = this.regie.position;
    this.lui.visible = true; this.lui.position.set(x, y + 0.3, z + 1.5); this.lui.rotation.y = Math.PI; this.lui.material.uniforms['la'].value = la;
  }

  animer(t: number, dt: number): void {
    this.temps.value = t; this.suivre(dt);
    this.lieu.volet += (this.volet - this.lieu.volet) * (1 - Math.exp(-dt * 16));
    this.regard += ((this.volet > 0.9 ? 1 : 0) - this.regard) * (1 - Math.exp(-dt * 14));
    this.lueur.material.opacity = 0.4 * this.regard * (0.9 + 0.1 * Math.sin(t * 31));
    this.oeilPorte.visible = this.regard > 0.05; this.oeilPorte.scale.y = this.regard;
    this.lieu.enseigne = this.regard > 0.05 ? 1 - 0.9 * this.regard : null;     // l'œil prend toute la lumière
    this.lieu.courant.rue = this.lampe * (1 - 0.7 * this.regard);
    this.lieu.regarder(0, -1);
    this.lieu.animer(t, dt, -this.regie.position.z);
  }
}
