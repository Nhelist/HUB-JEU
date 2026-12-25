// Les règles du duel, sans aucun affichage : le futur serveur en ligne pourra utiliser ce fichier tel quel.
export type Camp = 'joueur' | 'croupier';
export type Cartouche = 'vive' | 'blanche';
export type Objet = 'loupe' | 'cigarettes' | 'biere' | 'scie' | 'menottes' | 'telephone' | 'inverseur' | 'adrenaline' | 'pilules';
export type Hasard = () => number;

export const PLACES = 8;
export const OBJETS_BASE: Objet[] = ['loupe', 'cigarettes', 'biere', 'scie', 'menottes'];
export const OBJETS_DOUBLE: Objet[] = [...OBJETS_BASE, 'telephone', 'inverseur', 'adrenaline', 'pilules'];

/** Une cartouche garde son type d'origine : l'inverseur change `type`, jamais `origine`. */
interface Chargee { type: Cartouche; origine: Cartouche }

export interface Etat {
  manche: 1 | 2 | 3;
  double: boolean;
  viesMax: number;
  vies: Record<Camp, number>;
  /** Huit places chacun ; null = place vide. */
  objets: Record<Camp, (Objet | null)[]>;
  chargeur: Chargee[];
  recharges: number;
  tour: Camp;
  scie: boolean;
  /** Celui dont le prochain tour sautera. */
  menotte: Camp | null;
  /** Vient d'être libéré : on ne peut pas le menotter à nouveau avant qu'il ait joué. */
  libere: Camp | null;
  /** Ce que chacun sait des cartouches à venir, dans l'ordre du chargeur. */
  sait: Record<Camp, (Cartouche | null)[]>;
}

export type Evenement =
  | { quoi: 'recharge'; vives: number; blanches: number; recus: Record<Camp, { objet: Objet; place: number }[]> }
  | { quoi: 'tir'; de: Camp; sur: Camp; type: Cartouche; degats: number }
  | { quoi: 'tour'; a: Camp; saute: Camp | null }
  | { quoi: 'objet'; de: Camp; objet: Objet; place: number; vole: boolean; vu?: Cartouche; rang?: number; soin?: number }
  | { quoi: 'fin'; gagnant: Camp };

export const autre = (c: Camp): Camp => (c === 'joueur' ? 'croupier' : 'joueur');
const entier = (h: Hasard, min: number, max: number): number => min + Math.floor(h() * (max - min + 1));

export function nouvelleManche(manche: 1 | 2 | 3, double: boolean, h: Hasard): Etat {
  const viesMax = double ? entier(h, 2, 4) : [2, 4, 5][manche - 1];
  const vide = (): (Objet | null)[] => Array<Objet | null>(PLACES).fill(null);
  return {
    manche, double, viesMax, vies: { joueur: viesMax, croupier: viesMax }, objets: { joueur: vide(), croupier: vide() },
    chargeur: [], recharges: 0, tour: 'joueur', scie: false, menotte: null, libere: null, sait: { joueur: [], croupier: [] },
  };
}

export function recharger(e: Etat, h: Hasard): Evenement[] {
  let vives: number, blanches: number;
  if (e.manche === 1 && !e.double && e.recharges === 0) [vives, blanches] = [1, 2];
  else {
    const total = entier(h, 2, e.manche === 1 && !e.double ? 5 : PLACES);
    vives = Math.max(1, Math.floor((total + (e.manche === 1 && !e.double ? 1 : 0)) / 2)); blanches = total - vives;
  }
  const sac: Cartouche[] = [...Array<Cartouche>(vives).fill('vive'), ...Array<Cartouche>(blanches).fill('blanche')];
  for (let i = sac.length - 1; i > 0; i--) { const j = Math.floor(h() * (i + 1)); [sac[i], sac[j]] = [sac[j], sac[i]]; }
  e.chargeur = sac.map(type => ({ type, origine: type }));
  e.sait = { joueur: sac.map(() => null), croupier: sac.map(() => null) };
  // commencer est un avantage : tu l'as aux deux premières manches, ensuite on alterne
  e.tour = (e.manche === 3 || e.double) && e.recharges % 2 ? 'croupier' : 'joueur'; e.recharges++; e.scie = false; e.menotte = null; e.libere = null;

  const nombre = e.double ? entier(h, 2, 5) : [0, 2, 4][e.manche - 1], sorte = e.double ? OBJETS_DOUBLE : OBJETS_BASE;
  const recus: Record<Camp, { objet: Objet; place: number }[]> = { joueur: [], croupier: [] };
  for (const c of ['joueur', 'croupier'] as const) for (let i = 0; i < nombre; i++) {
    const place = e.objets[c].indexOf(null);
    if (place < 0) break;
    const objet = sorte[Math.floor(h() * sorte.length)];
    e.objets[c][place] = objet; recus[c].push({ objet, place });
  }
  return [{ quoi: 'recharge', vives, blanches, recus }];
}

function sortir(e: Etat): Chargee {
  e.sait.joueur.shift(); e.sait.croupier.shift();
  return e.chargeur.shift()!;
}

function blesser(e: Etat, c: Camp, n: number): Evenement[] {
  e.vies[c] = Math.max(0, e.vies[c] - n);
  return e.vies[c] === 0 ? [{ quoi: 'fin', gagnant: autre(c) }] : [];
}

function passer(e: Etat): Evenement[] {
  const suivant = autre(e.tour);
  if (e.menotte === suivant) {
    e.menotte = null; e.libere = suivant;
    return [{ quoi: 'tour', a: e.tour, saute: suivant }];
  }
  e.tour = suivant;
  if (e.libere === suivant) e.libere = null;
  return [{ quoi: 'tour', a: suivant, saute: null }];
}

/** Le tireur garde la main s'il se tire dessus à blanc. Chargeur vide : c'est à l'appelant de recharger. */
export function tirer(e: Etat, sur: Camp): Evenement[] {
  if (!e.chargeur.length) throw new Error('chargeur vide');
  const de = e.tour, { type } = sortir(e), degats = type === 'vive' ? (e.scie ? 2 : 1) : 0;
  e.scie = false;
  const suite: Evenement[] = [{ quoi: 'tir', de, sur, type, degats }];
  if (degats) suite.push(...blesser(e, sur, degats));
  if (suite.length > 1) return suite;
  if (type === 'vive' || sur !== de) suite.push(...passer(e));
  return suite;
}

/** Pourquoi un objet ne peut pas servir maintenant, ou null s'il peut. */
export function refus(e: Etat, objet: Objet): string | null {
  const lui = autre(e.tour);
  if (objet === 'menottes' && (e.menotte === lui || e.libere === lui)) return 'Ses poignets saignent encore.';
  if (objet === 'scie' && e.scie) return 'Le canon est déjà scié.';
  if (objet === 'adrenaline' && !e.objets[lui].some((o, i) => o && peutVoler(e, i))) return 'Il n’a rien à voler.';
  return null;
}

export function peutVoler(e: Etat, place: number): boolean {
  const o = e.objets[autre(e.tour)][place];
  return !!o && o !== 'adrenaline' && refus(e, o) === null;
}

/** Utilise l'objet posé en `place`. Pour l'adrénaline, `vol` est la place de l'objet à prendre en face. */
export function utiliser(e: Etat, place: number, h: Hasard, vol?: number): Evenement[] {
  const de = e.tour, objet = e.objets[de][place];
  if (!objet || refus(e, objet)) throw new Error('objet inutilisable');
  if (objet === 'adrenaline') {
    if (vol === undefined || !peutVoler(e, vol)) throw new Error('vol impossible');
    e.objets[de][place] = null;
    const pris = e.objets[autre(de)][vol]!;
    e.objets[autre(de)][vol] = null;
    return [{ quoi: 'objet', de, objet, place, vole: false }, ...appliquer(e, pris, vol, true, h)];
  }
  e.objets[de][place] = null;
  return appliquer(e, objet, place, false, h);
}

function appliquer(e: Etat, objet: Objet, place: number, vole: boolean, h: Hasard): Evenement[] {
  const de = e.tour, base = { quoi: 'objet' as const, de, objet, place, vole };
  switch (objet) {
    case 'loupe': {
      const vu = e.chargeur[0].type;
      e.sait[de][0] = vu;
      return [{ ...base, vu }];
    }
    case 'biere': return [{ ...base, vu: sortir(e).type }];
    case 'scie': e.scie = true; return [base];
    case 'menottes': e.menotte = autre(de); return [base];
    case 'inverseur': {
      const c = e.chargeur[0];
      c.type = c.type === 'vive' ? 'blanche' : 'vive';
      for (const k of ['joueur', 'croupier'] as const) if (e.sait[k][0]) e.sait[k][0] = c.type;
      return [base];
    }
    case 'telephone': {
      if (e.chargeur.length < 2) return [base];
      const rang = entier(h, 1, e.chargeur.length - 1), vu = e.chargeur[rang].type;
      e.sait[de][rang] = vu;
      return [{ ...base, vu, rang: rang + 1 }];
    }
    case 'cigarettes': return [{ ...base, soin: soigner(e, de, 1) }];
    case 'pilules':
      if (h() < 0.5) return [{ ...base, soin: soigner(e, de, 2) }];
      return [{ ...base, soin: -1 }, ...blesser(e, de, 1)];
    case 'adrenaline': return [base];
  }
}

function soigner(e: Etat, c: Camp, n: number): number {
  const avant = e.vies[c];
  e.vies[c] = Math.min(e.viesMax, avant + n);
  return e.vies[c] - avant;
}

// ---------- le croupier
/** Chances, de son point de vue, que la prochaine cartouche soit vive. Il ne triche pas : il compte, comme toi. */
export function chanceVive(e: Etat, c: Camp): number {
  const su = e.sait[c];
  if (su[0]) return su[0] === 'vive' ? 1 : 0;
  const reste = e.chargeur.filter((_, i) => !su[i]);
  const p = reste.filter(x => x.origine === 'vive').length / reste.length, premiere = e.chargeur[0];
  return premiere.type === premiere.origine ? p : 1 - p;
}

export type Choix = { faire: 'tirer'; sur: Camp } | { faire: 'utiliser'; place: number; vol?: number };

/** Il se laisse un peu faire au début : part de ses tirs où il ne compte pas les cartouches. */
const DISTRAIT = [0.35, 0.12, 0.12];

export function choisir(e: Etat, h: Hasard): Choix {
  const moi = e.tour, lui = autre(moi), p = chanceVive(e, moi), n = e.chargeur.length, sur = p === 0 || p === 1, manque = e.viesMax - e.vies[moi];
  const veut = (o: Objet): boolean => {
    if (refus(e, o)) return false;
    switch (o) {
      case 'cigarettes': return manque > 0;
      case 'pilules': return manque > 0 && e.vies[moi] > 1;
      case 'loupe': return !sur;
      case 'telephone': return n > 2 && !sur;
      case 'menottes': return n > 1;
      case 'inverseur': return p === 0 || (!sur && p < 0.35);
      case 'biere': return !sur && n > 1 && p >= 0.4 && p <= 0.6 && h() < 0.4;
      case 'scie': return p >= 0.7 && e.vies[lui] > 1;
      case 'adrenaline': return false;
    }
  };
  for (const o of ['cigarettes', 'loupe', 'pilules', 'telephone', 'inverseur', 'menottes', 'biere', 'scie'] as const) {
    if (!veut(o)) continue;
    const place = e.objets[moi].indexOf(o);
    if (place >= 0) return { faire: 'utiliser', place };
    const vol = e.objets[lui].indexOf(o), seringue = e.objets[moi].indexOf('adrenaline');
    if (vol >= 0 && seringue >= 0) return { faire: 'utiliser', place: seringue, vol };
  }
  if (!sur && !e.double && moi === 'croupier' && h() < DISTRAIT[e.manche - 1]) return { faire: 'tirer', sur: h() < 0.5 ? lui : moi };
  return { faire: 'tirer', sur: p > 0.5 || (p === 0.5 && h() < 0.5) ? lui : moi };
}
