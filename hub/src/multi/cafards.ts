// Les Cafards, d'après le Poker des cafards : on glisse une carte cachée à quelqu'un en disant ce que c'est. Il croit, il accuse, ou il regarde et refile.
// Le perdant garde la carte devant lui. Quatre bêtes pareilles, et c'est fini (trois quand on est plus de deux, pour que personne n'attende trop longtemps). Les mêmes règles servent contre le croupier.
import { auSort, entier, estEntier, melanger, Refus, sieges, suivant, type Commun, type Hasard, type Regles } from './jeu.ts';

export const BETES = ['cafard', 'rat', 'mouche', 'araignée', 'scorpion', 'chauve-souris'] as const;
/** « Un rat », « Une mouche ». */
export const UNE = ['un cafard', 'un rat', 'une mouche', 'une araignée', 'un scorpion', 'une chauve-souris'] as const;
/** Combien de bêtes pareilles tuent, selon le nombre de joueurs. */
export const mortel = (n: number): number => (n > 2 ? 3 : 4);
export const MAIN = 5, PAREILLES = 9;
/** Une carte dont on ne connaît pas la face. */
export const CACHEE = -1;

export interface Offre { carte: number; de: number; a: number; dit: number; /** Ceux qui ont déjà vu la carte : on ne peut plus la leur refiler. */ vus: number[] }
export interface Etat {
  n: number; mains: number[][]; pile: number[]; /** Les bêtes ramassées par chacun, dans l'ordre. */ prises: number[][];
  /** Pour chacun, combien de ses annonces ont été vérifiées, et combien étaient fausses : tout le monde s'en souvient. */ parole: { dites: number; fausses: number }[];
  mort: boolean[]; tour: number; phase: 'donner' | 'repondre' | 'passer'; offre: Offre | null; fin: number[] | null;
}
export type Action = { faire: 'donner'; i: number; a: number; dit: number } | { faire: 'passer'; a: number; dit: number } | { faire: 'dire'; vrai: boolean } | { faire: 'regarder' };
export type Evenement = Commun
  | { quoi: 'distribue'; mains: number[][]; premier: number }
  /** `i` : la carte quitte cette place de la main ; `pioche` : celle qui la remplace, ou null. `bluff` n'est jamais envoyé aux autres. */
  | { quoi: 'donne'; de: number; a: number; dit: number; i: number; carte: number; pioche: number | null; bluff: boolean }
  | { quoi: 'regarde'; qui: number; carte: number }
  | { quoi: 'passe'; de: number; a: number; dit: number; bluff: boolean }
  | { quoi: 'verdict'; qui: number; de: number; vrai: boolean; carte: number; dit: number; perdant: number; combien: number };

export const combien = (prises: readonly number[], x: number): number => prises.filter(y => y === x).length;
/** Le plus grand nombre de bêtes pareilles devant quelqu'un. */
export const danger = (prises: readonly number[]): number => Math.max(...BETES.map((_, x) => combien(prises, x)));
/** À qui `s` peut donner la carte en cours. */
export const cibles = (e: Etat, s: number): number[] => sieges(e.n).filter(x => x !== s && !e.mort[x] && !(e.phase === 'passer' && e.offre?.vus.includes(x)));
const vivant = (e: Etat) => (s: number): boolean => !e.mort[s];

function piocher(e: Etat): number | null { return e.pile.pop() ?? null; }
function finir(e: Etat): Evenement[] {
  const v = sieges(e.n).filter(vivant(e));
  if (v.length > 1) return [];
  e.fin = v; e.offre = null; return [{ quoi: 'fin', gagnants: v }];
}
/** Ce qu'il avait retourne dans la pile, pour que les autres aient de quoi jouer. */
function tuer(e: Etat, s: number, h: Hasard): Evenement[] {
  e.mort[s] = true; e.pile.push(...e.mains[s], ...e.prises[s]); melanger(e.pile, h); e.mains[s] = []; e.prises[s] = [];
  for (const x of sieges(e.n)) while (!e.mort[x] && e.mains[x].length < MAIN && e.pile.length) e.mains[x].push(piocher(e)!);
  return [{ quoi: 'mort', qui: s }];
}
/** Au tour de `s` de donner. Sans carte à donner, il a perdu : c'est la règle d'origine. */
function commencer(e: Etat, s: number, h: Hasard): Evenement[] {
  e.offre = null; e.phase = 'donner'; e.tour = e.mort[s] ? suivant(e.n, s, vivant(e)) : s;
  if (e.mains[e.tour].length) return [];
  const evs = tuer(e, e.tour, h), f = finir(e);
  return [...evs, ...(f.length ? f : commencer(e, e.tour, h))];
}

export const regles: Regles<Etat, Action, Evenement> = {
  nouvelle(n, h) {
    const pile = melanger(BETES.flatMap((_, x) => Array<number>(PAREILLES).fill(x)), h), mains = sieges(n).map(() => pile.splice(0, MAIN));
    const e: Etat = { n, mains, pile, prises: mains.map(() => []), parole: mains.map(() => ({ dites: 0, fausses: 0 })), mort: mains.map(() => false), tour: entier(h, 0, n - 1), phase: 'donner', offre: null, fin: null };
    return { e, evs: [{ quoi: 'distribue', mains: mains.map(l => [...l]), premier: e.tour }] };
  },
  attend: e => (e.fin ? [] : [e.tour]),
  jouer(e, s, a, h) {
    if (e.fin || s !== e.tour) throw new Refus('Ce n’est pas ton tour.');
    const o = e.offre;
    if (a?.faire === 'donner' || a?.faire === 'passer') {
      if (a.faire !== e.phase) throw new Refus('Ce n’est pas le moment.');
      if (!estEntier(a.dit, 0, BETES.length - 1)) throw new Refus('Dis quelle bête c’est.');
      if (!cibles(e, s).includes(a.a)) throw new Refus('Pas à cette personne : elle a déjà vu la carte, ou elle n’est plus là.');
      if (a.faire === 'passer') { Object.assign(o!, { de: s, a: a.a, dit: a.dit }); e.phase = 'repondre'; e.tour = a.a; return [{ quoi: 'passe', de: s, a: a.a, dit: a.dit, bluff: o!.carte !== a.dit }]; }
      if (!estEntier(a.i, 0, e.mains[s].length - 1)) throw new Refus('Choisis une de tes cartes.');
      const carte = e.mains[s][a.i], pioche = piocher(e);
      if (pioche === null) e.mains[s].splice(a.i, 1); else e.mains[s][a.i] = pioche;
      e.offre = { carte, de: s, a: a.a, dit: a.dit, vus: [s] }; e.phase = 'repondre'; e.tour = a.a;
      return [{ quoi: 'donne', de: s, a: a.a, dit: a.dit, i: a.i, carte, pioche, bluff: carte !== a.dit }];
    }
    if (e.phase !== 'repondre' || !o) throw new Refus('Donne d’abord une carte.');
    if (a?.faire === 'regarder') {
      if (!sieges(e.n).some(x => x !== s && !e.mort[x] && !o.vus.includes(x))) throw new Refus('Il n’y a plus personne à qui la refiler.');
      o.vus.push(s); e.phase = 'passer'; return [{ quoi: 'regarde', qui: s, carte: o.carte }];
    }
    if (a?.faire !== 'dire' || typeof a.vrai !== 'boolean') throw new Refus('Coup inconnu.');
    const juste = (o.carte === o.dit) === a.vrai, perdant = juste ? o.de : s;
    e.prises[perdant].push(o.carte); e.parole[o.de].dites++; if (o.carte !== o.dit) e.parole[o.de].fausses++;
    const evs: Evenement[] = [{ quoi: 'verdict', qui: s, de: o.de, vrai: a.vrai, carte: o.carte, dit: o.dit, perdant, combien: combien(e.prises[perdant], o.carte) }];
    if (combien(e.prises[perdant], o.carte) >= mortel(e.n)) { evs.push(...tuer(e, perdant, h)); const f = finir(e); if (f.length) return [...evs, ...f]; }
    return [...evs, ...commencer(e, perdant, h)];
  },
  vue: (e, s) => ({ ...e, pile: e.pile.map(() => CACHEE), mains: e.mains.map((l, x) => (x === s ? l : l.map(() => CACHEE))), offre: e.offre && { ...e.offre, carte: e.offre.vus.includes(s) ? e.offre.carte : CACHEE } }),
  voir(ev, s) {
    switch (ev.quoi) {
      case 'distribue': return { ...ev, mains: ev.mains.map((l, x) => (x === s ? l : l.map(() => CACHEE))) };
      case 'donne': return ev.de === s ? ev : { ...ev, carte: CACHEE, pioche: ev.pioche === null ? null : CACHEE, bluff: false };
      case 'passe': return ev.de === s ? ev : { ...ev, bluff: false };
      case 'regarde': return ev.qui === s ? ev : { ...ev, carte: CACHEE };
      default: return ev;
    }
  },
  auto(e, s, h) {
    const o = e.offre;
    if (e.phase === 'repondre' && o) {
      // ce que j'ai sous les yeux ne peut pas être la carte cachée
      const vues = combien(e.mains[s], o.dit) + e.prises.reduce((t, l) => t + combien(l, o.dit), 0), reste = Math.max(0, PAREILLES - vues), total = PAREILLES * BETES.length - e.mains[s].length - e.prises.flat().length;
      const hasard = reste / total, menace = combien(e.prises[s], o.dit);
      // il se souvient de qui ment souvent, et sait compter les cartes
      const { dites, fausses } = e.parole[o.de], ment = (fausses + 2) / (dites + 4), poids = hasard * BETES.length, p = (1 - ment) * poids / ((1 - ment) * poids + ment), vraie = Math.min(0.95, Math.max(0, p + 0.03 * menace + (h() - 0.5) * 0.36)), autres = sieges(e.n).filter(x => x !== s && !e.mort[x] && !o.vus.includes(x));
      if (autres.length && (Math.abs(vraie - 0.5) < 0.12 ? h() < 0.7 : h() < 0.18)) return { faire: 'regarder' };
      return { faire: 'dire', vrai: vraie >= 0.5 };
    }
    // donner ce qui fait le plus mal, à celui à qui ça fait le plus mal
    const mes = e.phase === 'passer' && o ? [o.carte] : e.mains[s]; let mieux = { i: 0, a: cibles(e, s)[0], note: -1 };
    mes.forEach((x, i) => { for (const a of cibles(e, s)) { const note = combien(e.prises[a], x) ** 1.5 - 0.6 * combien(e.prises[s], x) + 0.25 * danger(e.prises[a]) + h() * 2.2; if (note > mieux.note) mieux = { i, a, note }; } });
    const vraie = mes[mieux.i], menteur = h() < 0.52, autresBetes = BETES.map((_, x) => x).filter(x => x !== vraie), dit = menteur ? (h() < 0.6 ? autresBetes.sort((x, y) => combien(e.prises[mieux.a], y) - combien(e.prises[mieux.a], x))[0] : auSort(autresBetes, h)) : vraie;
    return e.phase === 'passer' ? { faire: 'passer', a: mieux.a, dit } : { faire: 'donner', i: mieux.i, a: mieux.a, dit };
  },
  partir(e, s, h) {
    if (e.fin || e.mort[s]) return [{ quoi: 'depart', qui: s }];
    const touche = e.offre && (e.offre.a === s || e.offre.de === s), evs: Evenement[] = [{ quoi: 'depart', qui: s }];
    if (touche) { e.pile.push(e.offre!.carte); e.offre = null; }
    evs.push(...tuer(e, s, h)); const f = finir(e); if (f.length) return [...evs, ...f];
    // celui qui venait de regarder n'a plus personne à qui la refiler : la carte retourne dans la pile
    if (e.phase === 'passer' && e.offre && !cibles(e, e.tour).length) { e.pile.push(e.offre.carte); return [...evs, ...commencer(e, e.tour, h)]; }
    return touche || e.tour === s ? [...evs, ...commencer(e, s, h)] : evs;
  },
  gagnants: e => e.fin,
};
