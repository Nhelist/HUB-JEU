// Les règles du Puits : chacun son tour remonte quelque chose. L'or est à celui qui l'a remonté, et ce qui a déjà été vu mord. Aucune image ici.
export type Alea = () => number;
export type Camp = 'joueur' | 'croupier';
export const HORREURS = ['main', 'globe', 'poupee', 'cheveux', 'crane'] as const;
export type Horreur = typeof HORREURS[number];
export type Prise = { or: number } | { horreur: Horreur };
/** Combien il y a de chaque horreur au fond, au début de la partie. */
export const COPIES = 3;
/** Dents en or de chaque prise. */
export const TRESORS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14];
/** À plus de deux, il y a moins de descentes : la partie garde la même longueur. */
export const descentes = (joueurs: number): number => (joueurs > 2 ? 4 : 5);

function melanger<T>(l: T[], alea: Alea): T[] { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(alea() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }
/** Ce qui attend au fond. Une horreur qui a mordu ne revient plus de la partie. */
export function remplir(parties: readonly Horreur[], alea: Alea): Prise[] {
  return melanger<Prise>([...TRESORS.map(or => ({ or })), ...HORREURS.flatMap(x => Array.from({ length: COPIES - parties.filter(y => y === x).length }, () => ({ horreur: x })))], alea);
}
/** Risque que la prochaine prise morde : une horreur dont une pareille est déjà sur la table. */
export function danger(e: { fond: readonly Prise[]; vues: readonly Horreur[] }): number {
  return e.fond.length ? e.fond.filter(x => 'horreur' in x && e.vues.includes(x.horreur)).length / e.fond.length : 0;
}
/** Compare ce qu'on risque et ce qu'on peut espérer, avec un peu d'humeur. `retard` : ce qu'il manque pour rattraper le premier. */
export function prefereLacher(risque: number, main: number, retard: number, avancement: number, alea: Alea): boolean {
  const espoir = (1 - risque) * TRESORS.reduce((a, b) => a + b, 0) / TRESORS.length, audace = 1 + Math.max(-0.4, Math.min(0.9, retard / 30)) * avancement;
  return main > 0 && risque * main > espoir * audace * (0.7 + 0.6 * alea());
}

export interface Etat {
  descente: number; fond: Prise[];
  parties: Horreur[];
  /** Celles qui sont remontées pendant cette descente. */
  vues: Horreur[]; tient: Record<Camp, boolean>; tour: Camp;
  /** Remonté pendant cette descente, mais pas encore à l'abri. */
  main: Record<Camp, number>;
  /** À l'abri pour de bon. */
  sac: Record<Camp, number>;
}
export type Evenement =
  | { quoi: 'or'; valeur: number }
  | { quoi: 'avertissement'; horreur: Horreur }
  | { quoi: 'prise'; horreur: Horreur; perdu: number };

export const autre = (c: Camp): Camp => (c === 'joueur' ? 'croupier' : 'joueur');
export function nouvellePartie(): Etat {
  return { descente: 0, fond: [], parties: [], vues: [], tient: { joueur: false, croupier: false }, tour: 'joueur', main: { joueur: 0, croupier: 0 }, sac: { joueur: 0, croupier: 0 } };
}
export const descenteFinie = (e: Etat): boolean => !e.tient.joueur && !e.tient.croupier;
export const partieFinie = (e: Etat): boolean => descenteFinie(e) && e.descente >= descentes(2);

/** Le plus pauvre commence ; à égalité, on alterne. */
export function descendre(e: Etat, alea: Alea): void {
  const { joueur: a, croupier: b } = e.sac;
  e.tour = !e.descente ? (alea() < 0.5 ? 'joueur' : 'croupier') : a === b ? autre(e.tour) : a < b ? 'joueur' : 'croupier';
  e.descente++; e.vues = []; e.main = { joueur: 0, croupier: 0 }; e.tient = { joueur: true, croupier: true }; e.fond = remplir(e.parties, alea);
}
function passer(e: Etat): void { if (e.tient[autre(e.tour)]) e.tour = autre(e.tour); }

/** Celui dont c'est le tour remonte quelque chose, pour lui seul. */
export function tirer(e: Etat): Evenement {
  const x = e.fond.pop(), c = e.tour;
  if (!x) throw new Error('Le puits est vide.');
  let ev: Evenement;
  if ('or' in x) { e.main[c] += x.or; ev = { quoi: 'or', valeur: x.or }; }
  else if (!e.vues.includes(x.horreur)) { e.vues.push(x.horreur); ev = { quoi: 'avertissement', horreur: x.horreur }; }
  else { ev = { quoi: 'prise', horreur: x.horreur, perdu: e.main[c] }; e.main[c] = 0; e.tient[c] = false; e.parties.push(x.horreur); }
  passer(e);
  return ev;
}
/** Il lâche : son or est à l'abri, il attend la prochaine descente. Rend ce qu'il a gagné. */
export function lacher(e: Etat): number {
  const c = e.tour, n = e.main[c]; e.sac[c] += n; e.main[c] = 0; e.tient[c] = false; passer(e);
  return n;
}
export function ilLache(e: Etat, alea: Alea): boolean {
  return prefereLacher(danger(e), e.main.croupier, e.sac.joueur + e.main.joueur * 0.6 - e.sac.croupier - e.main.croupier, e.descente / descentes(2), alea);
}
