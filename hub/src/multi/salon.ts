// Une room : qui est là, le chat, et la partie en cours. Le même fichier tourne sur le serveur en ligne
// et, pour l'aperçu sans serveur, directement dans le navigateur avec des joueurs d'exemple.
import { JEUX, Refus, sieges, type Hasard, type NomJeu } from './jeu.ts';
import { REGLES } from './tous.ts';

export const PLACES = 4;
/** Les quatre jeux de la soirée, dans l'ordre : on finit par le fusil. */
export const SOIREE: readonly NomJeu[] = ['cafards', 'doigts', 'menteur', 'chevrotine'];
/** À quoi ressemble un joueur : ce qu'il a sur la tête, son manteau, ses mains. */
export interface Allure { tete: number; tenue: number; mains: number }
export const CHOIX: Allure = { tete: 6, tenue: 3, mains: 4 };
/** Ce qu'on peut faire à table sans que ce soit un coup. */
export const GESTES = ['poing', 'doigt', 'rire', 'oui', 'non'] as const;
export type Geste = typeof GESTES[number];
/** Ce que la cave garde de la soirée : combien de têtes sont tombées, et combien de parties de chaque jeu. */
export interface Souvenirs { morts: number; parties: Partial<Record<NomJeu, number>> }
export interface Assis { place: number; nom: string; present: boolean; exemple: boolean; libre: boolean; victoires: number; allure: Allure }
/** Une ligne du classement de la soirée. */
export interface Rang { place: number; nom: string; points: number; gain: number }
/** Du navigateur vers la room. */
export type Demande =
  | { t: 'chat'; texte: string } | { t: 'lancer'; jeu: NomJeu } | { t: 'pret' } | { t: 'coup'; a: unknown }
  /** Les images de la dernière étape ont fini de se jouer chez ce joueur. */
  | { t: 'vu'; n: number }
  /** Occupé : il joue seul contre le croupier. */
  | { t: 'occupe'; oui: boolean } | { t: 'cave' } | { t: 'quitter' } | { t: 'exemple' }
  /** Les quatre jeux à la suite, avec un score commun. */
  | { t: 'soiree' } | { t: 'allure'; allure: Allure }
  /** `sur` : le siège qu'on montre du doigt. */
  | { t: 'geste'; g: Geste; sur?: number }
  /** Un éliminé se manifeste : la lampe pour tout le monde, un souffle pour un seul. */
  | { t: 'hante'; h: 'lampe' } | { t: 'hante'; h: 'souffle'; sur: number };
/** De la room vers le navigateur. */
export type Nouvelle =
  | { t: 'room'; code: string; toi: number; joueurs: Assis[]; table: NomJeu | null; souvenirs: Souvenirs }
  | { t: 'chat'; place: number; nom: string; texte: string }
  | { t: 'partie'; jeu: NomJeu; joueurs: { place: number; nom: string; allure: Allure }[]; moi: number; soiree: { i: number; total: number } | null }
  | { t: 'prets'; prets: boolean[]; secondes: number }
  | { t: 'etape'; n: number; evs: { quoi: string }[]; vue: unknown; attend: number[]; secondes: number }
  | { t: 'refus'; texte: string } | { t: 'fermee' }
  /** Un jeu de la soirée vient de finir. `suivant` nul : c'était le dernier. */
  | { t: 'points'; i: number; total: number; rangs: Rang[]; suivant: NomJeu | null }
  /** La soirée est finie : le classement, du premier au dernier, et les places de ceux qui paient. */
  | { t: 'finale'; rangs: Rang[]; derniers: number[] }
  | { t: 'geste'; de: number; g: Geste; sur?: number }
  | { t: 'hante'; h: 'lampe' | 'souffle'; sur?: number; de?: number };

interface Membre { place: number; nom: string; envoyer: ((m: Nouvelle) => void) | null; exemple: boolean; libre: boolean; victoires: number; allure: Allure; bavard: number[]; remuant: number[]; hante: number; adieu?: ReturnType<typeof setTimeout> }
interface Soiree { i: number; points: Map<Membre, number> }
interface Partie { soiree: Soiree | null; morts: Map<number, number>; jeu: NomJeu; joueurs: Membre[]; ici: boolean[]; phase: 'attente' | 'jeu'; prets: boolean[]; e: unknown; n: number; vus: number[]; minuteur?: ReturnType<typeof setTimeout>; robot?: ReturnType<typeof setTimeout>; tour?: ReturnType<typeof setTimeout> }

export interface Delais { regles: number; rejouer: number; tour: number; images: number; retour: number; robot: number; entracte: number }
export const DELAIS: Delais = { regles: 90_000, rejouer: 25_000, tour: 75_000, images: 60_000, retour: 90_000, robot: 900, entracte: 45_000 };
const EXEMPLES = ['Vico', 'Sam', 'Léo'];
const BAVARDAGE = ['Il fait froid ici.', 'J’ai déjà perdu un doigt, ça va.', 'Qui a éteint la lumière ?', 'On prend quelle porte ?', 'Le croupier me regarde.', 'Pas Le Menteur. Pas encore.', 'Je suis prêt.'];

export const nettoyer = (x: unknown, max: number): string => (typeof x === 'string' ? x.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, max) : '');

const entier = (x: unknown, max: number): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < max;
/** Une allure reçue d'un navigateur, ou null si elle n'existe pas. */
const lireAllure = (x: unknown): Allure | null => {
  const a = x as Allure | null;
  return a && typeof a === 'object' && entier(a.tete, CHOIX.tete) && entier(a.tenue, CHOIX.tenue) && entier(a.mains, CHOIX.mains) ? { tete: a.tete, tenue: a.tenue, mains: a.mains } : null;
};

export class Salon {
  private readonly places: (Membre | null)[] = Array<Membre | null>(PLACES).fill(null);
  private partie: Partie | null = null;
  private readonly souvenirs: Souvenirs = { morts: 0, parties: {} };
  readonly code: string;
  private readonly fermer: () => void;
  private readonly h: Hasard;
  private readonly delais: Delais;
  constructor(code: string, fermer: () => void = () => {}, h: Hasard = Math.random, delais: Delais = DELAIS) { this.code = code; this.fermer = fermer; this.h = h; this.delais = delais; }

  private get membres(): Membre[] { return this.places.filter(m => m !== null); }
  assis(m: Membre): boolean { return this.places[m.place] === m; }
  get pleine(): boolean { return this.membres.length >= PLACES; }

  // ---------- qui est là
  entrer(nom: string, envoyer: ((m: Nouvelle) => void) | null, exemple = false): Membre | null {
    const place = this.places.indexOf(null);
    if (place < 0) return null;
    const pris = new Set(this.membres.map(m => m.nom.toLowerCase()));
    let n = nom, k = 2;
    while (pris.has(n.toLowerCase())) n = `${nom} ${k++}`;
    const m: Membre = { place, nom: n, envoyer, exemple, libre: true, victoires: 0, allure: this.alluresLibres(place), bavard: [], remuant: [], hante: 0 };
    this.places[place] = m; this.dire();
    return m;
  }
  /** Une tête que personne d'autre ne porte : on peut en changer ensuite. */
  private alluresLibres(place: number): Allure {
    const prises = new Set(this.membres.map(m => m.allure.tete)); let tete = (place + 3) % CHOIX.tete; while (prises.has(tete)) tete = (tete + 1) % CHOIX.tete;
    return { tete, tenue: place % CHOIX.tenue, mains: place % CHOIX.mains };
  }
  /** Le joueur est revenu après une coupure : on lui redonne tout ce qu'il a manqué. */
  revenir(m: Membre, envoyer: (x: Nouvelle) => void): void {
    clearTimeout(m.adieu); m.adieu = undefined; m.envoyer = envoyer; this.dire();
    const p = this.partie, s = p ? p.joueurs.indexOf(m) : -1;
    if (!p || s < 0 || !p.ici[s]) return;
    this.inviter(p, s);
    if (p.phase === 'jeu') this.etape(p, s, []); else envoyer({ t: 'prets', prets: p.prets, secondes: 0 });
  }
  /** Connexion perdue : sa place l'attend un moment. */
  perdre(m: Membre): void {
    m.envoyer = null;
    if (this.places[m.place] !== m) return;
    this.dire(); clearTimeout(m.adieu);
    m.adieu = setTimeout(() => this.sortir(m), this.delais.retour);
  }
  sortir(m: Membre): void {
    clearTimeout(m.adieu);
    if (this.places[m.place] !== m) return;
    this.quitterPartie(m); this.places[m.place] = null; m.envoyer = null;
    if (!this.membres.some(x => !x.exemple)) { this.arreter(); this.fermer(); return; }
    this.dire();
  }
  private arreter(): void { const p = this.partie; if (p) for (const t of [p.minuteur, p.robot, p.tour]) clearTimeout(t); this.partie = null; }

  private dire(): void {
    const joueurs = this.membres.map(({ place, nom, envoyer, exemple, libre, victoires, allure }): Assis => ({ place, nom, present: exemple || envoyer !== null, exemple, libre, victoires, allure }));
    for (const m of this.membres) m.envoyer?.({ t: 'room', code: this.code, toi: m.place, joueurs, table: this.partie?.jeu ?? null, souvenirs: this.souvenirs });
  }

  // ---------- ce que demande un joueur
  recevoir(m: Membre, d: Demande): void {
    if (this.places[m.place] !== m) return;
    switch (d?.t) {
      case 'chat': return this.bavarder(m, d.texte);
      case 'lancer': return this.lancer(m, d.jeu);
      case 'soiree': return this.lancer(m, SOIREE[0], { i: 0, points: new Map() });
      case 'allure': { const a = lireAllure(d.allure); if (a) { m.allure = a; this.dire(); } return; }
      case 'geste': return this.gesticuler(m, d.g, d.sur);
      case 'hante': return this.hanter(m, d.h, (d as { sur?: unknown }).sur);
      case 'pret': return this.pret(m);
      case 'coup': return this.coup(m, d.a);
      case 'vu': return this.vu(m, d.n);
      case 'occupe': m.libre = !d.oui; return this.dire();
      case 'cave': this.quitterPartie(m); m.libre = true; return this.dire();
      case 'quitter': return this.sortir(m);
    }
  }

  private bavarder(m: Membre, brut: unknown): void {
    const texte = nettoyer(brut, 200), t = Date.now();
    if (!texte) return;
    m.bavard = m.bavard.filter(x => t - x < 8000);
    if (m.bavard.length >= 6) { m.envoyer?.({ t: 'refus', texte: 'Doucement. On ne t’entend plus.' }); return; }
    m.bavard.push(t);
    for (const x of this.membres) x.envoyer?.({ t: 'chat', place: m.place, nom: m.nom, texte });
  }

  // ---------- ce qu'on fait à table en plus de jouer
  private gesticuler(m: Membre, g: Geste, sur: unknown): void {
    const p = this.partie, s = p ? p.joueurs.indexOf(m) : -1, t = Date.now();
    if (!p || s < 0 || !p.ici[s] || !GESTES.includes(g) || p.morts.has(s)) return;
    const vise = g === 'doigt' && entier(sur, p.joueurs.length) && sur !== s && p.ici[sur] ? sur : undefined;
    if (g === 'doigt' && vise === undefined) return;
    m.remuant = m.remuant.filter(x => t - x < 6000); if (m.remuant.length >= 4) return; m.remuant.push(t);
    p.joueurs.forEach((x, i) => { if (p.ici[i]) x.envoyer?.({ t: 'geste', de: s, g, ...(vise === undefined ? {} : { sur: vise }) }); });
    // un joueur d'exemple qu'on montre du doigt ne se laisse pas faire
    if (vise !== undefined && !m.exemple && p.joueurs[vise].exemple) this.plusTard(p, 900 + this.h() * 900, () => this.gesticuler(p.joueurs[vise], this.h() < 0.5 ? 'non' : 'rire', undefined));
  }
  private plusTard(p: Partie, delai: number, f: () => void): void { setTimeout(() => { if (this.partie === p) f(); }, delai); }
  /** Seulement pour ceux qui n'ont plus rien à jouer, et pas trop souvent : la partie des autres reste jouable. */
  private hanter(m: Membre, h: unknown, sur: unknown): void {
    const p = this.partie, s = p ? p.joueurs.indexOf(m) : -1, t = Date.now();
    if (!p || s < 0 || !p.ici[s] || !p.morts.has(s) || p.phase !== 'jeu' || t - m.hante < 6000) return;
    if (h === 'lampe') { m.hante = t; p.joueurs.forEach((x, i) => { if (p.ici[i]) x.envoyer?.({ t: 'hante', h }); }); }
    else if (h === 'souffle' && entier(sur, p.joueurs.length) && sur !== s && p.ici[sur]) { m.hante = t; for (const x of [p.joueurs[sur], m]) x.envoyer?.({ t: 'hante', h, sur, ...(x === m ? { de: s } : {}) }); }
  }
  /** Les joueurs d'exemple ne restent pas de marbre. */
  private remuer(p: Partie): void {
    const l = sieges(p.joueurs.length).filter(s => p.joueurs[s].exemple && p.ici[s]), s = l[Math.floor(this.h() * l.length)];
    if (s === undefined || this.h() > 0.22) return;
    this.plusTard(p, 500 + this.h() * 1800, () => {
      if (p.morts.has(s)) { this.hanter(p.joueurs[s], 'lampe', undefined); return; }
      const autres = sieges(p.joueurs.length).filter(x => x !== s && p.ici[x] && !p.morts.has(x)), g = GESTES[Math.floor(this.h() * GESTES.length)];
      this.gesticuler(p.joueurs[s], g, autres[Math.floor(this.h() * autres.length)]);
    });
  }

  // ---------- la partie
  private lancer(m: Membre, jeu: NomJeu, soiree: Soiree | null = null): void {
    if (!JEUX.includes(jeu)) return;
    if (this.partie) { m.envoyer?.({ t: 'refus', texte: 'La table est prise. Attends la fin de la partie.' }); return; }
    const joueurs = this.membres.filter(x => x.libre && (x.exemple || x.envoyer));
    if (joueurs.length < 2 || !joueurs.includes(m)) { m.envoyer?.({ t: 'refus', texte: 'Il faut être au moins deux.' }); return; }
    const p: Partie = this.partie = { soiree, morts: new Map(), jeu, joueurs, ici: joueurs.map(() => true), phase: 'attente', prets: [], e: null, n: 0, vus: [] };
    joueurs.forEach((_, s) => this.inviter(p, s));
    this.dire(); this.attendre(p, this.delais.regles);
  }
  private inviter(p: Partie, s: number): void {
    p.joueurs[s].envoyer?.({ t: 'partie', jeu: p.jeu, joueurs: p.joueurs.map(({ place, nom, allure }) => ({ place, nom, allure })), moi: s, soiree: p.soiree && { i: p.soiree.i, total: SOIREE.length } });
  }
  /** On attend que chacun ait lu les règles, ou accepté de rejouer. */
  private attendre(p: Partie, delai: number): void {
    p.phase = 'attente'; p.prets = p.joueurs.map((m, s) => m.exemple || !p.ici[s]);
    clearTimeout(p.minuteur); if (delai) p.minuteur = setTimeout(() => this.commencer(p), delai);
    this.direPrets(p, delai);
  }
  private direPrets(p: Partie, delai: number): void { p.joueurs.forEach((m, s) => { if (p.ici[s]) m.envoyer?.({ t: 'prets', prets: p.prets, secondes: Math.round(delai / 1000) }); }); }
  private pret(m: Membre): void {
    const p = this.partie, s = p ? p.joueurs.indexOf(m) : -1;
    if (!p || s < 0 || p.phase !== 'attente' || p.prets[s]) return;
    const premier = p.n > 0 && !p.soiree && !p.joueurs.some((x, i) => p.ici[i] && !x.exemple && p.prets[i]);
    p.prets[s] = true;
    if (p.prets.every(Boolean)) { this.commencer(p); return; }
    if (premier) { clearTimeout(p.minuteur); p.minuteur = setTimeout(() => this.commencer(p), this.delais.rejouer); }
    this.direPrets(p, premier ? this.delais.rejouer : 0);
  }
  private commencer(p: Partie): void {
    clearTimeout(p.minuteur);
    if (this.partie !== p) return;
    if (p.n > 0 && p.soiree) { this.enchainer(p, p.soiree); return; }
    // une revanche se joue avec ceux qui l'ont acceptée
    if (p.n > 0) {
      const restent = p.joueurs.filter((x, s) => p.ici[s] && p.prets[s] && this.places[x.place] === x), partis = p.joueurs.filter((x, s) => p.ici[s] && !restent.includes(x));
      for (const x of partis) x.envoyer?.({ t: 'fermee' });
      if (restent.length < 2) { for (const x of restent) { x.envoyer?.({ t: 'refus', texte: 'Il n’y a plus personne en face.' }); x.envoyer?.({ t: 'fermee' }); } this.arreter(); this.dire(); return; }
      p.joueurs = restent; p.ici = restent.map(() => true);
      restent.forEach((_, s) => this.inviter(p, s));
    }
    p.morts.clear();
    const { e, evs } = REGLES[p.jeu].nouvelle(p.joueurs.length, this.h);
    p.e = e; p.phase = 'jeu'; p.vus = p.joueurs.map(() => -1);
    // ceux qui sont partis pendant qu'on lisait les règles
    const suite = [...evs]; p.ici.forEach((la, s) => { if (!la) suite.push(...REGLES[p.jeu].partir(e, s, this.h)); });
    this.avancer(p, suite);
  }
  /** Le jeu suivant de la soirée, avec tous ceux qui sont encore là. */
  private enchainer(p: Partie, soiree: Soiree): void {
    const joueurs = p.joueurs.filter((x, s) => p.ici[s] && this.assis(x)); soiree.i++;
    const q: Partie = this.partie = { soiree, morts: new Map(), jeu: SOIREE[soiree.i], joueurs, ici: joueurs.map(() => true), phase: 'attente', prets: [], e: null, n: 0, vus: [] };
    joueurs.forEach((_, s) => this.inviter(q, s));
    this.dire(); this.attendre(q, this.delais.regles);
  }
  /** Fin d'un jeu de la soirée : un point par joueur à qui on a survécu, un de plus pour celui qui reste. */
  private compter(p: Partie, soiree: Soiree, gagnants: number[]): void {
    const n = p.joueurs.length, gains = p.joueurs.map((_, s) => (gagnants.includes(s) ? n : p.morts.get(s) ?? 0));
    p.joueurs.forEach((m, s) => soiree.points.set(m, (soiree.points.get(m) ?? 0) + gains[s]));
    const rangs = p.joueurs.map((m, s): Rang => ({ place: m.place, nom: m.nom, points: soiree.points.get(m)!, gain: gains[s] })).filter((_, s) => p.ici[s]).sort((a, b) => b.points - a.points);
    const suivant = rangs.length > 1 ? SOIREE[soiree.i + 1] ?? null : null, bas = rangs.at(-1)?.points ?? 0, derniers = rangs[0]?.points === bas ? [] : rangs.filter(x => x.points === bas).map(x => x.place);
    p.joueurs.forEach((m, s) => { if (!p.ici[s]) return; m.envoyer?.({ t: 'points', i: soiree.i, total: SOIREE.length, rangs, suivant }); if (!suivant && rangs.length > 1) m.envoyer?.({ t: 'finale', rangs, derniers }); });
  }
  private etape(p: Partie, s: number, evs: { quoi: string }[]): void {
    const R = REGLES[p.jeu], attend = R.attend(p.e);
    p.joueurs[s].envoyer?.({ t: 'etape', n: p.n, evs: evs.map(x => R.voir(x, s)), vue: R.vue(p.e, s), attend, secondes: Math.round(this.delais.tour / 1000) });
  }
  private avancer(p: Partie, evs: { quoi: string }[]): void {
    p.n++;
    // une copie : la suite de la partie ne doit pas changer ce qui est en train d'être envoyé
    const copie = structuredClone(evs), avant = p.morts.size;
    for (const x of evs as { quoi: string; qui?: number }[]) if (x.quoi === 'mort' && x.qui !== undefined && !p.morts.has(x.qui)) p.morts.set(x.qui, avant);
    const gagnants = REGLES[p.jeu].gagnants(p.e);
    if (gagnants && p.soiree) this.compter(p, p.soiree, gagnants);
    p.joueurs.forEach((_, s) => { if (p.ici[s]) this.etape(p, s, copie); });
    clearTimeout(p.tour); clearTimeout(p.robot); clearTimeout(p.minuteur);
    if (gagnants) {
      this.souvenirs.morts += p.morts.size; this.souvenirs.parties[p.jeu] = (this.souvenirs.parties[p.jeu] ?? 0) + 1;
      for (const s of gagnants) p.joueurs[s].victoires++;
      if (p.soiree && (!SOIREE[p.soiree.i + 1] || p.ici.filter(Boolean).length < 2)) {             // la soirée est finie : chacun revient à la cave quand il a fini de regarder
        p.joueurs.forEach((m, s) => { if (p.ici[s] && !m.exemple) m.libre = false; });
        this.arreter(); this.dire(); return;
      }
      this.attendre(p, p.soiree ? this.delais.entracte : 0); this.dire();
      if (!p.joueurs.some((m, s) => p.ici[s] && !m.exemple)) { this.arreter(); this.dire(); }
      return;
    }
    p.robot = setTimeout(() => this.reprendre(p, p.n), this.delais.images);
    if (!this.humains(p).length) this.reprendre(p, p.n);
    this.remuer(p);
  }
  private humains(p: Partie): number[] { return sieges(p.joueurs.length).filter(s => p.ici[s] && p.joueurs[s].envoyer !== null); }
  private vu(m: Membre, n: unknown): void {
    const p = this.partie, s = p ? p.joueurs.indexOf(m) : -1;
    if (!p || s < 0 || p.phase !== 'jeu' || typeof n !== 'number') return;
    p.vus[s] = Math.max(p.vus[s], n);
    if (n === p.n && this.humains(p).every(x => p.vus[x] >= p.n)) this.reprendre(p, n);
  }
  /** Tout le monde a vu l'étape : les joueurs d'exemple jouent, et le temps de réflexion commence pour les autres. */
  private reprendre(p: Partie, n: number): void {
    if (this.partie !== p || p.n !== n || p.phase !== 'jeu') return;
    clearTimeout(p.robot); clearTimeout(p.tour);
    const R = REGLES[p.jeu], attend = R.attend(p.e), robot = attend.find(s => p.joueurs[s].exemple);
    if (robot !== undefined) p.robot = setTimeout(() => { if (this.partie === p && p.n === n) this.appliquer(p, robot, R.auto(p.e, robot, this.h)); }, this.delais.robot * (0.8 + this.h()));
    else p.tour = setTimeout(() => { if (this.partie === p && p.n === n && attend[0] !== undefined) this.appliquer(p, attend[0], R.auto(p.e, attend[0], this.h)); }, this.delais.tour);
  }
  private coup(m: Membre, a: unknown): void {
    const p = this.partie, s = p ? p.joueurs.indexOf(m) : -1;
    if (!p || s < 0 || !p.ici[s] || p.phase !== 'jeu') return;
    this.appliquer(p, s, a);
  }
  private appliquer(p: Partie, s: number, a: unknown): void {
    let evs: { quoi: string }[];
    try { evs = REGLES[p.jeu].jouer(p.e, s, a, this.h); } catch (err) {
      if (!(err instanceof Refus)) throw err;
      p.joueurs[s].envoyer?.({ t: 'refus', texte: err.message });
      return;
    }
    this.avancer(p, evs);
  }
  private quitterPartie(m: Membre): void {
    const p = this.partie, s = p ? p.joueurs.indexOf(m) : -1;
    if (!p || s < 0 || !p.ici[s]) return;
    p.ici[s] = false;
    if (!p.joueurs.some((x, i) => p.ici[i] && !x.exemple)) { this.arreter(); return; }
    if (p.phase === 'jeu') { this.avancer(p, REGLES[p.jeu].partir(p.e, s, this.h)); return; }
    p.prets[s] = true;
    if (p.ici.filter(Boolean).length < 2) { p.joueurs.forEach((x, i) => { if (p.ici[i]) x.envoyer?.({ t: 'fermee' }); }); this.arreter(); return; }
    if (p.prets.every(Boolean)) this.commencer(p); else this.direPrets(p, 0);
  }

  // ---------- aperçu sans serveur : des joueurs d'exemple
  /** Fait venir un joueur d'exemple, ou renvoie celui qui est assis là. */
  exemple(place?: number): void {
    if (this.partie) return;
    const la = place === undefined ? null : this.places[place];
    if (la) { if (la.exemple) this.sortir(la); return; }
    const pris = new Set(this.membres.map(m => m.nom)), m = this.entrer(EXEMPLES.find(n => !pris.has(n)) ?? 'Invité', null, true);
    if (m) setTimeout(() => { if (this.places[m.place] === m && !this.partie) this.bavarder(m, BAVARDAGE[Math.floor(this.h() * BAVARDAGE.length)]); }, 3500);
  }
}
export type { Membre };
