// Le Menteur, d'après le jeu de cartes du même nom et sa version au revolver, Liar's Bar : une figure est demandée, on pose des cartes cachées en jurant que ce sont les bonnes.
// Celui qui se fait prendre, ou qui accuse à tort, pose le canon sur sa tempe. Les mêmes règles servent contre le croupier.
import { auSort, entier, estEntier, melanger, Refus, sieges, suivant, type Commun, type Hasard, type Regles } from './jeu.ts';

/** Les trois figures qu'on peut demander, puis le joker, qui les vaut toutes. */
export const FIGURES = ['roi', 'dame', 'as', 'joker'] as const;
export const PLURIEL = ['rois', 'dames', 'as'] as const;
export const JOKER = 3, MAIN = 5, POSE = 3, CHAMBRES = 6;
const PAREILLES = 6, JOKERS = 2, CACHEE = -1;

export interface Pose { de: number; cartes: number[] }
export interface Etat {
  n: number; mains: number[][]; demande: number; /** Toutes les poses de la manche ; on ne juge que la dernière. */ tas: Pose[];
  /** Coups déjà tirés par chacun, et la chambre où se trouve sa balle, que personne ne connaît. */ tirs: number[]; balle: number[];
  mort: boolean[]; tour: number; manche: number; fin: number[] | null;
}
export type Action = { faire: 'poser'; i: number[] } | { faire: 'menteur' };
export type Evenement = Commun
  | { quoi: 'manche'; mains: number[][]; demande: number; premier: number; manche: number }
  | { quoi: 'pose'; de: number; i: number[]; cartes: number[]; combien: number; a: number; bluff: boolean }
  | { quoi: 'accuse'; qui: number; de: number; cartes: number[]; menti: boolean; perdant: number }
  | { quoi: 'tir'; qui: number; mortel: boolean; /** Coups tirés, celui-ci compris. */ tirs: number };

export const bonne = (e: Etat, c: number): boolean => c === e.demande || c === JOKER;
const vivant = (e: Etat) => (s: number): boolean => !e.mort[s];
const joue = (e: Etat) => (s: number): boolean => !e.mort[s] && e.mains[s].length > 0;
export const derniere = (e: Etat): Pose | null => e.tas.at(-1) ?? null;
/** Tous les autres ont vidé leur main : il n'a plus le droit de poser. */
export const doitAccuser = (e: Etat, s: number): boolean => e.tas.length > 0 && !sieges(e.n).some(x => x !== s && joue(e)(x));

function distribuer(e: Etat, premier: number, h: Hasard): Evenement {
  const paquet = melanger([0, 1, 2].flatMap(f => Array<number>(PAREILLES).fill(f)).concat(Array<number>(JOKERS).fill(JOKER)), h);
  e.mains = e.mort.map(m => (m ? [] : paquet.splice(0, MAIN).sort((a, b) => a - b))); e.demande = entier(h, 0, 2); e.tas = []; e.manche++;
  e.tour = e.mort[premier] ? suivant(e.n, premier, vivant(e)) : premier;
  return { quoi: 'manche', mains: e.mains.map(l => [...l]), demande: e.demande, premier: e.tour, manche: e.manche };
}
function finir(e: Etat): Evenement[] {
  const v = sieges(e.n).filter(vivant(e));
  if (v.length > 1) return [];
  e.fin = v; return [{ quoi: 'fin', gagnants: v }];
}
const parmi = (n: number, k: number): number => { let r = 1; for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1); return r; };
/** Chance d'avoir au moins `k` bonnes cartes parmi `main` tirées de `total`, dont `bonnes` bonnes. */
export function chance(k: number, main: number, bonnes: number, total: number): number {
  let p = 0; for (let i = Math.max(k, main - (total - bonnes)); i <= Math.min(main, bonnes); i++) p += parmi(bonnes, i) * parmi(total - bonnes, main - i);
  return p / parmi(total, main);
}

export const regles: Regles<Etat, Action, Evenement> = {
  nouvelle(n, h) {
    const l = sieges(n), e: Etat = { n, mains: [], demande: 0, tas: [], tirs: l.map(() => 0), balle: l.map(() => entier(h, 1, CHAMBRES)), mort: l.map(() => false), tour: 0, manche: 0, fin: null };
    return { e, evs: [distribuer(e, entier(h, 0, n - 1), h)] };
  },
  attend: e => (e.fin ? [] : [e.tour]),
  jouer(e, s, a, h) {
    if (e.fin || s !== e.tour) throw new Refus('Ce n’est pas ton tour.');
    if (a?.faire === 'poser') {
      const l = a.i, main = e.mains[s];
      if (!Array.isArray(l) || !l.length || l.length > POSE || new Set(l).size !== l.length || !l.every(i => estEntier(i, 0, main.length - 1))) throw new Refus('Pose une, deux ou trois cartes.');
      if (doitAccuser(e, s)) throw new Refus('Tu es le dernier à avoir des cartes : tu dois l’accuser.');
      const cartes = l.map(i => main[i]); e.mains[s] = main.filter((_, i) => !l.includes(i)); e.tas.push({ de: s, cartes }); e.tour = suivant(e.n, s, x => x !== s && joue(e)(x));
      return [{ quoi: 'pose', de: s, i: [...l], cartes, combien: cartes.length, a: e.tour, bluff: cartes.some(c => !bonne(e, c)) }];
    }
    const p = derniere(e);
    if (a?.faire !== 'menteur') throw new Refus('Coup inconnu.');
    if (!p) throw new Refus('Personne n’a encore rien posé.');
    const menti = p.cartes.some(c => !bonne(e, c)), perdant = menti ? p.de : s, mortel = ++e.tirs[perdant] >= e.balle[perdant];
    const evs: Evenement[] = [{ quoi: 'accuse', qui: s, de: p.de, cartes: [...p.cartes], menti, perdant }, { quoi: 'tir', qui: perdant, mortel, tirs: e.tirs[perdant] }];
    if (mortel) { e.mort[perdant] = true; e.mains[perdant] = []; evs.push({ quoi: 'mort', qui: perdant }); const f = finir(e); if (f.length) return [...evs, ...f]; }
    return [...evs, distribuer(e, perdant, h)];
  },
  vue: (e, s) => ({ ...e, balle: e.balle.map(() => 0), mains: e.mains.map((l, x) => (x === s ? l : l.map(() => CACHEE))), tas: e.tas.map(p => (p.de === s ? p : { de: p.de, cartes: p.cartes.map(() => CACHEE) })) }),
  voir(ev, s) {
    if (ev.quoi === 'manche') return { ...ev, mains: ev.mains.map((l, x) => (x === s ? l : l.map(() => CACHEE))) };
    return ev.quoi === 'pose' && ev.de !== s ? { ...ev, cartes: ev.cartes.map(() => CACHEE), bluff: false } : ev;
  },
  auto(e, s, h) {
    const mes = e.mains[s], bonnes = mes.map((c, i) => ({ c, i })).filter(x => bonne(e, x.c)), fausses = mes.map((c, i) => ({ c, i })).filter(x => !bonne(e, x.c)), p = derniere(e), risque = 1 / Math.max(1, CHAMBRES - e.tirs[s]);
    if (p) {
      if (doitAccuser(e, s)) return { faire: 'menteur' };
      const k = p.cartes.length, dedans = e.mains[p.de].length + e.tas.filter(x => x.de === p.de).reduce((t, x) => t + x.cartes.length, 0), miennes = bonnes.length + e.tas.filter(x => x.de === s).flatMap(x => x.cartes).filter(c => bonne(e, c)).length;
      const avant = e.tas.filter(x => x.de === p.de).reduce((t, x) => t + x.cartes.length, 0), croit = chance(avant, dedans, PAREILLES + JOKERS - miennes, PAREILLES * 3 + JOKERS - MAIN);
      // une pose honnête est rare si elle est grosse ; un menteur ment moins quand son barillet est presque plein
      const doute = 1 - croit ** 0.55 + 0.05 * (k - 1) - 0.04 * e.tirs[p.de] + (h() - 0.5) * 0.30, seuil = 0.52 + (bonnes.length ? 0.10 : -0.12) + 0.10 * (risque - 1 / 6);
      if (doute > seuil) return { faire: 'menteur' };
    }
    // on vide sa main sans se faire prendre : du vrai quand on en a, du faux de temps en temps pour s'en débarrasser
    if (bonnes.length && (h() < 0.72 || !fausses.length)) { const n = Math.min(bonnes.length, h() < 0.55 ? 1 : 2); return { faire: 'poser', i: bonnes.slice(0, n).map(x => x.i) }; }
    const faux = [auSort(fausses.length ? fausses : bonnes, h)]; if (h() < 0.30) { const q = [...fausses, ...bonnes].find(x => x !== faux[0]); if (q) faux.push(q); }
    return { faire: 'poser', i: faux.map(x => x.i) };
  },
  partir(e, s, h) {
    if (e.fin || e.mort[s]) return [{ quoi: 'depart', qui: s }];
    e.mort[s] = true; e.mains[s] = [];
    const f = finir(e);
    return [{ quoi: 'depart', qui: s }, { quoi: 'mort', qui: s }, ...(f.length ? f : [distribuer(e, s, h)])];
  },
  gagnants: e => e.fin,
};
