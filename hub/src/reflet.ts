// Se choisir une allure : on se voit assis en face de soi, et on change de tête, de manteau et de mains.
import * as THREE from 'three';
import { MAINS, TENUES, TETES } from './allures';
import { Membre, type Squelette } from './membres';
import { Mains } from './mains';
import type { Allure } from './multi/salon';
import { son } from './son';

const RANGS: { cle: keyof Allure; nom: string; noms: string[] }[] = [{ cle: 'tete', nom: 'Tête', noms: TETES }, { cle: 'tenue', nom: 'Manteau', noms: TENUES }, { cle: 'mains', nom: 'Mains', noms: MAINS }];
const vec = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
let formes: Promise<Mains> | null = null;

/** Notre main levée devant le reflet, à droite de l'image. */
export class MainLevee {
  readonly groupe = new THREE.Group();
  private matieres: THREE.ShaderMaterial[] = [];
  private membre: Membre | null = null;
  private temps = 0;
  static async creer(lampe: THREE.Vector3): Promise<MainLevee> {
    const m = new MainLevee(), mains = await (formes ??= Mains.charger().catch((e: unknown) => { formes = null; throw e; }));
    const q: Squelette = { epaule: vec(0.30, -0.62, 0.10), coude: vec(0.36, -0.50, -0.30), poignet: vec(0.235, -0.235, -0.56), paume: vec(0, 0, 0), doigts: vec(-0.12, 1, -0.10).normalize(), dedans: vec(-0.15, -0.10, -1).normalize() };
    const { doigte, paume, poser } = mains.fabriquer(q, true, 1, 3); q.paume = paume;
    m.membre = new Membre(q, doigte, 1.1, vec(0.4, -0.5, 0)); const { peau, manche, matieres } = poser(m.membre.os, q);
    for (const { uniforms: u } of matieres) { u['lampe'].value = lampe; u['gain'].value = 1.5; } m.matieres = matieres; m.groupe.add(peau, manche); return m;
  }
  set soin(x: number) { for (const { uniforms: u } of this.matieres) u['soin'].value = x; }
  animer(dt: number, camera: THREE.Camera): void {
    const t = this.temps += dt, b = this.membre!; this.groupe.position.copy(camera.position); this.groupe.quaternion.copy(camera.quaternion);
    b.plier({ p: b.s.paume.clone().add(vec(0.004 * Math.sin(t * 0.9), 0.005 * Math.sin(t * 1.3), 0)), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.05 * Math.sin(t * 0.7), 0.16 * Math.sin(t * 0.45), 0)), plie: 0.22 + 0.16 * Math.sin(t * 0.8) });
  }
  jeter(): void { this.groupe.removeFromParent(); for (const m of this.matieres) m.dispose(); }
}

/** Le panneau du choix. `montrer` est appelé à chaque changement ; la promesse rend l'allure gardée, ou null si on renonce. */
export function choisirAllure(parent: HTMLElement, depart: Allure, montrer: (a: Allure) => void): Promise<Allure | null> {
  const a = { ...depart }, f = document.createElement('form'); f.id = 'reflet';
  return new Promise(ok => {
    const finir = (r: Allure | null): void => { removeEventListener('keydown', echap, true); f.remove(); ok(r); }, echap = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.stopImmediatePropagation(); finir(null); } };
    for (const { cle, nom, noms } of RANGS) {
      const d = document.createElement('div'), t = document.createElement('span'), l = document.createElement('output'); d.setAttribute('role', 'group'); d.setAttribute('aria-label', nom); t.textContent = nom; l.textContent = noms[a[cle]];
      const fleche = (sens: number, dire: string): HTMLButtonElement => { const b = document.createElement('button'); b.type = 'button'; b.textContent = sens < 0 ? '<' : '>'; b.setAttribute('aria-label', dire); b.onclick = () => { a[cle] = (a[cle] + sens + noms.length) % noms.length; l.textContent = noms[a[cle]]; son.touche(); montrer({ ...a }); }; return b; };
      d.append(t, fleche(-1, `${nom} précédente`), l, fleche(1, `${nom} suivante`)); f.append(d);
    }
    const p = document.createElement('p'), oui = document.createElement('button'), non = document.createElement('button'); oui.textContent = 'C’est moi'; non.type = 'button'; non.textContent = 'Laisser tomber'; non.onclick = () => finir(null); p.append(non, oui); f.append(p);
    f.onsubmit = e => { e.preventDefault(); finir(a); };
    parent.append(f); addEventListener('keydown', echap, true); oui.focus({ preventScroll: true });
  });
}
