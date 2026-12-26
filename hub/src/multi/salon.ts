// Une room : qui est là, le chat, et la partie en cours. Le même fichier tourne sur le serveur en ligne
// et, pour l'aperçu sans serveur, directement dans le navigateur avec des joueurs d'exemple.
import { JEUX, Refus, sieges, type Hasard, type NomJeu } from './jeu.ts';
import { REGLES } from './tous.ts';

export const PLACES = 4;
export interface Assis { place: number; nom: string; present: boolean; exemple: boolean; libre: boolean; victoires: number }
/** Du navigateur vers la room. */
export type Demande =
  | { t: 'chat'; texte: string } | { t: 'lancer'; jeu: NomJeu } | { t: 'pret' } | { t: 'coup'; a: unknown }
  /** Les images de la dernière étape ont fini de se jouer chez ce joueur. */
  | { t: 'vu'; n: number }
  /** Occupé : il joue seul contre le croupier. */
  | { t: 'occupe'; oui: boolean } | { t: 'cave' } | { t: 'quitter' } | { t: 'exemple' };
/** De la room vers le navigateur. */
export type Nouvelle =
  | { t: 'room'; code: string; toi: number; joueurs: Assis[]; table: NomJeu | null }
  | { t: 'chat'; place: number; nom: string; texte: string }
  | { t: 'partie'; jeu: NomJeu; joueurs: { place: number; nom: string }[]; moi: number }
  | { t: 'prets'; prets: boolean[]; secondes: number }
  | { t: 'etape'; n: number; evs: { quoi: string }[]; vue: unknown; attend: number[]; secondes: number }
  | { t: 'refus'; texte: string } | { t: 'fermee' };

interface Membre { place: number; nom: string; envoyer: ((m: Nouvelle) => void) | null; exemple: boolean; libre: boolean; victoires: number; bavard: number[]; adieu?: ReturnType<typeof setTimeout> }
interface Partie { jeu: NomJeu; joueurs: Membre[]; ici: boolean[]; phase: 'attente' | 'jeu'; prets: boolean[]; e: unknown; n: number; vus: number[]; minuteur?: ReturnType<typeof setTimeout>; robot?: ReturnType<typeof setTimeout>; tour?: ReturnType<typeof setTimeout> }

export interface Delais { regles: number; rejouer: number; tour: number; images: number; retour: number; robot: number }
export const DELAIS: Delais = { regles: 90_000, rejouer: 25_000, tour: 75_000, images: 60_000, retour: 90_000, robot: 900 };
const EXEMPLES = ['Vico', 'Sam', 'Léo'];
const BAVARDAGE = ['Il fait froid ici.', 'J’ai déjà perdu un doigt, ça va.', 'Qui a éteint la lumière ?', 'On prend quelle porte ?', 'Le croupier me regarde.', 'Pas Le Menteur. Pas encore.', 'Je suis prêt.'];

export const nettoyer = (x: unknown, max: number): string => (typeof x === 'string' ? x.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, max) : '');

export class Salon {
  private readonly places: (Membre | null)[] = Array<Membre | null>(PLACES).fill(null);
  private partie: Partie | null = null;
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
    const m: Membre = { place, nom: n, envoyer, exemple, libre: true, victoires: 0, bavard: [] };
    this.places[place] = m; this.dire();
    return m;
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
    const joueurs = this.membres.map(({ place, nom, envoyer, exemple, libre, victoires }): Assis => ({ place, nom, present: exemple || envoyer !== null, exemple, libre, victoires }));
    for (const m of this.membres) m.envoyer?.({ t: 'room', code: this.code, toi: m.place, joueurs, table: this.partie?.jeu ?? null });
  }

  // ---------- ce que demande un joueur
  recevoir(m: Membre, d: Demande): void {
    if (this.places[m.place] !== m) return;
    switch (d?.t) {
      case 'chat': return this.bavarder(m, d.texte);
      case 'lancer': return this.lancer(m, d.jeu);
      case 'pret': return this.pret(m);
      case 'coup': return this.coup(m, d.a);
      case 'vu': return this.vu(m, d.n);
      case 'occupe': m.libre = !d.oui; return this.dire();
      case 'cave': this.quitterPartie(m); return this.dire();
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

  // ---------- la partie
  private lancer(m: Membre, jeu: NomJeu): void {
    if (!JEUX.includes(jeu)) return;
    if (this.partie) { m.envoyer?.({ t: 'refus', texte: 'La table est prise. Attends la fin de la partie.' }); return; }
    const joueurs = this.membres.filter(x => x.libre && (x.exemple || x.envoyer));
    if (joueurs.length < 2 || !joueurs.includes(m)) { m.envoyer?.({ t: 'refus', texte: 'Il faut être au moins deux.' }); return; }
    const p: Partie = this.partie = { jeu, joueurs, ici: joueurs.map(() => true), phase: 'attente', prets: [], e: null, n: 0, vus: [] };
    joueurs.forEach((_, s) => this.inviter(p, s));
    this.dire(); this.attendre(p, this.delais.regles);
  }
  private inviter(p: Partie, s: number): void {
    p.joueurs[s].envoyer?.({ t: 'partie', jeu: p.jeu, joueurs: p.joueurs.map(({ place, nom }) => ({ place, nom })), moi: s });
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
    const premier = p.n > 0 && !p.joueurs.some((x, i) => p.ici[i] && !x.exemple && p.prets[i]);
    p.prets[s] = true;
    if (p.prets.every(Boolean)) { this.commencer(p); return; }
    if (premier) { clearTimeout(p.minuteur); p.minuteur = setTimeout(() => this.commencer(p), this.delais.rejouer); }
    this.direPrets(p, premier ? this.delais.rejouer : 0);
  }
  private commencer(p: Partie): void {
    clearTimeout(p.minuteur);
    if (this.partie !== p) return;
    // une revanche se joue avec ceux qui l'ont acceptée
    if (p.n > 0) {
      const restent = p.joueurs.filter((x, s) => p.ici[s] && p.prets[s] && this.places[x.place] === x), partis = p.joueurs.filter((x, s) => p.ici[s] && !restent.includes(x));
      for (const x of partis) x.envoyer?.({ t: 'fermee' });
      if (restent.length < 2) { for (const x of restent) { x.envoyer?.({ t: 'refus', texte: 'Il n’y a plus personne en face.' }); x.envoyer?.({ t: 'fermee' }); } this.arreter(); this.dire(); return; }
      p.joueurs = restent; p.ici = restent.map(() => true);
      restent.forEach((_, s) => this.inviter(p, s));
    }
    const { e, evs } = REGLES[p.jeu].nouvelle(p.joueurs.length, this.h);
    p.e = e; p.phase = 'jeu'; p.vus = p.joueurs.map(() => -1);
    // ceux qui sont partis pendant qu'on lisait les règles
    const suite = [...evs]; p.ici.forEach((la, s) => { if (!la) suite.push(...REGLES[p.jeu].partir(e, s, this.h)); });
    this.avancer(p, suite);
  }
  private etape(p: Partie, s: number, evs: { quoi: string }[]): void {
    const R = REGLES[p.jeu], attend = R.attend(p.e);
    p.joueurs[s].envoyer?.({ t: 'etape', n: p.n, evs: evs.map(x => R.voir(x, s)), vue: R.vue(p.e, s), attend, secondes: Math.round(this.delais.tour / 1000) });
  }
  private avancer(p: Partie, evs: { quoi: string }[]): void {
    p.n++;
    // une copie : la suite de la partie ne doit pas changer ce qui est en train d'être envoyé
    const copie = structuredClone(evs);
    p.joueurs.forEach((_, s) => { if (p.ici[s]) this.etape(p, s, copie); });
    clearTimeout(p.tour); clearTimeout(p.robot); clearTimeout(p.minuteur);
    const gagnants = REGLES[p.jeu].gagnants(p.e);
    if (gagnants) {
      for (const s of gagnants) p.joueurs[s].victoires++;
      this.attendre(p, 0); this.dire();
      if (!p.joueurs.some((m, s) => p.ici[s] && !m.exemple)) { this.arreter(); this.dire(); }
      return;
    }
    p.robot = setTimeout(() => this.reprendre(p, p.n), this.delais.images);
    if (!this.humains(p).length) this.reprendre(p, p.n);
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
