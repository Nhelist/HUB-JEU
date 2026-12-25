// La Saignée de 2 à 4 : à chaque donne, celui qui finit le plus loin de la cible donne son sang.
import { auSort, estEntier, melanger, Refus, sieges, suivant, type Commun, type Hasard, type Regles } from './jeu.ts';
import { INSTRUMENTS, total, type Instrument } from '../saignee/regles.ts';

export const MAX_INSTRUMENTS = 3;
const ENJEU_MAX = 4;
/** Sang de départ selon le nombre de joueurs. */
const SANG: Record<number, number> = { 2: 8, 3: 6, 4: 5 };
/** À qui sert l'instrument : à soi, contre quelqu'un, ou pour toute la table. */
export const VISE: Instrument[] = ['crochet', 'entaille', 'miroir'];

export interface Etat {
  n: number; sang: number[]; sangMax: number; donne: number; enjeu: number; cible: 17 | 21 | 24;
  /** Vide pour les joueurs ; `reste` dit combien il en reste. */
  paquet: number[]; reste: number;
  /** La première carte de chacun est cachée aux autres : ils y voient 0. */
  mains: number[][]; instruments: Instrument[][]; poids: number[];
  /** voit[a][b] : `a` connaît la carte cachée de `b`. */
  voit: boolean[][]; tour: number; restes: number; fin: number[] | null;
}
export type Action = { faire: 'tirer' } | { faire: 'rester' } | { faire: 'employer'; rang: number; cible?: number };
export type Evenement = Commun
  | { quoi: 'donne'; donne: number; enjeu: number; recus: Instrument[][] }
  /** `carte` vaut 0 quand on n'a pas le droit de la voir. */
  | { quoi: 'carte'; a: number; carte: number; cachee: boolean; choisie: boolean }
  | { quoi: 'trouve'; a: number; instrument: Instrument }
  | { quoi: 'instrument'; de: number; instrument: Instrument; rang: number; cible?: number; carte?: number }
  | { quoi: 'reste'; de: number }
  | { quoi: 'tour'; a: number }
  | { quoi: 'verdict'; mains: number[][]; totaux: number[]; perdants: number[]; verres: number[]; sang: number[] };

const vivant = (e: Etat) => (s: number): boolean => e.sang[s] > 0;
const vivants = (e: Etat): number[] => sieges(e.n).filter(vivant(e));
/** Plus c'est grand, plus on est mal : dépasser est toujours pire que rester en dessous. */
export const mal = (t: number, cible: number): number => (t <= cible ? cible - t : 100 + t - cible);

function donner(e: Etat, h: Hasard): Evenement[] {
  e.donne++; e.enjeu = Math.min(ENJEU_MAX, Math.ceil(e.donne / 2)); e.cible = 21; e.restes = 0;
  e.poids = Array<number>(e.n).fill(0); e.voit = sieges(e.n).map(() => Array<boolean>(e.n).fill(false));
  const onze = Array.from({ length: 11 }, (_, i) => i + 1);
  e.paquet = melanger(e.n > 2 ? [...onze, ...onze] : onze, h);
  e.tour = suivant(e.n, (e.donne - 2 + e.n) % e.n, vivant(e));
  const recus = sieges(e.n).map(s => { const r: Instrument[] = []; for (let i = 0; i < (e.donne === 1 ? 2 : 1) && vivant(e)(s) && e.instruments[s].length < MAX_INSTRUMENTS; i++) { const x = auSort(INSTRUMENTS, h); e.instruments[s].push(x); r.push(x); } return r; });
  const evs: Evenement[] = [{ quoi: 'donne', donne: e.donne, enjeu: e.enjeu, recus }];
  e.mains = sieges(e.n).map(() => []);
  for (const cachee of [true, false]) for (const s of vivants(e)) { const carte = e.paquet.pop()!; e.mains[s].push(carte); evs.push({ quoi: 'carte', a: s, carte, cachee, choisie: false }); }
  e.reste = e.paquet.length;
  return [...evs, { quoi: 'tour', a: e.tour }];
}
function passer(e: Etat): Evenement { e.tour = suivant(e.n, e.tour, vivant(e)); return { quoi: 'tour', a: e.tour }; }
function finir(e: Etat): Evenement[] {
  const v = vivants(e);
  if (v.length > 1) return [];
  e.fin = v; return [{ quoi: 'fin', gagnants: v }];
}

function juger(e: Etat, h: Hasard): Evenement[] {
  const v = vivants(e), totaux = e.mains.map(total), rangs = v.map(s => mal(totaux[s], e.cible)), pire = Math.max(...rangs), tous = rangs.every(r => r === pire);
  const perdants = tous ? [] : v.filter((_, i) => rangs[i] === pire), verres = Array<number>(e.n).fill(0);
  for (const s of perdants) { verres[s] = Math.min(e.sang[s], Math.max(0, e.enjeu + e.poids[s])); e.sang[s] -= verres[s]; }
  const evs: Evenement[] = [{ quoi: 'verdict', mains: e.mains, totaux, perdants, verres, sang: [...e.sang] }];
  for (const s of perdants) if (!e.sang[s]) { e.instruments[s] = []; evs.push({ quoi: 'mort', qui: s }); }
  const f = finir(e);
  return [...evs, ...(f.length ? f : donner(e, h))];
}

export function refusTirer(e: Etat): string | null {
  if (!e.reste) return 'Le paquet est vide.';
  return total(e.mains[e.tour]) >= e.cible ? 'Tu as déjà assez.' : null;
}
export function refusInstrument(e: Etat, x: Instrument, cible?: number): string | null {
  const moi = e.tour, vises = cible === undefined ? vivants(e).filter(s => s !== moi) : [cible];
  switch (x) {
    case 'pince': return e.mains[moi].length < 2 ? 'Tu n’as que ta carte cachée.' : null;
    case 'crochet': return vises.every(s => e.mains[s].length < 2) ? 'Il n’a que sa carte cachée.' : null;
    case 'miroir': return vises.every(s => e.voit[moi][s]) ? 'Tu la connais déjà.' : null;
    case 'aiguille': return e.reste ? null : 'Le paquet est vide.';
    case 'petitPoids': return e.cible === 17 ? 'La balance est déjà sur 17.' : null;
    case 'grosPoids': return e.cible === 24 ? 'La balance est déjà sur 24.' : null;
    default: return null;
  }
}

function employer(e: Etat, rang: number, cible: number, h: Hasard): Evenement[] {
  const de = e.tour, x = e.instruments[de][rang];
  e.instruments[de].splice(rang, 1); e.restes = 0;
  const ev: Extract<Evenement, { quoi: 'instrument' }> = { quoi: 'instrument', de, instrument: x, rang, ...(VISE.includes(x) ? { cible } : {}) }, evs: Evenement[] = [ev];
  const rendre = (s: number): void => { ev.carte = e.mains[s].pop()!; e.paquet.splice(Math.floor(h() * (e.paquet.length + 1)), 0, ev.carte); };
  switch (x) {
    case 'pince': rendre(de); break;
    case 'crochet': rendre(cible); break;
    case 'garrot': e.poids[de]--; break;
    case 'entaille': e.poids[cible]++; break;
    case 'miroir': e.voit[de][cible] = true; ev.carte = e.mains[cible][0]; break;
    case 'petitPoids': e.cible = 17; break;
    case 'grosPoids': e.cible = 24; break;
    case 'aiguille': {
      const manque = e.cible - total(e.mains[de]), bonnes = e.paquet.filter(c => c <= manque), carte = bonnes.length ? Math.max(...bonnes) : Math.min(...e.paquet);
      e.paquet.splice(e.paquet.indexOf(carte), 1); e.mains[de].push(carte);
      evs.push({ quoi: 'carte', a: de, carte, cachee: false, choisie: true });
    }
  }
  e.reste = e.paquet.length;
  return evs;
}

export const regles: Regles<Etat, Action, Evenement> = {
  nouvelle(n, h) {
    const e: Etat = { n, sang: Array<number>(n).fill(SANG[n]), sangMax: SANG[n], donne: 0, enjeu: 0, cible: 21, paquet: [], reste: 0, mains: [], instruments: sieges(n).map(() => []), poids: [], voit: [], tour: 0, restes: 0, fin: null };
    return { e, evs: donner(e, h) };
  },
  attend: e => (e.fin ? [] : [e.tour]),
  jouer(e, s, a, h) {
    if (e.fin || s !== e.tour) throw new Refus('Ce n’est pas ton tour.');
    switch (a?.faire) {
      case 'tirer': {
        const non = refusTirer(e);
        if (non) throw new Refus(non);
        const carte = e.paquet.pop()!, evs: Evenement[] = [{ quoi: 'carte', a: s, carte, cachee: false, choisie: false }];
        e.mains[s].push(carte); e.reste--; e.restes = 0;
        if (e.instruments[s].length < MAX_INSTRUMENTS && h() < 0.3) { const x = auSort(INSTRUMENTS, h); e.instruments[s].push(x); evs.push({ quoi: 'trouve', a: s, instrument: x }); }
        return [...evs, passer(e)];
      }
      case 'rester':
        return [{ quoi: 'reste', de: s }, ...(++e.restes < vivants(e).length ? [passer(e)] : juger(e, h))];
      case 'employer': {
        const x = estEntier(a.rang, 0, MAX_INSTRUMENTS - 1) ? e.instruments[s][a.rang] : undefined;
        if (!x) throw new Refus('Tu n’as pas cet instrument.');
        const vise = VISE.includes(x);
        if (vise && !(estEntier(a.cible, 0, e.n - 1) && a.cible !== s && vivant(e)(a.cible))) throw new Refus('Choisis sur qui.');
        const non = refusInstrument(e, x, vise ? a.cible : undefined);
        if (non) throw new Refus(non);
        return employer(e, a.rang, vise ? a.cible! : s, h);
      }
      default: throw new Refus('Coup inconnu.');
    }
  },
  vue: (e, s) => ({ ...e, paquet: [], mains: e.mains.map((m, i) => (i === s || e.voit[s]?.[i] ? m : m.map((c, k) => (k ? c : 0)))) }),
  voir(ev, s) {
    if (ev.quoi === 'carte' && ev.cachee && ev.a !== s) return { ...ev, carte: 0 };
    if (ev.quoi === 'instrument' && ev.instrument === 'miroir' && ev.de !== s) return { ...ev, carte: undefined };
    return ev;
  },
  auto(e, s, h) {
    const t = total(e.mains[s]), autres = vivants(e).filter(x => x !== s), copies = e.n > 2 ? 2 : 1;
    const vus = [...e.mains[s], ...autres.flatMap(x => (e.voit[s][x] ? e.mains[x] : e.mains[x].slice(1)))];
    const dedans = Array.from({ length: 11 }, (_, i) => i + 1).flatMap(c => Array<number>(Math.max(0, copies - vus.filter(x => x === c).length)).fill(c));
    const pioche = (): number => auSort(dedans, h);
    /** Chance de ne pas finir dernier, en imaginant les cartes cachées. */
    const devant = (mien: number, cible: number): number => {
      let bon = 0; const N = 60;
      for (let i = 0; i < N; i++) { const m = mal(mien, cible), leurs = autres.map(x => mal(e.voit[s][x] ? total(e.mains[x]) : total(e.mains[x].slice(1)) + pioche(), cible)); if (m < Math.max(...leurs)) bon++; else if (leurs.every(l => l === m)) bon += 0.5; }
      return bon / N;
    };
    const p = devant(t, e.cible), a = (x: Instrument): number => (refusInstrument(e, x) ? -1 : e.instruments[s].indexOf(x));
    const cache = autres.find(x => !e.voit[s][x]), fort = autres.filter(x => e.mains[x].length > 1).sort((x, y) => mal(total(e.mains[x].slice(1)) + 6, e.cible) - mal(total(e.mains[y].slice(1)) + 6, e.cible))[0];
    const faible = [...autres].sort((x, y) => e.sang[x] - e.sang[y])[0];
    const options: [Instrument, boolean, number?][] = [
      ['pince', t > e.cible && t - e.mains[s].at(-1)! <= e.cible], ['petitPoids', devant(t, 17) > p + 0.3], ['grosPoids', devant(t, 24) > p + 0.3],
      ['aiguille', t < e.cible - 1 && p < 0.7 && dedans.some(c => c <= e.cible - t)], ['crochet', p < 0.4 && fort !== undefined, fort],
      ['miroir', p > 0.3 && p < 0.8 && cache !== undefined && h() < 0.5, cache], ['entaille', p > 0.8, faible], ['garrot', p < 0.35],
    ];
    for (const [x, utile, cible] of options) { const rang = a(x); if (utile && rang >= 0) return { faire: 'employer', rang, ...(cible === undefined ? {} : { cible }) }; }
    if (!refusTirer(e) && dedans.length) { let apres = 0; for (const c of dedans) apres += t + c <= e.cible ? 1 : 0; if (e.cible - t >= 8 || (apres / dedans.length > 0.45 && p < 0.75)) return { faire: 'tirer' }; }
    return { faire: 'rester' };
  },
  partir(e, s, h) {
    if (e.fin || !e.sang[s]) return [{ quoi: 'depart', qui: s }];
    e.sang[s] = 0; e.instruments[s] = []; e.mains[s] = [];
    const evs: Evenement[] = [{ quoi: 'depart', qui: s }, { quoi: 'mort', qui: s }], f = finir(e);
    if (f.length) return [...evs, ...f];
    if (e.restes >= vivants(e).length) return [...evs, ...juger(e, h)];
    return e.tour === s ? [...evs, passer(e)] : evs;
  },
  gagnants: e => e.fin,
};
