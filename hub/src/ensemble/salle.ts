// La salle à plusieurs : la table ronde, les personnages assis en face, leurs bras, leurs noms. Aucune règle ici.
import * as THREE from 'three';
import { Amorti } from '../amorti';
import { chargerDecor, parMatrice, v, vaciller, type P3 } from '../cuisson';
import type { Interface } from '../interface';
import { HAUT, type Morceau, type PlanTable } from '../etabli';
import { Gestes, type Acteur, type Visage } from '../gestes';
import { Mains } from '../mains';
import { derriere } from '../derriere';
import { Nous } from '../nous';
import { reglages } from '../reglages';
import { Ombre } from '../ombre';
import type { Regie } from '../regie';
import { copier, separer, siege, Tetes, varier } from '../allures';
import type { Allure, Geste } from '../multi/salon';
import { eclaircir, attacher, Membre, partsHaut, type Prise, type Squelette } from '../membres';
import { courber, fremir, POINTER } from '../doigte';
import { son } from '../son';

export interface PlanSalle extends PlanTable {
  rayon: number; sieges: number[][][]; coude: P3; gamelle: [number, number]; puits: number; treuil: P3; ardoise: number[][]; sonnette: [number, number];
  vues: Record<'jeu' | 'assis' | 'table' | 'fond', [P3, P3]>;
}
export interface Joueur { place: number; nom: string; allure: Allure }
/** Une ligne du petit écran. */
export interface Ligne { reste?: number; max?: number; valeur?: string; note?: string; mort: boolean }

const PERSOS = [0, 1, 2], COTES = ['D', 'G'] as const;
const FIXES = ['plateau', 'table', 'fondS', 'coteG', 'coteD', 'salle'];
const PIECES = ['gamelle', 'margelle', 'treuil', 'ardoise', 'sonnette'];
/** Angle de chaque siège autour de la table, depuis le fond, selon le nombre de joueurs. Le nôtre est à 180°. */
const ANGLES: Record<number, number[]> = { 2: [0], 3: [-55, 55], 4: [-55, 0, 55] };
const ORIGINE = [-55, 0, 55];
/** Position de la tête par rapport à la hanche, dans le repère de la chaise. */
const HANCHE: P3 = [0, 0.05, 0.45], TETE: P3 = [0, -0.06, 1.34], COU: P3 = [0, 0.01, 1.19];

/** Le bras d'un personnage dans le repère de sa chaise, d'après scene/attables.py : celui qu'il a à sa gauche (1) ou à sa droite (-1). */
const squelette = (m: number[][], p: number, s: number): Squelette => {
  const x = (p === 1 ? 0.05 : 0.13) * s, y = -0.46 + (p === 0 && s > 0 ? 0.07 : 0) + (p === 2 && s < 0 ? 0.10 : 0), o = parMatrice(m, 0, 0, 0), t = (a: number, b: number, c: number): THREE.Vector3 => parMatrice(m, a, b, c);
  return { epaule: t(0.225 * s, 0.04, 1.05), coude: t(0.285 * s, -0.13, 0.87), poignet: t(x * 1.05, y + 0.03, 0.832), paume: t(0, 0, 0), doigts: t(0, -1, 0).sub(o), dedans: t(0, 0, -1).sub(o) };
};

class Invite implements Acteur {
  /** Angle, autour de la table, auquel son corps a été modelé. */
  origine = 0;
  /** Toutes ses matières, pour qu'il soit éclairé avec le reste et s'éteigne quand il meurt. */
  readonly mats: { m: THREE.ShaderMaterial; gain: number }[] = [];
  readonly tour = new THREE.Group();
  readonly corps = new THREE.Group();
  /** Sa main gauche, puis la droite, celle de la gâchette. */
  readonly bras: Membre[] = [];
  readonly hanche = new THREE.Vector3();
  readonly tete = new THREE.Vector3();
  /** Sa tête, et ce qui apparaît quand il n'en a plus. */
  crane!: THREE.Mesh; moignon!: THREE.Mesh;
  /** Secondes pendant lesquelles le cou saigne encore. */
  saigne = 0;
  axe = new THREE.Vector3(1, 0, 0);
  penche = 0; choc = 0; mort = 0;
  /** De combien il peut tourner les épaules : plus quand il met en joue. */
  ampleur = 0.22;
  /** Il se tient droit, même si ses mains sont loin. */
  droit = false;
  /** Le cou, autour duquel la tête tourne ; ce qui est devant lui, dans le repère du corps. */
  readonly cou = new THREE.Vector3();
  readonly avant = new THREE.Vector3();
  private readonly pose = new THREE.Vector3();
  /** Tête en arrière, et tête tournée : ce qu'on veut, et où elle en est. */
  /** Il est visé : il se crispe. Un coup de feu vient de partir : il sursaute. */
  vise = false; peur = 0; sursaut = 0;
  /** Ce que le corps en montre : un choc prend quelques centièmes à traverser quelqu'un, il ne le déplace pas d'un coup. */
  readonly tressaut = new Amorti(); readonly secoue = new Amorti();
  /** Il se penche, il se tourne, il suit des yeux : le mouvement se lance avant d'aller vite. */
  readonly elans = { penche: new Amorti(), vire: new Amorti(), lacet: new Amorti() };
  /** À quel point sa manche a quitté la table. */
  readonly manches: { value: number }[] = [];
  voulue = 0; bascule = 0; lacet = 0; lacetVoulu = 0;
  /** Ce qu'il dit avec sa tête : quoi, et depuis combien de secondes. */
  mime: { g: Geste; t: number } | null = null;
  private hoche = 0; private nie = 0; private temps = 0;
  /** Il rit : ses épaules sautent. De 0 à 1. */
  rire = 0;
  repos(b: Membre): THREE.Vector3 { return b.s.paume.clone().applyQuaternion(this.tour.quaternion); }
  renverser(k: number): void { this.voulue = k; }
  /** La tête est détachée du buste : on la tourne autour du cou. */
  fixer(crane: THREE.Mesh): void { this.crane = crane; this.pose.copy(crane.position).sub(this.cou); }
  tournerTete(dt: number): void {
    const s = 1 - Math.exp(-dt * 6), q = new THREE.Quaternion(); this.bascule += (this.voulue - this.bascule) * s; this.lacet = this.elans.lacet.suivre(this.lacetVoulu, dt, 7);
    let oui = 0, non = 0, rit = 0; this.temps += dt;
    if (this.mime) {
      const { g } = this.mime, x = (this.mime.t += dt) / (g === 'rire' ? 1.9 : 1.6), force = Math.sin(Math.PI * Math.min(1, x)) ** 0.6; if (x >= 1) this.mime = null;
      if (g === 'oui') oui = -force * (0.5 - 0.5 * Math.cos(x * Math.PI * 5.6)); else if (g === 'non') non = force * Math.sin(x * Math.PI * 5.4); else if (g === 'rire') rit = force;
    }
    const vite = 1 - Math.exp(-dt * 18); this.hoche += (oui * 1.35 + rit * (0.85 + 0.16 * Math.sin(this.temps * 24)) - this.hoche) * vite; this.nie += (non - this.nie) * vite; this.rire += (rit - this.rire) * vite;
    this.crane.quaternion.setFromAxisAngle(HAUT, this.lacet + 0.52 * this.nie).multiply(q.setFromAxisAngle(this.avant.clone().cross(HAUT).normalize(), 0.34 * (this.bascule + this.hoche)));
    this.crane.position.copy(this.pose).applyQuaternion(this.crane.quaternion).add(this.cou);
  }
  visage(): Visage {
    const q = this.corps.getWorldQuaternion(new THREE.Quaternion()).multiply(this.crane.quaternion), avant = this.avant.clone().applyQuaternion(q), haut = HAUT.clone().applyQuaternion(q), droite = avant.clone().cross(haut);
    const o = this.corps.localToWorld(this.cou.clone()), pt = (f: number, h: number): THREE.Vector3 => o.clone().addScaledVector(avant, f).addScaledVector(haut, h);
    return { avant, haut, droite, bouche: pt(0.165, 0.075), oeil: pt(0.145, 0.165), cou: pt(0.01, 0), oreille: 0.115 };
  }
  /** Vers qui le corps se tourne, un peu. */
  regarde: THREE.Vector3 | null = null;
  vire = 0;
}

export abstract class Salle<E = unknown> extends Gestes<PlanSalle> {
  ui!: Interface;
  n = 2; moi = 0; joueurs: Joueur[] = [];
  protected readonly invites = new Map<number, Invite>();
  /** Les personnages déjà fabriqués, par place et par allure. */
  private readonly persos = new Map<string, Invite>();
  /** Les corps modelés, tête à part. */
  private modeles!: { buste: THREE.BufferGeometry; crane: THREE.BufferGeometry; manches: THREE.BufferGeometry[]; siege: THREE.Matrix4 }[];
  private readonly cartons = new Map<number, THREE.Group>();
  protected readonly papier: THREE.MeshBasicMaterial[] = [];
  private mains!: Mains;
  nous!: Nous;
  eclat = 0;
  /** Graine du vacillement de la lampe. */
  protected graine = 3;

  constructor(regie: Regie) { super(regie); }
  oeilDe(s: number): THREE.Vector3 { return this.tete(s); }
  acteur(s: number): Acteur { return s === this.moi ? this.nous : this.invites.get(s)!; }

  /** Les pièces prises dans le décor du jeu à deux, et celles de la salle qui servent à ce jeu. */
  protected abstract readonly source: { nom: string; groupes: string[]; gains: Record<string, number>; pieces: string[] };
  protected abstract monter(plan: never, avance: (k: number) => void): Promise<void> | void;
  /** Une partie commence : tout est remis à neuf. */
  abstract debut(e: E): void;
  /** On revient après une coupure : la table reprend l'état de la partie, sans animation. */
  abstract remettre(e: E): void;
  /** Joue un événement. `e` est l'état d'après, `suite` tous les événements de l'étape. */
  abstract jouer(ev: { quoi: string }, e: E, suite: { quoi: string }[]): Promise<void>;
  /** Quelqu'un a quitté la partie : ce qu'il avait devant lui disparaît. */
  oublierJoueur(_s: number): void {}
  /** C'est à nous : pose ce sur quoi on peut cliquer. */
  abstract choisir(e: E, envoyer: (a: unknown) => void): void;
  /** Le temps est écoulé, on a joué à notre place : ce qu'on avait commencé à préparer est remis en ordre. */
  async renoncer(): Promise<void> {}
  abstract titre(e: E): [string, string];
  abstract ligne(e: E, s: number): Ligne;

  async charger(reduit: boolean, avance: (k: number) => void): Promise<void> {
    const { nom, groupes, gains, pieces } = this.source, bras = PERSOS.flatMap(p => COTES.map(c => `bras${p}${c}`)), bustes = PERSOS.map(p => `buste${p}`), moignons = PERSOS.map(p => `moignon${p}`);
    const part = [0, 0, 0], suivre = (i: number, poids: number) => (k: number): void => { part[i] = k * poids; avance(part[0] + part[1] + part[2]); };
    const [d, autre, mains] = await Promise.all([
      chargerDecor<PlanSalle>('tablee', [...FIXES, ...bustes, ...moignons, ...bras, ...pieces], { reduit, avance: suivre(0, 0.6), gain: g => (bustes.includes(g) || moignons.includes(g) ? 1.7 : bras.includes(g) ? 1.6 : PIECES.includes(g) ? 1.8 : 1.45) }),
      chargerDecor<never>(nom, groupes, { reduit, avance: suivre(1, 0.35), gain: g => gains[g] ?? 1.45 }),
      Mains.charger(),
    ]);
    this.plan = d.plan; this.objets = { ...d.objets, ...Object.fromEntries(groupes.map(g => [g, autre.objets[g]])) }; this.mats = { ...d.mats, ...autre.mats };
    this.scene.background = new THREE.Color(0x010101);
    for (const g of [...FIXES, ...pieces]) this.scene.add(this.objets[g]);
    this.mains = mains; this.modeles = PERSOS.map(p => this.preparer(p));
    this.nous = new Nous(mains, this.regie); this.scene.add(this.nous.corps); this.nous.nues.forEach(({ matieres }, i) => this.eclairerMain(`nous${i}`, matieres));
    this.poserCompteur();
    this.halo = this.creerHalo(0xffd08a, 0.9); this.halo.position.copy(v(...this.plan.lampe));
    await this.monter(autre.plan, suivre(2, 0.05));
    avance(1);
  }

  // ---------- les personnages
  protected override eclairer(vive: number, fond: number): void { super.eclairer(vive, fond); for (const i of this.invites.values()) for (const { m: { uniforms: u } } of i.mats) if (u['peau'] || u['gras']) { u['vive'].value = vive; u['fond'].value = fond; } }
  /** Coupe une fois pour toutes un corps modelé : la tête d'un côté, et des bras on ne garde que la manche. */
  private preparer(p: number): Salle['modeles'][number] {
    const m = this.plan.sieges[p], g = this.objets[`buste${p}`].geometry as THREE.BufferGeometry, { corps, tete } = separer(g, parMatrice(m, 0, 0, 0).y);
    const manches = ([['D', 1], ['G', -1]] as const).map(([c, k]) => this.garderManche(this.objets[`bras${p}${c}`].geometry as THREE.BufferGeometry, squelette(m, p, k)));
    return { buste: copier(g, corps), crane: copier(g, tete), manches, siege: siege(m) };
  }
  private async asseoir({ tenue: p, tete, mains }: Allure): Promise<Invite> {
    const i = new Invite(), m = this.plan.sieges[p], hanche = parMatrice(m, ...HANCHE), modele = this.modeles[p], ajouter = (g: THREE.BufferGeometry, nom: string): THREE.Mesh => { const k = varier(this.mats[nom]); i.mats.push({ m: k, gain: k.uniforms['gain'].value }); return new THREE.Mesh(g, k); };
    i.origine = ORIGINE[p]; i.corps.position.copy(hanche); i.tete.copy(parMatrice(m, ...TETE)).sub(hanche);
    i.axe = parMatrice(m, 1, 0, 0).sub(parMatrice(m, 0, 0, 0)).normalize();
    const buste = ajouter(copier(modele.buste), `buste${p}`), moignon = ajouter(this.objets[`moignon${p}`].geometry, `moignon${p}`); let crane: THREE.Mesh;
    if (tete < PERSOS.length) crane = ajouter(copier(this.modeles[tete].crane, undefined, modele.siege.clone().multiply(this.modeles[tete].siege.clone().invert())), `buste${tete}`);
    else { const c = await Tetes.creer(tete, modele.siege, v(...this.plan.lampe)); i.mats.push({ m: c.material, gain: 1 }); crane = c; }
    for (const o of [buste, crane, moignon]) { o.position.sub(hanche); i.corps.add(o); }
    i.cou.copy(parMatrice(m, ...COU)).sub(hanche); i.avant.copy(parMatrice(m, 0, -1, 0)).sub(parMatrice(m, 0, 0, 0)).normalize(); i.fixer(crane);
    i.moignon = moignon; moignon.visible = false;
    i.hanche.copy(hanche);
    for (const [n, k] of [1, -1].entries()) {
      const q = squelette(m, p, k), dehors = parMatrice(m, 0.75 * k, 0.05, -0.55).sub(parMatrice(m, 0, 0, 0)), { doigte, paume, poser } = this.mains.fabriquer(q, k < 0); q.paume = paume;
      const b = new Membre(q, doigte, 1.12, dehors), nue = poser(b.os, q), [peau] = nue.matieres; peau.uniforms['soin'].value = mains; peau.uniforms['lampe'].value.copy(v(...this.plan.lampe)); i.mats.push({ m: peau, gain: 1 });
      const o = ajouter(copier(modele.manches[n]), `bras${p}${COTES[n]}`);
      attacher(o, b.os, () => [[0, 0, 0, 0], [1, 0, 0, 0]]); for (const x of [o, nue.peau]) { x.position.sub(hanche); i.corps.add(x); } i.bras.push(b); i.manches.push(eclaircir(o, v(...this.plan.lampe), true));
    }
    // les deux moitiés du buste : chaque épaule suit son bras
    const [g, d] = i.bras, [pg, pd] = i.bras.map(b => partsHaut(b.s, 0.078)), milieu = parMatrice(m, 0, 0, 0), cote = parMatrice(m, 1, 0, 0).sub(milieu);
    attacher(buste, [g.haut, g.os[0], d.haut, d.os[0]], x => [[0, 1, 2, 3], x.clone().sub(milieu).dot(cote) > 0 ? [pg(x)[0] + pg(x)[1], 0, 0, 0] : [0, 0, pd(x)[0] + pd(x)[1], 0]]);
    i.tour.add(i.corps); i.tour.visible = false; this.scene.add(i.tour);
    return i;
  }

  private eclairerMain(nom: string, matieres: THREE.ShaderMaterial[]): void { matieres.forEach((m, k) => { m.uniforms['lampe'].value.copy(v(...this.plan.lampe)); this.mats[`${nom}${k}`] = m; }); }
  /** Du bras modelé dans Blender, on ne garde que la manche : la main est une autre forme, dont chaque doigt bouge. */
  private garderManche(g: THREE.BufferGeometry, q: Squelette): THREE.BufferGeometry {
    const pos = g.attributes.position, i = g.index!, axe = q.poignet.clone().sub(q.coude).normalize(), p = new THREE.Vector3(), garde: number[] = [], loin = (k: number): boolean => p.fromBufferAttribute(pos, k).sub(q.poignet).dot(axe) > -0.026;
    for (let k = 0; k < i.count; k += 3) { const t = [i.getX(k), i.getX(k + 1), i.getX(k + 2)]; if (!t.some(loin)) garde.push(...t); }
    return copier(g, garde);
  }

  /** Chacun à sa place, en tournant depuis la nôtre. Le personnage est celui qu'on voit dans la cave. */
  async installer(joueurs: Joueur[], moi: number): Promise<void> {
    const corps = await Promise.all(joueurs.map(async ({ place, allure: a }, s) => {
      if (s === moi) return null;
      const cle = `${place},${a.tete},${a.tenue},${a.mains}`; let i = this.persos.get(cle); if (!i) this.persos.set(cle, i = await this.asseoir(a)); return i;
    }));
    for (const { matieres: [peau] } of this.nous.nues) peau.uniforms['soin'].value = joueurs[moi].allure.mains;
    this.joueurs = joueurs; this.moi = moi; this.n = joueurs.length; this.invites.clear();
    for (const p of this.persos.values()) p.tour.visible = false;
    for (const c of this.cartons.values()) c.removeFromParent();
    this.cartons.clear();
    joueurs.forEach((j, s) => {
      if (s === moi) return;
      const i = corps[s]!;
      i.tour.visible = true; i.tour.rotation.y = -THREE.MathUtils.degToRad(this.angle(s) - i.origine); i.tour.updateMatrixWorld(true);
      i.mort = i.penche = i.choc = i.vire = 0; i.ampleur = 0.22; i.droit = false; i.regarde = null; i.saigne = 0; i.crane.visible = true; i.moignon.visible = false; i.voulue = i.lacetVoulu = i.peur = i.sursaut = 0; i.tressaut.remettre(); i.secoue.remettre(); for (const e of Object.values(i.elans)) e.remettre(); i.mime = null; i.vise = false; for (const b of i.bras) b.ranger(i.repos(b), i.tour.quaternion);
      this.invites.set(s, i); this.vif(s, 1);
      const c = this.carton(j.nom); this.cartons.set(s, c); this.scene.add(c);
      const o = v(...this.pt(s, 0.34 * this.flanc(s), 0.81)), vers = v(0, 0, 0).sub(o).normalize().lerp(this.regie.position.clone().setY(0).sub(o).normalize(), 0.55);
      c.position.copy(o); c.rotation.y = Math.atan2(vers.x, vers.z);
    });
  }
  private vif(s: number, k: number): void { for (const { m, gain } of this.invites.get(s)!.mats) m.uniforms['gain'].value = gain * k; }

  /** Un carton plié, le nom écrit à la main dessus. */
  private carton(nom: string): THREE.Group {
    const t = document.createElement('canvas'), c = t.getContext('2d')!, g = new THREE.Group(); t.width = 384; t.height = 128;
    c.fillStyle = '#a2906a'; c.fillRect(0, 0, 384, 128);
    for (let i = 0; i < 160; i++) { c.fillStyle = `rgba(${Math.random() < 0.15 ? '70,8,4' : '50,34,14'},${Math.random() * 0.10})`; c.beginPath(); c.arc(Math.random() * 384, Math.random() * 128, 2 + Math.random() * 26, 0, 7); c.fill(); }
    c.fillStyle = '#17100a'; c.textAlign = 'center'; c.textBaseline = 'middle';
    let h = 74; do c.font = `${h}px "Special Elite", monospace`; while (c.measureText(nom).width > 350 && (h -= 4) > 26);
    c.translate(192, 70); c.rotate(-0.02); c.fillText(nom, 0, 0, 356);
    const m = new THREE.CanvasTexture(t); m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 4;
    const face = new THREE.MeshBasicMaterial({ map: m }), dos = new THREE.MeshBasicMaterial({ color: 0x2a2213, side: THREE.DoubleSide }), l = 0.23, k = 0.077;
    this.papier.push(face);
    const a = new THREE.Mesh(new THREE.PlaneGeometry(l, k), face), b = new THREE.Mesh(new THREE.PlaneGeometry(l, k), dos), pente = 0.42;
    a.position.set(0, k / 2 * Math.cos(pente), k / 2 * Math.sin(pente)); a.rotation.x = -pente; b.position.set(0, k / 2 * Math.cos(pente), -k / 2 * Math.sin(pente)); b.rotation.x = pente;
    g.add(a, b, this.creerOmbre(l * 1.15, 0.09));
    return g;
  }

  // ---------- se repérer autour de la table
  angle(s: number): number { return s === this.moi ? 180 : ANGLES[this.n][(s - this.moi + this.n) % this.n - 1]; }
  /** Un point devant un siège : `cote` vers sa droite, `r` depuis le milieu de la table, `z` au-dessus. */
  pt(s: number, cote: number, r: number, z = 0): P3 {
    const a = THREE.MathUtils.degToRad(this.angle(s)), x = Math.sin(a), y = Math.cos(a);
    return [x * r - y * cote, y * r + x * cote, z];
  }
  /** Le côté dégagé devant un siège, là où ses bras ne cachent rien. */
  flanc(s: number): number { return this.angle(s) > 0 ? -1 : 1; }
  /** Tourne un objet posé vers son propriétaire. */
  face(s: number): number { return -THREE.MathUtils.degToRad(this.angle(s) - 180); }
  tete(s: number): THREE.Vector3 { const i = this.invites.get(s); return i ? i.corps.localToWorld(i.tete.clone()) : this.regie.position.clone(); }
  get vivantsAilleurs(): number[] { return [...this.invites.keys()]; }
  nom(s: number): string { return s === this.moi ? 'Toi' : this.joueurs[s].nom; }
  /** « Tu tires. » ou « Vico tire. » */
  phrase(s: number, toi: string, autre: string): string { return s === this.moi ? toi : `${this.joueurs[s].nom} ${autre}`; }
  zone(s: number): { centre: P3; taille: P3 } { return { centre: this.pt(s, 0, 1.18, 0.30), taille: [0.44, 0.30, 0.66] }; }
  dire(t: string, duree?: number): void { this.ui.dire(t, duree); }
  attendre(k: number): Promise<void> { return this.regie.attendre(k); }

  /** Se pencher au-dessus de la table pour voir ce que les autres ont devant eux, puis se rasseoir. */
  async sePencher(oui: boolean): Promise<void> {
    const [p, c] = oui ? [[0, -0.66, 0.80], [0, 0.26, 0]] as [P3, P3] : this.plan.vues.jeu;
    await this.regie.aller({ par: [p], vers: [c], duree: 0.7, marche: false }, 60);
  }

  // ---------- leurs gestes
  /** Une main au-dessus d'un point, paume vers la table. */
  private dessus(i: Invite, b: Membre, p: THREE.Vector3, plie = 0.35): Prise {
    const e = b.s.epaule.clone().applyAxisAngle(HAUT, i.tour.rotation.y), f = p.clone().sub(e).setY(0).normalize(); f.y = -0.12;
    return { p: p.clone(), q: b.orienter(f, new THREE.Vector3(0, -1, 0)), plie };
  }
  private proche(i: Invite, p: THREE.Vector3): Membre { const e = (b: Membre): number => b.s.paume.clone().applyAxisAngle(HAUT, i.tour.rotation.y).distanceTo(p); return e(i.bras[0]) < e(i.bras[1]) ? i.bras[0] : i.bras[1]; }
  /** Une main se tend vers un point, l'autre reste sur la table. */
  tendre(s: number, p: P3 | null, duree = 0.4): void {
    const i = this.invites.get(s);
    if (!i || i.mort) return;
    const but = p && v(...p), b = but && this.proche(i, but);
    for (const x of i.bras) if (x !== b && x.occupee) x.vers(null, 0.45);
    if (but && b) { const prise = this.dessus(i, b, but); b.vers(() => prise, duree, 0.06); }
  }
  /** Il prend une pièce : elle reste dans sa main jusqu'à ce qu'on la lâche. */
  protected async saisir(s: number, m: Morceau, duree = 0.42): Promise<Membre | null> {
    const i = this.invites.get(s);
    if (!i || i.mort) return null;
    const p = m.o.position.clone().add(new THREE.Vector3(0, 0.045, 0)), b = this.proche(i, p), e = b.s.epaule.clone().applyAxisAngle(HAUT, i.tour.rotation.y).setY(0), loin = e.distanceTo(p.clone().setY(0)) > 0.90;
    // trop loin pour lui : la main s'ouvre, et la chose glisse jusqu'à elle
    if (loin) p.copy(v(...this.pt(s, 0, 0.60, 0.05)));
    const prise = this.dessus(i, b, p); b.vers(() => prise, duree, 0.06); await Promise.all([this.attendre(duree + 0.05), loin ? this.voler(m, p.clone().setY(0.01), duree, 0) : null]);
    this.suivre(m, b.ici); return b;
  }
  protected async mener(s: number, b: Membre, p: P3, duree = 0.5): Promise<void> { const i = this.invites.get(s)!, prise = this.dessus(i, b, v(...p)); b.vers(() => prise, duree, 0.04); await this.attendre(duree); }
  /** Deux mains qui suivent ce qu'elles portent : la gauche soutient, la droite tient la poignée. */
  tenir(s: number, prises: [(b: Membre) => Prise, (b: Membre) => Prise], duree = 0.42): void {
    const i = this.invites.get(s);
    if (i && !i.mort) i.bras.forEach((b, k) => { b.vers(() => prises[k](b), duree + 0.05 * k, 0.05); });
  }
  /** Ce point est-il à portée de main de `s` ? */
  protected atteint(s: number, p: P3): boolean { const [x, y] = this.pt(s, 0, 1.24); return Math.hypot(p[0] - x, p[1] - y) < 0.98; }
  tourner(s: number, ampleur = 0.22, droit = false): void { const i = this.invites.get(s); if (i) { i.ampleur = ampleur; i.droit = droit; } }
  lacherPrise(s: number): void { const i = this.invites.get(s); if (i) { i.ampleur = 0.22; i.droit = false; for (const b of i.bras) if (b.occupee) b.vers(null, 0.45, 0.04); } }
  regarder(s: number, vers: THREE.Vector3 | null): void { const i = this.invites.get(s); if (i) i.regarde = vers; }
  /** Quelqu'un est dans la ligne de mire, ou plus personne. */
  mettreEnJoue(s: number | null): void { for (const [x, i] of this.invites) i.vise = x === s; }
  /** Un coup de feu : tout le monde sursaute, sauf celui qui a tiré. */
  sursauter(sauf: number | null): void { for (const [x, i] of this.invites) if (x !== sauf && !i.mort) i.sursaut = 1; }
  /** Tout le monde se tourne vers quelqu'un, ou vers le milieu. */
  attention(s: number | null): void { for (const [x, i] of this.invites) i.regarde = s === null || x === s ? null : this.tete(s).clone(); }

  /** Il prend un coup : du sang, et le corps part en arrière. */
  secouer(s: number, sang = 22): void {
    const i = this.invites.get(s); if (!i) return;
    const o = this.tete(s); i.choc = 1;
    for (let k = 0; k < sang; k++) this.particule(o, new THREE.Vector3((Math.random() - 0.5) * 1.6, Math.random() * 1.4, (Math.random() - 0.3) * 1.4), true);
  }
  /** Sa tête éclate. Il ne reste que le cou, qui saigne encore un peu. */
  decapiter(s: number, bruyant = true): void {
    const i = this.invites.get(s); if (!i || !i.crane.visible) return;
    const o = this.tete(s); i.crane.visible = false; i.moignon.visible = true;
    if (!bruyant) return;
    i.saigne = 5; i.choc = 1; this.regie.trembler(0.02);
    for (let k = 0; k < 70; k++) this.particule(o.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.16, (Math.random() - 0.5) * 0.22, (Math.random() - 0.5) * 0.16)), new THREE.Vector3((Math.random() - 0.5) * 2.6, Math.random() * 2.4 - 0.2, (Math.random() - 0.5) * 2.6), true);
  }
  /** Éliminé : la lumière tombe, quelque chose passe, et quand elle revient il n'a plus de tête. Puis il s'affaisse. */
  async affaisser(s: number, duree = 1.1): Promise<void> {
    const i = this.invites.get(s); if (!i || i.mort) return;
    this.lacherPrise(s); i.regarde = null;
    if (!duree) this.decapiter(s, false);
    else if (i.crane.visible) {
      const { malaise } = this.regie; this.regie.malaise = 1; son.gresiller();
      for (const f of [0.3, 0.8, 0.05]) { this.courant.value = f; await this.attendre(0.09); }
      this.courant.value = 0; await this.attendre(0.75); this.decapiter(s); await this.attendre(0.12);
      for (const f of [0.7, 0.1, 1]) { this.courant.value = f; await this.attendre(0.06); }
      await this.attendre(0.7); this.regie.malaise = malaise;
    }
    if (duree) await this.regie.animer(duree, k => { i.mort = Math.max(0.001, k * k * (3 - 2 * k)); this.vif(s, 1 - 0.55 * k); }); else this.vif(s, 0.45);
    i.mort = 1; const c = this.cartons.get(s); if (c) { son.poser(); c.rotation.z = 0; c.rotateX(-1.25); c.position.y = 0.012; }
  }
  /** Il est parti : la chaise reste vide. */
  async partir(s: number): Promise<void> {
    const i = this.invites.get(s); if (!i || !i.tour.visible) return;
    son.gresiller(); this.courant.value = 0; await this.attendre(0.35); i.tour.visible = false; const c = this.cartons.get(s); if (c) c.visible = false;
    for (const f of [0.5, 0.1, 1]) { this.courant.value = f; await this.attendre(0.07); }
  }
  /** L'objet a servi : celui qui le tient le range. */
  protected ranger(m: Morceau, s: number): Promise<void> { return this.mettreDeCote(m, s === this.moi ? v(0.20, -1.45, 0.12) : v(...this.pt(s, 0.12, 1.02, 0.06))); }

  // ---------- ce qu'on se dit sans parler
  /** Un geste d'humeur. La main ne quitte jamais ce qu'elle est en train de faire. */
  async gesticuler(s: number, g: Geste, sur?: number): Promise<void> {
    const i = this.invites.get(s), moi = s === this.moi; if (!moi && (!i || i.mort || !i.tour.visible)) return;
    if (g === 'rire') son.ricaner(this.cotePan(s), 0.86 + 0.14 * (s % 3));
    if (g === 'oui' || g === 'non' || g === 'rire') { if (i) i.mime = { g, t: 0 }; else this.regie.hocher(g); return; }
    const a = this.acteur(s), v0 = a.visage(), avant = v0.avant.clone().setY(0).normalize(), droite = v0.droite.clone().setY(0).normalize();
    if (g === 'doigt') {
      if (sur === undefined) return;
      const vise = sur === this.moi ? this.regie.position.clone() : this.tete(sur), vers = vise.clone().sub(v0.cou).normalize(), b = a.bras.find(x => !x.occupee && (vers.dot(droite) >= 0) === (a.repos(x).sub(v0.cou).dot(droite) >= 0)) ?? a.bras.find(x => !x.occupee);
      if (i) i.regarde = vise;
      if (b) {
        const cote = a.repos(b).sub(v0.cou).dot(droite) >= 0 ? 1 : -1, d = [...POINTER], but = (): Prise => {
          const v_ = a.visage(), e = moi ? v_.oeil.clone().addScaledVector(v_.haut, -0.17).addScaledVector(v_.droite, 0.05 * cote).addScaledVector(v_.avant, 0.12) : v_.cou.clone().addScaledVector(HAUT, -0.17).addScaledVector(droite, 0.24 * cote), f = vise.clone().sub(e).normalize();
          return { p: e.addScaledVector(f, moi ? 0.40 : 0.50 + 0.018 * Math.sin(this.temps.value * 21)), q: b.orienter(f, HAUT.clone().multiplyScalar(-1).addScaledVector(droite, -0.35 * cote)), plie: 0.6, d };
        };
        b.vers(but, 0.30, 0.10); await this.attendre(1.55); if (b.suit(but)) b.vers(null, 0.5, 0.03);
      } else await this.attendre(1.2);
      if (i && i.regarde === vise) i.regarde = null;
      return;
    }
    // le poing : il monte, il tombe, et tout ce qui est sur la table saute
    const b = a.bras.find(x => !x.occupee && a.repos(x).sub(v0.cou).dot(droite) >= 0) ?? a.bras.find(x => !x.occupee);
    let haut = 0; const sol = b && a.repos(b).setY(0).addScaledVector(avant, moi ? 0.86 : 0.10).addScaledVector(droite, moi ? 0.10 : 0), d = courber(1.05);
    if (b && sol) {
      const q = b.orienter(avant.clone().setY(-0.10), new THREE.Vector3(0, -1, 0)), but = (): Prise => ({ p: sol.clone().addScaledVector(HAUT, 0.055 + (moi ? 0.27 : 0.33) * haut), q, plie: 1, d });
      haut = 1; b.vers(but, 0.26, 0.05); await this.attendre(0.30);
      await this.regie.animer(0.10, k => { haut = 1 - k * k; }); this.cogner(s); await this.regie.animer(0.13, k => { haut = 0.10 * Math.sin(Math.PI * k); });
      await this.attendre(0.45); if (b.suit(but)) b.vers(null, 0.45, 0.03);
    } else this.cogner(s);
  }
  private cogner(s: number): void { son.poing(this.cotePan(s)); this.regie.trembler(s === this.moi ? 0.014 : 0.009); for (const [x, i] of this.invites) if (x !== s && !i.mort) i.sursaut = Math.max(i.sursaut, 0.45); }
  /** De quel côté on l'entend, de -1 à 1. */
  cotePan(s: number): number { return s === this.moi ? 0 : Math.sin(THREE.MathUtils.degToRad(this.angle(s))) * 0.8; }

  /** Ce qu'un mort laisse passer dans la lampe : 1, rien. */
  private readonly hantise = { value: 1 };
  private hante = 0;
  async vacillerLampe(): Promise<void> {
    const n = ++this.hante; son.gresiller();
    for (const [f, d] of [[0.45, 0.07], [0.9, 0.05], [0.12, 0.10], [0.6, 0.06], [0.04, 0.42], [0.5, 0.05], [0.15, 0.08], [0.85, 0.06], [1, 0]]) { if (n !== this.hante) return; this.hantise.value = f; await this.attendre(d); }
  }
  /** De loin en loin, quelqu'un est assis sur une chaise vide, ou debout entre deux joueurs. La lampe baisse, puis il n'est plus là. */
  private ombre: Ombre | null = null;
  private avantOmbre = 80 + Math.random() * 90;
  async apparaitre(): Promise<void> {
    const vides = ORIGINE.filter(a => !ANGLES[this.n]?.includes(a)), libres = vides.length ? vides : [-28, 28], a = THREE.MathUtils.degToRad(libres[Math.floor(Math.random() * libres.length)]), r = vides.length ? 1.08 : 1.42;
    const n = ++this.hante, tenir = async (f: number, d: number): Promise<boolean> => { if (n !== this.hante) return false; this.hantise.value = f; await this.attendre(d); return n === this.hante; }, o = this.ombre ??= new Ombre(this.scene);
    if (await tenir(0.6, 0.07) && await tenir(0.03, 0.12)) {
      o.montrer(v(Math.sin(a) * r, Math.cos(a) * r, 0).setY(this.tete([...this.invites.keys()][0]).y + (vides.length ? 0.10 : 0.16)), this.regie.position);
      if (await tenir(0.42, 0.5) && await tenir(0.36, 0.06) && await tenir(0.46, 0.75)) await tenir(0.02, 0.14);
    }
    o.cacher(); if (n === this.hante) this.hantise.value = 1;
  }
  /** Quelqu'un souffle dans une nuque. */
  async souffler(s: number, demande: boolean): Promise<void> {
    if (s !== this.moi) { const i = this.invites.get(s); if (demande && i) { son.souffler(this.cotePan(s), 0.35); await this.attendre(0.5); i.sursaut = 1; i.lacetVoulu = 0; i.mime = { g: 'non', t: 0 }; } return; }
    const { malaise } = this.regie; this.regie.malaise = 1; son.souffler(Math.random() < 0.5 ? -0.95 : 0.95, 1); await this.attendre(0.9); this.regie.trembler(0.007); await this.attendre(1.4); this.regie.malaise = malaise;
  }

  // ---------- à chaque image
  animer(t: number, dt: number): void {
    this.temps.value = t; this.eclat = Math.max(0, this.eclat - dt * 7);
    const l = this.courant.value * this.hantise.value * vaciller(t, this.graine, 2.8), feu = this.eclat ** 2;
    this.eclairer(l + feu * 5, 1 + feu * 3); this.halo.material.opacity = 0.65 * Math.max(0, l);
    for (const m of this.papier) m.color.setRGB(0.05 + 0.30 * l, 0.05 + 0.28 * l, 0.045 + 0.22 * l);
    this.animerPieces(dt); this.vivre(t, dt, l);
    if (this.invites.size && (this.avantOmbre -= dt) < 0) { this.avantOmbre = 110 + Math.random() * 140; if (reglages.sursauts) void this.apparaitre(); }
    const q = new THREE.Quaternion(), a = new THREE.Vector3(), b = new THREE.Vector3();
    const la = derriere(this.regie);
    for (const [s, i] of this.invites) {
      const but = la ?? i.regarde;
      const tour = i.tour.quaternion, tressaut = i.tressaut.suivre(i.sursaut, dt, 42), secoue = i.secoue.suivre(i.choc * Math.cos(6 * (1 - i.choc)), dt, 38); let besoin = 0;
      for (const b_ of i.bras) {
        b_.avancer(dt, { p: i.repos(b_).addScaledVector(HAUT, 0.05 * tressaut), q: tour, plie: 0, d: fremir(b_.doigte.repos, t, s * 0.37 + (b_ === i.bras[0] ? 0 : 0.5), i.mort ? 0 : THREE.MathUtils.smoothstep(Math.sin(t * 0.23 + s * 2.1 + (b_ === i.bras[0] ? 0 : 3)), 0.86, 0.94), Math.max(i.peur, i.sursaut) * (1 - i.mort)) });
        a.copy(b_.poignetDe(b_.ici)).sub(b.copy(b_.s.epaule).applyQuaternion(tour)); besoin = Math.max(besoin, Math.min(0.52, (a.length() - b_.portee) / 0.55));
      }
      i.penche = i.elans.penche.suivre(i.droit ? 0 : Math.max(0, besoin), dt, 14); i.choc *= Math.exp(-dt * 3.4); i.sursaut *= Math.exp(-dt * 4.5); i.peur += ((i.vise && !i.mort ? 1 : 0) - i.peur) * (1 - Math.exp(-dt * 5));
      const vire = but ? THREE.MathUtils.clamp(this.ecart(s, but) * (i.ampleur > 0.3 ? 0.8 : 0.45), -i.ampleur, i.ampleur) : 0; i.vire = i.elans.vire.suivre(vire * (1 - i.mort), dt, 7);
      // les yeux suivent plus loin que les épaules ; sans rien à regarder, la tête dérive un peu
      const large = la ? 0.42 : i.ampleur > 0.3 ? 0.15 : 0.32;
      i.lacetVoulu = i.mort ? 0 : but ? THREE.MathUtils.clamp(this.ecart(s, but) - i.vire, -large, large) : 0.16 * Math.sin(t * 0.37 + s * 2.4) * Math.sin(t * 0.13 + s);
      if (i.saigne > 0) {                                    // par à-coups, de moins en moins fort
        i.saigne -= dt; const bat = Math.max(0, Math.sin(t * 8.5)) * i.saigne / 5;
        if (Math.random() < bat * dt * 70) this.particule(i.corps.localToWorld(i.tete.clone().add(b.set(0, -0.15, 0))), new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.5 + 1.5 * bat, (Math.random() - 0.5) * 0.4), true);
      }
      const souffle = (0.008 * Math.sin(t * 1.25 + s * 2) - i.rire * (0.045 + 0.022 * Math.sin(t * 27))) * (1 - i.mort);
      // penché en avant pour atteindre, rejeté en arrière par un choc, affaissé quand c'est fini
      i.corps.quaternion.setFromAxisAngle(i.axe, this.sens(i) * (i.penche + souffle - 0.12 * i.peur - 0.10 * tressaut - 0.30 * secoue + 0.42 * i.mort));
      i.corps.quaternion.premultiply(q.setFromAxisAngle(HAUT, i.vire)); i.corps.quaternion.multiply(q.setFromAxisAngle(b.copy(i.axe).cross(HAUT), 0.16 * i.mort));
      i.tournerTete(dt); i.corps.updateWorldMatrix(true, false);
      // du monde vers le repère du corps, où les bras ont été modelés
      i.corps.getWorldQuaternion(q).invert();
      i.bras.forEach((x, k) => { i.manches[k].value = THREE.MathUtils.smoothstep(x.ici.p.y - x.s.paume.y, 0.03, 0.16); });
      for (const x of i.bras) x.plier({ p: i.corps.worldToLocal(a.copy(x.ici.p)).add(i.hanche).clone(), q: q.clone().multiply(x.ici.q), plie: x.ici.plie, d: x.ici.d });
    }
    this.nous.animer(dt); this.porterPieces();
  }
  /** Sens de rotation qui penche vers la table. */
  private sens(i: Invite): number { return new THREE.Vector3(0, 1, 0).applyAxisAngle(i.axe, 0.1).dot(new THREE.Vector3(-i.corps.position.x, 0, -i.corps.position.z)) > 0 ? 1 : -1; }
  private ecart(s: number, p: THREE.Vector3): number {
    const [x, y] = this.pt(s, 0, 1.25), a = Math.atan2(-x, y), b = Math.atan2(p.x - x, p.z + y);        // vers le milieu, puis vers le point
    return Math.atan2(Math.sin(b - a), Math.cos(b - a));
  }
  protected abstract vivre(t: number, dt: number, l: number): void;
}
