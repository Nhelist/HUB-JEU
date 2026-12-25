// Les règles de La Saignée, sans affichage. Un vingt-et-un à onze cartes : de 1 à 11, une seule de chaque.
export type Camp = 'joueur' | 'croupier';
export type Instrument = 'pince' | 'crochet' | 'garrot' | 'entaille' | 'miroir' | 'aiguille' | 'petitPoids' | 'grosPoids';
export type Hasard = () => number;

export const INSTRUMENTS: Instrument[] = ['pince', 'crochet', 'garrot', 'entaille', 'miroir', 'aiguille', 'petitPoids', 'grosPoids'];
export const MAX_INSTRUMENTS = 4;
export const SANG = 10;
const ENJEU_MAX = 4;

export interface Etat {
  sang: Record<Camp, number>;
  sangMax: Record<Camp, number>;
  donne: number;
  enjeu: number;
  cible: 17 | 21 | 24;
  /** Haut du paquet = fin du tableau. */
  paquet: number[];
  /** La première carte de chacun est cachée à l'autre. */
  mains: Record<Camp, number[]>;
  instruments: Record<Camp, Instrument[]>;
  /** Verres en plus ou en moins si ce camp perd la donne. */
  poids: Record<Camp, number>;
  /** A vu la carte cachée d'en face. */
  voit: Record<Camp, boolean>;
  tour: Camp;
  /** Nombre de « je reste » d'affilée : à deux, on retourne les cartes. */
  restes: number;
}

export type Evenement =
  | { quoi: 'donne'; enjeu: number; recus: Record<Camp, Instrument[]> }
  | { quoi: 'carte'; a: Camp; carte: number; choisie: boolean }
  | { quoi: 'instrument'; de: Camp; instrument: Instrument; rang: number; carte?: number }
  | { quoi: 'trouve'; a: Camp; instrument: Instrument }
  | { quoi: 'reste'; de: Camp }
  | { quoi: 'tour'; a: Camp }
  | { quoi: 'verdict'; totaux: Record<Camp, number>; perdant: Camp | null; verres: number }
  | { quoi: 'fin'; gagnant: Camp };

export const autre = (c: Camp): Camp => (c === 'joueur' ? 'croupier' : 'joueur');
export const total = (main: readonly number[]): number => main.reduce((a, b) => a + b, 0);

export function nouvellePartie(victoires: number): Etat {
  const lui = Math.min(16, SANG + 2 * victoires);
  return {
    sang: { joueur: SANG, croupier: lui }, sangMax: { joueur: SANG, croupier: lui }, donne: 0, enjeu: 0, cible: 21, paquet: [], mains: { joueur: [], croupier: [] },
    instruments: { joueur: [], croupier: [] }, poids: { joueur: 0, croupier: 0 }, voit: { joueur: false, croupier: false }, tour: 'joueur', restes: 0,
  };
}

const auSort = (h: Hasard): Instrument => INSTRUMENTS[Math.floor(h() * INSTRUMENTS.length)];

export function donner(e: Etat, h: Hasard): Evenement[] {
  e.donne++; e.enjeu = Math.min(ENJEU_MAX, Math.ceil(e.donne / 2)); e.cible = 21; e.restes = 0;
  e.poids = { joueur: 0, croupier: 0 }; e.voit = { joueur: false, croupier: false }; e.tour = e.donne % 2 ? 'joueur' : 'croupier';
  const p = Array.from({ length: 11 }, (_, i) => i + 1);
  for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(h() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  e.mains = { joueur: [p.pop()!, p.pop()!], croupier: [p.pop()!, p.pop()!] }; e.paquet = p;
  const recus: Record<Camp, Instrument[]> = { joueur: [], croupier: [] };
  for (const c of ['joueur', 'croupier'] as const) for (let i = 0; i < (e.donne === 1 ? 2 : 1) && e.instruments[c].length < MAX_INSTRUMENTS; i++) {
    const x = auSort(h); e.instruments[c].push(x); recus[c].push(x);
  }
  return [{ quoi: 'donne', enjeu: e.enjeu, recus }];
}

function passer(e: Etat): Evenement { e.tour = autre(e.tour); return { quoi: 'tour', a: e.tour }; }

/** Pourquoi on ne peut plus tirer, ou null. */
export function refusTirer(e: Etat): string | null {
  if (!e.paquet.length) return 'Le paquet est vide.';
  return total(e.mains[e.tour]) >= e.cible ? 'Tu as déjà assez.' : null;
}

export function tirerCarte(e: Etat, h: Hasard): Evenement[] {
  if (refusTirer(e)) throw new Error('tirage impossible');
  const c = e.tour, carte = e.paquet.pop()!, evs: Evenement[] = [{ quoi: 'carte', a: c, carte, choisie: false }];
  e.mains[c].push(carte); e.restes = 0;
  if (e.instruments[c].length < MAX_INSTRUMENTS && h() < 0.35) { const x = auSort(h); e.instruments[c].push(x); evs.push({ quoi: 'trouve', a: c, instrument: x }); }
  return [...evs, passer(e)];
}

export function rester(e: Etat): Evenement[] {
  const evs: Evenement[] = [{ quoi: 'reste', de: e.tour }];
  if (++e.restes < 2) return [...evs, passer(e)];
  const t = { joueur: total(e.mains.joueur), croupier: total(e.mains.croupier) }, perdant = juger(t.joueur, t.croupier, e.cible);
  const verres = perdant ? Math.min(e.sang[perdant], Math.max(0, e.enjeu + e.poids[perdant])) : 0;
  if (perdant) e.sang[perdant] -= verres;
  evs.push({ quoi: 'verdict', totaux: t, perdant, verres });
  if (perdant && e.sang[perdant] <= 0) evs.push({ quoi: 'fin', gagnant: autre(perdant) });
  return evs;
}

/** Le plus près de la cible sans la dépasser gagne ; si les deux dépassent, le moins loin. */
export function juger(joueur: number, croupier: number, cible: number): Camp | null {
  if (joueur === croupier) return null;
  const a = joueur <= cible, b = croupier <= cible;
  if (a !== b) return a ? 'croupier' : 'joueur';
  return (a ? joueur > croupier : joueur < croupier) ? 'croupier' : 'joueur';
}

export function refusInstrument(e: Etat, x: Instrument): string | null {
  const moi = e.mains[e.tour], lui = e.mains[autre(e.tour)];
  switch (x) {
    case 'pince': return moi.length < 2 ? 'Tu n’as que ta carte cachée.' : null;
    case 'crochet': return lui.length < 2 ? 'Il n’a que sa carte cachée.' : null;
    case 'miroir': return e.voit[e.tour] ? 'Tu la connais déjà.' : null;
    case 'aiguille': return e.paquet.length ? null : 'Le paquet est vide.';
    case 'petitPoids': return e.cible === 17 ? 'La balance est déjà sur 17.' : null;
    case 'grosPoids': return e.cible === 24 ? 'La balance est déjà sur 24.' : null;
    default: return null;
  }
}

/** Se servir d'un instrument ne fait pas passer le tour, mais l'autre pourra répondre. */
export function employer(e: Etat, rang: number, h: Hasard): Evenement[] {
  const de = e.tour, lui = autre(de), x = e.instruments[de][rang];
  if (!x || refusInstrument(e, x)) throw new Error('instrument inutilisable');
  e.instruments[de].splice(rang, 1); e.restes = 0;
  const ev: Extract<Evenement, { quoi: 'instrument' }> = { quoi: 'instrument', de, instrument: x, rang }, evs: Evenement[] = [ev];
  const rendre = (c: Camp): void => { ev.carte = e.mains[c].pop()!; e.paquet.splice(Math.floor(h() * (e.paquet.length + 1)), 0, ev.carte); };
  switch (x) {
    case 'pince': rendre(de); break;
    case 'crochet': rendre(lui); break;
    case 'garrot': e.poids[de]--; break;
    case 'entaille': e.poids[lui]++; break;
    case 'miroir': e.voit[de] = true; ev.carte = e.mains[lui][0]; break;
    case 'petitPoids': e.cible = 17; break;
    case 'grosPoids': e.cible = 24; break;
    case 'aiguille': {                                             // la meilleure carte encore dans le paquet
      const manque = e.cible - total(e.mains[de]), bonnes = e.paquet.filter(c => c <= manque), carte = bonnes.length ? Math.max(...bonnes) : Math.min(...e.paquet);
      e.paquet.splice(e.paquet.indexOf(carte), 1); e.mains[de].push(carte);
      evs.push({ quoi: 'carte', a: de, carte, choisie: true });
    }
  }
  return evs;
}

// ---------- le croupier : il ne regarde que ce qu'il a le droit de voir
export type Choix = { faire: 'tirer' } | { faire: 'rester' } | { faire: 'employer'; rang: number };

export function choisir(e: Etat, h: Hasard): Choix {
  const moi = e.tour, lui = autre(moi), t = total(e.mains[moi]);
  const inconnues = Array.from({ length: 11 }, (_, i) => i + 1).filter(c => !e.mains[moi].includes(c) && !e.mains[lui].slice(1).includes(c));
  const cachees = e.voit[moi] ? [e.mains[lui][0]] : inconnues, visible = total(e.mains[lui].slice(1));
  /** Chance d'être devant si on retournait les cartes maintenant. */
  const devant = (mien: number, cible: number, sonVisible = visible): number => cachees.reduce((s, c) => { const p = juger(mien, sonVisible + c, cible); return s + (p === 'croupier' ? 1 : p === null ? 0.5 : 0); }, 0) / cachees.length;
  const p = devant(t, e.cible), dans = e.voit[moi] ? inconnues.filter(c => c !== e.mains[lui][0]) : inconnues;
  const apres = dans.length ? dans.reduce((s, c) => s + devant(t + c, e.cible), 0) / dans.length : 0;
  const a = (x: Instrument): number => (e.instruments[moi].includes(x) && !refusInstrument(e, x) ? e.instruments[moi].indexOf(x) : -1);
  const options: [Instrument, boolean][] = [
    ['pince', t > e.cible && devant(t - e.mains[moi].at(-1)!, e.cible) > p + 0.15],
    ['petitPoids', devant(t, 17) > p + 0.3], ['grosPoids', devant(t, 24) > p + 0.3],
    ['aiguille', t < e.cible - 1 && p < 0.6 && dans.some(c => c <= e.cible - t)],
    ['crochet', p < 0.4 && e.mains[lui].length > 1 && devant(t, e.cible, visible - e.mains[lui].at(-1)!) > p + 0.3],
    ['miroir', p > 0.3 && p < 0.7 && h() < 0.6], ['entaille', p > 0.75], ['garrot', p < 0.3 && e.sang[moi] <= 6],
  ];
  for (const [x, utile] of options) { const rang = a(x); if (utile && rang >= 0) return { faire: 'employer', rang }; }
  if (!refusTirer(e) && apres > p) return { faire: 'tirer' };
  return { faire: 'rester' };
}
