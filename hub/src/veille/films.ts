// Les six pièces filmées : on recharge les vrais décors du hub, on les range comme il faut, puis on les dérange.
import * as THREE from 'three';
import { Table as Duel } from '../chevrotine/table';
import { image, v, type P3 } from '../cuisson';
import { Table as Four } from '../doigts/table';
import { Lieu } from '../lieu';
import type { Regie } from '../regie';
import { Table as Bloc } from '../saignee/table';
import type { Camera } from './regles';

const L = 560, H = 452;
interface Piece { scene: THREE.Scene; vue: [P3, P3]; champ: number; animer: (t: number, dt: number) => void; gain: number }
interface Salle { objets: Record<string, THREE.Mesh>; scene: THREE.Scene; tete: THREE.Group; courant: { value: number }; paupiereFermee: number; cible: THREE.Vector3 | null }

export class Films {
  readonly toile = new THREE.WebGLRenderTarget(L, H, { type: THREE.HalfFloatType, samples: 2 });
  private readonly oeil = new THREE.PerspectiveCamera(60, L / H, 0.03, 40);
  private readonly lieu = new Lieu();
  private readonly duel: Duel; private readonly bloc: Bloc; private readonly four: Four;
  private pieces!: Record<Camera, Piece>;
  private faire!: Record<string, (oui: boolean) => void>;

  constructor(regie: Regie) { this.duel = new Duel(regie); this.bloc = new Bloc(regie); this.four = new Four(regie); }

  async charger(avance: (k: number) => void): Promise<void> {
    const faits = [0, 0, 0, 0], suivre = (i: number) => (k: number) => { faits[i] = k; avance((faits[0] * 1.5 + faits[1] + faits[2] + faits[3]) / 4.5); };
    const [yeux] = await Promise.all([image('images/oeil.webp', true), this.lieu.charger(true, suivre(0)), this.duel.charger(true, suivre(1)), this.bloc.charger(true, suivre(2)), this.four.charger(true, suivre(3))]);
    yeux.colorSpace = THREE.SRGBColorSpace;
    this.ranger(yeux);
  }

  /** Une silhouette noire, copie de celle qui attend dans la cave. */
  private homme(scene: THREE.Object3D, p: P3, tourne: number, lampe: P3, taille = 1): (oui: boolean) => void {
    const de = this.lieu.invite, mat = de.material.clone(), o = new THREE.Mesh(de.geometry, mat);
    mat.uniforms['lampe'].value = v(...lampe); mat.uniforms['vive'].value = 0.55;
    o.position.copy(v(...p)); o.rotation.y = tourne; o.scale.setScalar(taille); o.visible = false; scene.add(o);
    return oui => { o.visible = oui; };
  }
  silhouette(scene: THREE.Object3D, p: P3, tourne: number, lampe: P3): (oui: boolean) => void { return this.homme(scene, p, tourne, lampe); }

  private ranger(yeux: THREE.Texture): void {
    const { lieu, duel, bloc, four } = this, { plan, courant } = lieu, { cave, escalier: esc } = plan;
    lieu.guetteurVisible = false; lieu.inviteVisible = false;
    const lumiereLieu = (t: number, dt: number, y: number) => lieu.animer(t, dt, y);
    const vueRue: P3 = [-1.15, -5.6, 3.1], vueEsc: P3 = [0.6, esc.y1 + (esc.yb - esc.y1) * 0.98, cave.zc + 2.1], vueCave: P3 = [cave.xd - 1.0, cave.yc + 0.35, cave.zc + 1.95];
    const salle = (s: Duel | Bloc | Four, gain: number): Piece => ({ scene: s.scene, vue: [[1.02, -1.48, 1.30], [-0.10, 0.55, 0.24]], champ: 60, gain, animer: (t, dt) => s.animer(t, dt) });
    this.pieces = {
      rue: { scene: lieu.scene, vue: [vueRue, [0.15, 0, 1.25]], champ: 50, gain: 1.6, animer: (t, dt) => lumiereLieu(t, dt, -5) },
      escalier: { scene: lieu.scene, vue: [vueEsc, [plan.porte[0], 0.4, 0.9]], champ: 60, gain: 1.9, animer: (t, dt) => lumiereLieu(t, dt, 2) },
      cave: { scene: lieu.scene, vue: [vueCave, [plan.table[0] - 0.45, plan.table[1] + 1.0, cave.zc + 0.80]], champ: 66, gain: 1.7, animer: (t, dt) => lumiereLieu(t, dt, 9) },
      duel: salle(duel, 1.9), bloc: salle(bloc, 1.3), four: salle(four, 1.6),
    };

    // le croupier dort, la tête basse
    for (const s of [duel, bloc, four]) { s.paupiereFermee = 1; s.tete.rotation.x = 0.16; }
    for (const x of Object.keys(bloc.plan.objets)) bloc.scene.add(bloc.objets[x]);

    const voir = (...o: THREE.Object3D[]) => (oui: boolean) => { for (const x of o) x.visible = !oui; };
    const tourner = (o: THREE.Object3D, f: (o: THREE.Object3D) => void) => { const p = o.position.clone(), r = o.rotation.clone(); return (oui: boolean) => { o.position.copy(p); o.rotation.copy(r); if (oui) f(o); }; };
    const ensemble = (l: ((oui: boolean) => void)[]) => (oui: boolean) => { for (const f of l) f(oui); };
    const noir = (s: Salle, cam: Camera) => { const g = this.pieces[cam].gain; return (oui: boolean) => { s.courant.value = oui ? 0.02 : 1; this.pieces[cam].gain = oui ? g * 0.4 : g; }; };
    const eveiller = (s: Salle, cam: Camera) => (oui: boolean) => { s.paupiereFermee = oui ? 0 : 1; s.cible = oui ? v(...this.pieces[cam].vue[0]) : null; s.tete.rotation.x = oui ? 0 : 0.16; };
    const decapiter = (s: Salle) => (oui: boolean) => { s.tete.visible = !oui; };

    // un œil ouvert dans la porte en fer, d'un côté ou de l'autre
    const t = yeux.clone(); t.repeat.set(1 / 14, 1); t.needsUpdate = true;
    const ouvrirOeil = (y: number, z: number, dos: boolean, l: number) => {
      const o = new THREE.Mesh(new THREE.PlaneGeometry(l, l * 0.775), new THREE.MeshBasicMaterial({ map: t, transparent: true, color: 0xb8ae90 }));
      o.position.copy(v(plan.porte[0], y, z)); o.rotation.y = dos ? Math.PI : 0; o.visible = false; lieu.scene.add(o);
      return (oui: boolean) => { o.visible = oui; };
    };

    const tele = [lieu.objets['tele'], lieu.vitreTele], [tx, ty, tz] = plan.table;
    const pivot = new THREE.Group(); pivot.position.copy(v(tx, ty + 0.12, tz)); tele[0].parent!.add(pivot); for (const o of tele) { o.position.sub(pivot.position); pivot.add(o); }
    const outils = Object.keys(bloc.plan.objets).map(x => bloc.objets[x]);
    this.faire = {
      'rue.digicode': voir(lieu.objets['digicode'], ...lieu.ecransRue), 'rue.armoire': voir(lieu.objets['armoire'], ...lieu.leviers),
      'rue.homme': this.homme(lieu.scene, [plan.lampe[0] - 0.55, -1.5, 0], 0.2, plan.lampe), 'rue.noir': o => { courant.rue = o ? 0 : 1; },
      'rue.porte': o => { lieu.porte.rotation.y = o ? 1.25 : 0; }, 'rue.judas': ouvrirOeil(-0.12, 1.35, false, 0.85),
      'escalier.homme': this.homme(lieu.scene, [plan.porte[0] - 0.1, esc.y1 + (esc.yb - esc.y1) * 0.62, cave.zc * 0.62], 0, plan.ampoule), 'escalier.noir': o => { courant.escalier = o ? 0 : 1; },
      'escalier.porte': o => { lieu.porte.rotation.y = o ? 1.25 : 0; }, 'escalier.oeil': ouvrirOeil(0.45, 1.30, true, 0.85),
      'cave.tele': voir(pivot), 'cave.teleTournee': o => { pivot.rotation.y = o ? 2.5 : 0; }, 'cave.homme': this.homme(lieu.scene, [tx - 1.95, ty + 1.0, cave.zc], 0.9, plan.lampeCave),
      'cave.noir': o => { courant.cave = o ? 0 : 1; }, 'cave.porte': o => { lieu.portesJeu[1].rotation.y = o ? 1.45 : 0; }, 'cave.trappe': o => { lieu.portesJeu[3].rotation.y = o ? -2.1 : 0; },
      'duel.fusil': voir(duel.arme), 'duel.tete': decapiter(duel), 'duel.fusilTourne': tourner(duel.arme, o => { o.rotation.y = 1.25; o.position.x += 0.25; }),
      'duel.homme': this.homme(duel.scene, [-1.25, 0.75, -0.8], 0.6, duel.plan.lampe), 'duel.noir': noir(duel, 'duel'), 'duel.oeil': eveiller(duel, 'duel'),
      'bloc.tete': decapiter(bloc), 'bloc.outil': voir(...outils.slice(0, 4)), 'bloc.outils': ensemble(outils.slice(4).map((o, i) => tourner(o, q => { q.position.x += 0.42 + i * 0.03; q.position.z += 0.16; }))),
      'bloc.homme': this.homme(bloc.scene, [-1.25, 0.75, -0.8], 0.6, bloc.plan.lampe), 'bloc.noir': noir(bloc, 'bloc'), 'bloc.oeil': eveiller(bloc, 'bloc'),
      'four.hachoir': voir(four.hachoir), 'four.hachoirPlante': tourner(four.hachoir, o => { o.position.x -= 0.95; o.position.z += 0.3; o.rotation.y = 1.9; }),
      'four.homme': this.homme(four.scene, [-0.55, 1.15, -0.8], 0.4, four.plan.lampe), 'four.noir': noir(four, 'four'), 'four.tete': decapiter(four), 'four.oeil': eveiller(four, 'four'),
    };
  }

  /** Fait apparaître une anomalie, ou remet la pièce en ordre. */
  changer(id: string, oui: boolean): void { this.faire[id](oui); }
  toutRanger(): void { for (const id in this.faire) this.faire[id](false); }

  /** Filme une pièce dans `toile`. */
  filmer(rendu: THREE.WebGLRenderer, cam: Camera, t: number, dt: number): number {
    const p = this.pieces[cam], c = this.oeil;
    p.animer(t, dt);
    c.fov = p.champ; c.updateProjectionMatrix(); c.position.copy(v(...p.vue[0])); c.lookAt(v(...p.vue[1])); c.rotateY(Math.sin(t * 0.22) * 0.05); c.updateMatrixWorld();
    this.tirer(rendu, p.scene, c);
    return p.gain;
  }
  /** Filme n'importe quelle scène depuis n'importe où : sert pour la loge elle-même. */
  filmerScene(rendu: THREE.WebGLRenderer, scene: THREE.Scene, de: P3, vers: P3, champ: number): void {
    const c = this.oeil; c.fov = champ; c.updateProjectionMatrix(); c.position.copy(v(...de)); c.lookAt(v(...vers)); c.updateMatrixWorld();
    this.tirer(rendu, scene, c);
  }
  private tirer(rendu: THREE.WebGLRenderer, scene: THREE.Scene, c: THREE.Camera): void {
    const avant = rendu.getRenderTarget(); rendu.setRenderTarget(this.toile); rendu.render(scene, c); rendu.setRenderTarget(avant);
  }
}
