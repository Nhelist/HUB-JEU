// La salle à plusieurs : la table ronde, les personnages assis en face, leurs bras, leurs noms. Aucune règle ici.
import * as THREE from 'three';
import { chargerDecor, parMatrice, v, vaciller, type P3 } from '../cuisson';
import type { Interface } from '../interface';
import { HAUT, type Morceau, type PlanTable } from '../etabli';
import { Gestes, type Acteur, type Visage } from '../gestes';
import { Mains } from '../mains';
import { Nous } from '../nous';
import type { Regie } from '../regie';
import { eclaircir, attacher, Membre, partsHaut, type Prise, type Squelette } from '../membres';
import { fremir } from '../doigte';
import { son } from '../son';

export interface PlanSalle extends PlanTable {
  rayon: number; sieges: number[][][]; coude: P3; gamelle: [number, number]; puits: number; treuil: P3; ardoise: number[][]; sonnette: [number, number];
  vues: Record<'jeu' | 'assis' | 'table' | 'fond', [P3, P3]>;
}
export interface Joueur { place: number; nom: string }
/** Une ligne du petit écran. */
export interface Ligne { reste?: number; max?: number; valeur?: string; note?: string; mort: boolean }

const PERSOS = [0, 1, 2], COTES = ['D', 'G'] as const;
/** Au-dessus de cette hauteur (repère de la chaise), un morceau appartient à la tête. */
const EPAULES = 1.12;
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
  /** À quel point sa manche a quitté la table. */
  readonly manches: { value: number }[] = [];
  voulue = 0; bascule = 0; lacet = 0; lacetVoulu = 0;
  repos(b: Membre): THREE.Vector3 { return b.s.paume.clone().applyQuaternion(this.tour.quaternion); }
  renverser(k: number): void { this.voulue = k; }
  /** La tête est détachée du buste : on la tourne autour du cou. */
  fixer(crane: THREE.Mesh): void { this.crane = crane; this.pose.copy(crane.position).sub(this.cou); }
  tournerTete(dt: number): void {
    const s = 1 - Math.exp(-dt * 6), q = new THREE.Quaternion(); this.bascule += (this.voulue - this.bascule) * s; this.lacet += (this.lacetVoulu - this.lacet) * s * 0.6;
    this.crane.quaternion.setFromAxisAngle(HAUT, this.lacet).multiply(q.setFromAxisAngle(this.avant.clone().cross(HAUT).normalize(), 0.34 * this.bascule));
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
  private readonly persos: Invite[] = [];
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
    this.mains = mains; for (const p of PERSOS) this.persos.push(this.asseoir(p));
    this.nous = new Nous(mains, this.regie); this.scene.add(this.nous.corps); this.nous.nues.forEach(({ matieres }, i) => this.eclairerMain(`nous${i}`, matieres));
    this.poserCompteur();
    this.halo = this.creerHalo(0xffd08a, 0.9); this.halo.position.copy(v(...this.plan.lampe));
    await this.monter(autre.plan, suivre(2, 0.05));
    avance(1);
  }

  // ---------- les personnages
  private asseoir(p: number): Invite {
    const i = new Invite(), m = this.plan.sieges[p], hanche = parMatrice(m, ...HANCHE);
    i.corps.position.copy(hanche); i.tete.copy(parMatrice(m, ...TETE)).sub(hanche);
    i.axe = parMatrice(m, 1, 0, 0).sub(parMatrice(m, 0, 0, 0)).normalize();
    const buste = this.objets[`buste${p}`], moignon = this.objets[`moignon${p}`], crane = this.separer(buste, m);
    for (const o of [buste, crane, moignon]) { o.position.sub(hanche); i.corps.add(o); }
    i.cou.copy(parMatrice(m, ...COU)).sub(hanche); i.avant.copy(parMatrice(m, 0, -1, 0)).sub(parMatrice(m, 0, 0, 0)).normalize(); i.fixer(crane);
    i.moignon = moignon; moignon.visible = false;
    i.hanche.copy(hanche);
    for (const [c, k] of [['D', 1], ['G', -1]] as const) {
      const o = this.objets[`bras${p}${c}`], q = squelette(m, p, k), dehors = parMatrice(m, 0.75 * k, 0.05, -0.55).sub(parMatrice(m, 0, 0, 0)), { doigte, paume, poser } = this.mains.fabriquer(q, k < 0); q.paume = paume;
      const b = new Membre(q, doigte, 1.12, dehors), nue = poser(b.os, q); this.eclairerMain(`main${p}${c}`, nue.matieres.slice(0, 1));
      this.garderManche(o, q); attacher(o, b.os, () => [[0, 0, 0, 0], [1, 0, 0, 0]]); for (const x of [o, nue.peau]) { x.position.sub(hanche); i.corps.add(x); } i.bras.push(b); i.manches.push(eclaircir(o, v(...this.plan.lampe), true));
    }
    // les deux moitiés du buste : chaque épaule suit son bras
    const [g, d] = i.bras, [pg, pd] = i.bras.map(b => partsHaut(b.s, 0.078)), milieu = parMatrice(m, 0, 0, 0), cote = parMatrice(m, 1, 0, 0).sub(milieu);
    attacher(buste, [g.haut, g.os[0], d.haut, d.os[0]], x => [[0, 1, 2, 3], x.clone().sub(milieu).dot(cote) > 0 ? [pg(x)[0] + pg(x)[1], 0, 0, 0] : [0, 0, pd(x)[0] + pd(x)[1], 0]]);
    i.crane.geometry.setAttribute('parts', new THREE.BufferAttribute(new Float32Array(i.crane.geometry.attributes.position.count * 4), 4));   // la tête ne suit aucun bras
    i.tour.add(i.corps); i.tour.visible = false; this.scene.add(i.tour);
    return i;
  }

  private eclairerMain(nom: string, matieres: THREE.ShaderMaterial[]): void { matieres.forEach((m, k) => { m.uniforms['lampe'].value.copy(v(...this.plan.lampe)); this.mats[`${nom}${k}`] = m; }); }
  /** Du bras modelé dans Blender, on ne garde que la manche : la main est une autre forme, dont chaque doigt bouge. */
  private garderManche(o: THREE.Mesh, q: Squelette): void {
    const g = o.geometry as THREE.BufferGeometry, pos = g.attributes.position, i = g.index!, axe = q.poignet.clone().sub(q.coude).normalize(), p = new THREE.Vector3(), garde: number[] = [], loin = (k: number): boolean => p.fromBufferAttribute(pos, k).sub(q.poignet).dot(axe) > -0.026;
    for (let k = 0; k < i.count; k += 3) { const t = [i.getX(k), i.getX(k + 1), i.getX(k + 2)]; if (!t.some(loin)) garde.push(...t); }
    g.setIndex(garde);
  }

  /** Détache la tête du buste : tous les morceaux d'un seul tenant qui se trouvent au-dessus des épaules. */
  private separer(buste: THREE.Mesh, siege: number[][]): THREE.Mesh {
    const g = buste.geometry as THREE.BufferGeometry, pos = g.attributes.position, index = g.index!, parent = new Uint32Array(pos.count).map((_, i) => i), vus = new Map<string, number>();
    const racine = (i: number): number => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
    for (let i = 0; i < pos.count; i++) { const cle = `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`, j = vus.get(cle); if (j === undefined) vus.set(cle, i); else parent[racine(i)] = racine(j); }
    for (let i = 0; i < index.count; i += 3) { const a = racine(index.getX(i)); parent[racine(index.getX(i + 1))] = a; parent[racine(index.getX(i + 2))] = a; }
    const somme = new Map<number, [number, number]>(), sol = parMatrice(siege, 0, 0, 0).y - buste.position.y;
    for (let i = 0; i < pos.count; i++) { const r = racine(i), s = somme.get(r) ?? [0, 0]; s[0] += pos.getY(i) - sol; s[1]++; somme.set(r, s); }
    const haut = (i: number): boolean => { const [h, n] = somme.get(racine(i))!; return h / n > EPAULES; }, corps: number[] = [], tete: number[] = [];
    for (let i = 0; i < index.count; i += 3) (haut(index.getX(i)) ? tete : corps).push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
    const crane = new THREE.Mesh(g.clone().setIndex(tete), buste.material); crane.position.copy(buste.position); g.setIndex(corps);
    return crane;
  }

  /** Chacun à sa place, en tournant depuis la nôtre. Le personnage est celui qu'on voit dans la cave. */
  installer(joueurs: Joueur[], moi: number): void {
    this.joueurs = joueurs; this.moi = moi; this.n = joueurs.length; this.invites.clear();
    for (const p of this.persos) p.tour.visible = false;
    for (const c of this.cartons.values()) c.removeFromParent();
    this.cartons.clear();
    joueurs.forEach((j, s) => {
      if (s === moi) return;
      const p = (j.place - joueurs[moi].place + 4) % 4 - 1, i = this.persos[p];
      i.tour.visible = true; i.tour.rotation.y = -THREE.MathUtils.degToRad(this.angle(s) - ORIGINE[p]); i.tour.updateMatrixWorld(true);
      i.mort = i.penche = i.choc = i.vire = 0; i.ampleur = 0.22; i.droit = false; i.regarde = null; i.saigne = 0; i.crane.visible = true; i.moignon.visible = false; i.voulue = i.lacetVoulu = i.peur = i.sursaut = 0; i.vise = false; for (const b of i.bras) b.ranger(i.repos(b), i.tour.quaternion);
      this.invites.set(s, i); this.vif(s, 1);
      const c = this.carton(j.nom); this.cartons.set(s, c); this.scene.add(c);
      const o = v(...this.pt(s, 0.34 * this.flanc(s), 0.81)), vers = v(0, 0, 0).sub(o).normalize().lerp(this.regie.position.clone().setY(0).sub(o).normalize(), 0.55);
      c.position.copy(o); c.rotation.y = Math.atan2(vers.x, vers.z);
    });
  }
  private vif(s: number, k: number): void { const p = this.persos.indexOf(this.invites.get(s)!); for (const g of [`buste${p}`, `moignon${p}`, `bras${p}D`, `bras${p}G`]) this.mats[g].uniforms['gain'].value = 1.7 * k; for (const c of COTES) this.mats[`main${p}${c}0`].uniforms['gain'].value = k; }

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

  // ---------- à chaque image
  animer(t: number, dt: number): void {
    this.temps.value = t; this.eclat = Math.max(0, this.eclat - dt * 7);
    const l = this.courant.value * vaciller(t, this.graine, 2.8), feu = this.eclat ** 2;
    this.eclairer(l + feu * 5, 1 + feu * 3); this.halo.material.opacity = 0.65 * Math.max(0, l);
    for (const m of this.papier) m.color.setRGB(0.05 + 0.30 * l, 0.05 + 0.28 * l, 0.045 + 0.22 * l);
    this.animerPieces(dt); this.vivre(t, dt, l);
    const q = new THREE.Quaternion(), a = new THREE.Vector3(), b = new THREE.Vector3();
    for (const [s, i] of this.invites) {
      const lent = 1 - Math.exp(-dt * 4), tour = i.tour.quaternion; let besoin = 0;
      for (const b_ of i.bras) {
        b_.avancer(dt, { p: i.repos(b_).addScaledVector(HAUT, 0.05 * i.sursaut), q: tour, plie: 0, d: fremir(b_.doigte.repos, t, s * 0.37 + (b_ === i.bras[0] ? 0 : 0.5), i.mort ? 0 : THREE.MathUtils.smoothstep(Math.sin(t * 0.23 + s * 2.1 + (b_ === i.bras[0] ? 0 : 3)), 0.86, 0.94), Math.max(i.peur, i.sursaut) * (1 - i.mort)) });
        a.copy(b_.poignetDe(b_.ici)).sub(b.copy(b_.s.epaule).applyQuaternion(tour)); besoin = Math.max(besoin, Math.min(0.52, (a.length() - b_.portee) / 0.55));
      }
      i.penche += ((i.droit ? 0 : Math.max(0, besoin)) - i.penche) * (1 - Math.exp(-dt * 9)); i.choc *= Math.exp(-dt * 3.4); i.sursaut *= Math.exp(-dt * 4.5); i.peur += ((i.vise && !i.mort ? 1 : 0) - i.peur) * (1 - Math.exp(-dt * 5));
      const vire = i.regarde ? THREE.MathUtils.clamp(this.ecart(s, i.regarde) * (i.ampleur > 0.3 ? 0.8 : 0.45), -i.ampleur, i.ampleur) : 0; i.vire += (vire * (1 - i.mort) - i.vire) * lent;
      // les yeux suivent plus loin que les épaules ; sans rien à regarder, la tête dérive un peu
      i.lacetVoulu = i.mort ? 0 : i.regarde ? THREE.MathUtils.clamp(this.ecart(s, i.regarde) - i.vire, i.ampleur > 0.3 ? -0.15 : -0.32, i.ampleur > 0.3 ? 0.15 : 0.32) : 0.16 * Math.sin(t * 0.37 + s * 2.4) * Math.sin(t * 0.13 + s);
      if (i.saigne > 0) {                                    // par à-coups, de moins en moins fort
        i.saigne -= dt; const bat = Math.max(0, Math.sin(t * 8.5)) * i.saigne / 5;
        if (Math.random() < bat * dt * 70) this.particule(i.corps.localToWorld(i.tete.clone().add(b.set(0, -0.15, 0))), new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.5 + 1.5 * bat, (Math.random() - 0.5) * 0.4), true);
      }
      const souffle = 0.008 * Math.sin(t * 1.25 + s * 2) * (1 - i.mort);
      // penché en avant pour atteindre, rejeté en arrière par un choc, affaissé quand c'est fini
      i.corps.quaternion.setFromAxisAngle(i.axe, this.sens(i) * (i.penche + souffle - 0.12 * i.peur - 0.10 * i.sursaut - 0.30 * i.choc * Math.cos(6 * (1 - i.choc)) + 0.42 * i.mort));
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
