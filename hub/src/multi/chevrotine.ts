// Chevrotine de 2 à 4 : le dernier qui a encore des dents gagne.
import { auSort, entier, estEntier, melanger, Refus, sieges, suivant, type Commun, type Hasard, type Regles } from './jeu.ts';
import { OBJETS_DOUBLE, type Cartouche, type Objet } from '../chevrotine/regles.ts';

export const CASES = 4;
interface Chargee { type: Cartouche; origine: Cartouche }
export interface Etat {
  n: number; viesMax: number; vies: number[]; objets: (Objet | null)[][];
  /** Caché aux joueurs : ils n'en voient que la longueur. */
  chargeur: Chargee[]; reste: number;
  tour: number; scie: boolean; menotte: boolean[]; libere: boolean[];
  sait: (Cartouche | null)[][]; fin: number[] | null;
}
export type Action = { faire: 'tirer'; sur: number } | { faire: 'utiliser'; place: number; cible?: number; vol?: number };
export type Evenement = Commun
  | { quoi: 'recharge'; vives: number; blanches: number; recus: { objet: Objet; place: number }[][] }
  | { quoi: 'tir'; de: number; sur: number; type: Cartouche; degats: number; vies: number }
  | { quoi: 'tour'; a: number; sautes: number[] }
  /** `a` : à qui était l'objet (différent de `de` s'il a été volé). */
  | { quoi: 'objet'; de: number; a: number; objet: Objet; place: number; cible?: number; vu?: Cartouche; rang?: number; soin?: number; vies?: number };

const vivants = (e: Etat): number[] => sieges(e.n).filter(s => e.vies[s] > 0);

function recharger(e: Etat, h: Hasard): Evenement {
  const total = entier(h, Math.max(3, e.n), 8), vives = Math.max(1, Math.floor(total / 2)), blanches = total - vives;
  e.chargeur = melanger([...Array<Cartouche>(vives).fill('vive'), ...Array<Cartouche>(blanches).fill('blanche')], h).map(type => ({ type, origine: type }));
  e.reste = total; e.sait = sieges(e.n).map(() => Array<null>(total).fill(null)); e.scie = false;
  const recus = sieges(e.n).map(s => {
    const r: { objet: Objet; place: number }[] = [];
    if (e.vies[s] > 0) for (let i = 0; i < (e.n === 2 ? 3 : 2); i++) {
      const place = e.objets[s].indexOf(null);
      if (place < 0) break;
      const objet = auSort(OBJETS_DOUBLE, h); e.objets[s][place] = objet; r.push({ objet, place });
    }
    return r;
  });
  return { quoi: 'recharge', vives, blanches, recus };
}
function sortir(e: Etat): Chargee { for (const l of e.sait) l.shift(); e.reste--; return e.chargeur.shift()!; }

/** Blesse, et dit qui meurt et si la partie s'arrête. */
function blesser(e: Etat, s: number, n: number): Evenement[] {
  e.vies[s] = Math.max(0, e.vies[s] - n);
  return e.vies[s] ? [] : mourir(e, s);
}
function mourir(e: Etat, s: number): Evenement[] {
  e.vies[s] = 0; e.objets[s] = Array<null>(CASES).fill(null); e.menotte[s] = e.libere[s] = false;
  const v = vivants(e);
  if (v.length <= 1) e.fin = v;
  return [{ quoi: 'mort', qui: s }, ...(e.fin ? [{ quoi: 'fin' as const, gagnants: v }] : [])];
}
function passer(e: Etat): Evenement[] {
  const sautes: number[] = [];
  let s = suivant(e.n, e.tour, x => e.vies[x] > 0);
  while (e.menotte[s] && sautes.length < e.n) { e.menotte[s] = false; e.libere[s] = true; sautes.push(s); s = suivant(e.n, s, x => e.vies[x] > 0); }
  e.tour = s; e.libere[s] = false;
  return [{ quoi: 'tour', a: s, sautes }];
}
/** Chargeur vide : on recharge avant de rendre la main. */
const suite = (e: Etat, evs: Evenement[], h: Hasard): Evenement[] => (!e.fin && !e.chargeur.length ? [...evs, recharger(e, h)] : evs);

export function refus(e: Etat, objet: Objet, cible?: number): string | null {
  const autres = vivants(e).filter(s => s !== e.tour);
  if (objet === 'menottes') {
    const libre = (s: number) => !e.menotte[s] && !e.libere[s];
    if (!autres.some(libre)) return 'Leurs poignets saignent encore.';
    if (cible !== undefined && !(autres.includes(cible) && libre(cible))) return 'Ses poignets saignent encore.';
  }
  if (objet === 'scie' && e.scie) return 'Le canon est déjà scié.';
  if (objet === 'adrenaline' && !autres.some(s => e.objets[s].some((_, i) => peutVoler(e, s, i)))) return 'Il n’y a rien à voler.';
  return null;
}
export function peutVoler(e: Etat, a: number, place: number): boolean {
  const o = e.objets[a]?.[place];
  return a !== e.tour && !!o && o !== 'adrenaline' && refus(e, o) === null;
}
function soigner(e: Etat, s: number, n: number): number { const avant = e.vies[s]; e.vies[s] = Math.min(e.viesMax, avant + n); return e.vies[s] - avant; }

function appliquer(e: Etat, objet: Objet, a: number, place: number, cible: number | undefined, h: Hasard): Evenement[] {
  const de = e.tour, base = { quoi: 'objet' as const, de, a, objet, place };
  switch (objet) {
    case 'loupe': { const vu = e.chargeur[0].type; e.sait[de][0] = vu; return [{ ...base, vu }]; }
    case 'biere': return [{ ...base, vu: sortir(e).type }];
    case 'scie': e.scie = true; return [base];
    case 'menottes': e.menotte[cible!] = true; return [{ ...base, cible }];
    case 'inverseur': { const c = e.chargeur[0]; c.type = c.type === 'vive' ? 'blanche' : 'vive'; for (const l of e.sait) if (l[0]) l[0] = c.type; return [base]; }
    case 'telephone': {
      if (e.chargeur.length < 2) return [base];
      const rang = entier(h, 1, e.chargeur.length - 1), vu = e.chargeur[rang].type; e.sait[de][rang] = vu;
      return [{ ...base, vu, rang: rang + 1 }];
    }
    case 'cigarettes': { const soin = soigner(e, de, 1); return [{ ...base, soin, vies: e.vies[de] }]; }
    case 'pilules': {
      if (h() < 0.5) { const soin = soigner(e, de, 2); return [{ ...base, soin, vies: e.vies[de] }]; }
      const m = blesser(e, de, 1);
      return [{ ...base, soin: -1, vies: e.vies[de] }, ...m, ...(m.length && !e.fin ? passer(e) : [])];
    }
    case 'adrenaline': return [base];
  }
}

function chanceVive(e: Etat, s: number): number {
  const su = e.sait[s];
  if (su[0]) return su[0] === 'vive' ? 1 : 0;
  const reste = e.chargeur.filter((_, i) => !su[i]), p = reste.filter(x => x.origine === 'vive').length / reste.length, un = e.chargeur[0];
  return un.type === un.origine ? p : 1 - p;
}

export const regles: Regles<Etat, Action, Evenement> = {
  nouvelle(n, h) {
    const viesMax = n === 2 ? 4 : 3, non = (): boolean[] => Array<boolean>(n).fill(false);
    const e: Etat = { n, viesMax, vies: Array<number>(n).fill(viesMax), objets: sieges(n).map(() => Array<Objet | null>(CASES).fill(null)), chargeur: [], reste: 0, tour: entier(h, 0, n - 1), scie: false, menotte: non(), libere: non(), sait: [], fin: null };
    return { e, evs: [recharger(e, h), { quoi: 'tour', a: e.tour, sautes: [] }] };
  },
  attend: e => (e.fin ? [] : [e.tour]),
  jouer(e, s, a, h) {
    if (e.fin || s !== e.tour) throw new Refus('Ce n’est pas ton tour.');
    if (a?.faire === 'tirer') {
      if (!estEntier(a.sur, 0, e.n - 1) || !e.vies[a.sur]) throw new Refus('Il est déjà mort.');
      const { type } = sortir(e), degats = type === 'vive' ? (e.scie ? 2 : 1) : 0, touche = degats ? blesser(e, a.sur, degats) : [];
      e.scie = false;
      const evs: Evenement[] = [{ quoi: 'tir', de: s, sur: a.sur, type, degats, vies: e.vies[a.sur] }, ...touche];
      if (!e.fin && (degats || a.sur !== s)) evs.push(...passer(e));
      return suite(e, evs, h);
    }
    if (a?.faire !== 'utiliser' || !estEntier(a.place, 0, CASES - 1)) throw new Refus('Coup inconnu.');
    const objet = e.objets[s][a.place];
    if (!objet) throw new Refus('Cette case est vide.');
    const vole = objet === 'adrenaline', cible = a.cible;
    if (vole) {
      if (!estEntier(cible, 0, e.n - 1) || !estEntier(a.vol, 0, CASES - 1) || !peutVoler(e, cible, a.vol)) throw new Refus('Tu ne peux pas voler ça.');
      const pris = e.objets[cible][a.vol]!;
      // des menottes volées vont à celui à qui on les prend, ou au premier qu'on peut attacher
      const attache = pris === 'menottes' ? [cible, ...vivants(e)].find(x => x !== s && refus(e, 'menottes', x) === null) : undefined;
      e.objets[s][a.place] = null; e.objets[cible][a.vol] = null;
      return suite(e, [{ quoi: 'objet', de: s, a: s, objet, place: a.place }, ...appliquer(e, pris, cible, a.vol, attache, h)], h);
    }
    if (objet === 'menottes' && !estEntier(cible, 0, e.n - 1)) throw new Refus('Choisis à qui les mettre.');
    const non = refus(e, objet, cible);
    if (non) throw new Refus(non);
    e.objets[s][a.place] = null;
    return suite(e, appliquer(e, objet, s, a.place, cible, h), h);
  },
  vue: (e, s) => ({ ...e, chargeur: [], sait: e.sait.map((l, i) => (i === s ? l : [])) }),
  voir: (ev, s) => (ev.quoi === 'objet' && ev.vu && ev.objet !== 'biere' && ev.de !== s ? { ...ev, vu: undefined } : ev),
  auto(e, s, h) {
    const p = chanceVive(e, s), sur = p === 0 || p === 1, n = e.chargeur.length, manque = e.viesMax - e.vies[s], autres = vivants(e).filter(x => x !== s);
    // il vise plutôt celui qui a le plus de dents, parfois n'importe qui
    const proie = h() < 0.35 ? auSort(autres, h) : autres.reduce((a, b) => (e.vies[b] + h() * 0.5 > e.vies[a] + h() * 0.5 ? b : a));
    const veut = (o: Objet): boolean => {
      if (refus(e, o)) return false;
      switch (o) {
        case 'cigarettes': return manque > 0;
        case 'pilules': return manque > 0 && e.vies[s] > 1;
        case 'loupe': return !sur;
        case 'telephone': return n > 2 && !sur;
        case 'menottes': return n > 1;
        case 'inverseur': return p === 0 || (!sur && p < 0.35);
        case 'biere': return !sur && n > 1 && p >= 0.4 && p <= 0.6 && h() < 0.4;
        case 'scie': return p >= 0.7 && e.vies[proie] > 1;
        case 'adrenaline': return false;
      }
    };
    const attacher = autres.filter(x => refus(e, 'menottes', x) === null);
    for (const o of ['cigarettes', 'loupe', 'pilules', 'telephone', 'inverseur', 'menottes', 'biere', 'scie'] as const) {
      if (!veut(o)) continue;
      const place = e.objets[s].indexOf(o), seringue = e.objets[s].indexOf('adrenaline');
      if (place >= 0) return { faire: 'utiliser', place, ...(o === 'menottes' ? { cible: attacher.includes(suivant(e.n, s, x => e.vies[x] > 0)) ? suivant(e.n, s, x => e.vies[x] > 0) : auSort(attacher, h) } : {}) };
      const de = seringue < 0 ? undefined : autres.find(x => e.objets[x].includes(o));
      if (de !== undefined) return { faire: 'utiliser', place: seringue, cible: de, vol: e.objets[de].indexOf(o) };
    }
    return { faire: 'tirer', sur: p > 0.5 || (p === 0.5 && h() < 0.5) ? proie : s };
  },
  partir(e, s, h) {
    if (e.fin || !e.vies[s]) return [{ quoi: 'depart', qui: s }];
    const evs: Evenement[] = [{ quoi: 'depart', qui: s }, ...mourir(e, s)];
    if (!e.fin && e.tour === s) { e.scie = false; evs.push(...passer(e)); }
    return suite(e, evs, h);
  },
  gagnants: e => e.fin,
};
