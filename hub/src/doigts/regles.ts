// Les règles de Cinq Doigts, sans affichage. Des dés menteurs : chacun a autant de dés que de doigts.
// Les 1 comptent pour toutes les faces, on annonce donc de 2 à 6.
export type Camp = 'joueur' | 'croupier';
export type Hasard = () => number;
export interface Annonce { nombre: number; face: number }

export const DOIGTS = 5;
export const FACES = [2, 3, 4, 5, 6];

export interface Etat {
  doigts: Record<Camp, number>;
  des: Record<Camp, number[]>;
  annonce: (Annonce & { de: Camp }) | null;
  tour: Camp;
  manche: number;
}

export type Evenement =
  | { quoi: 'lance'; premier: Camp }
  | { quoi: 'annonce'; de: Camp; annonce: Annonce; /** Il n'y croit pas lui-même. */ bluff: boolean }
  | { quoi: 'verdict'; de: Camp; exact: boolean; compte: number; annonce: Annonce; perdant: Camp | null; regagne: Camp | null }
  | { quoi: 'fin'; gagnant: Camp };

export const autre = (c: Camp): Camp => (c === 'joueur' ? 'croupier' : 'joueur');
export const compter = (des: readonly number[], face: number): number => des.filter(d => d === face || d === 1).length;
export const enJeu = (e: Etat): number => e.doigts.joueur + e.doigts.croupier;

export function nouvellePartie(h: Hasard, mesDoigts = DOIGTS): Etat {
  return { doigts: { joueur: mesDoigts, croupier: DOIGTS }, des: { joueur: [], croupier: [] }, annonce: null, tour: h() < 0.5 ? 'joueur' : 'croupier', manche: 0 };
}

export function lancer(e: Etat, h: Hasard): Evenement[] {
  const jet = (n: number): number[] => Array.from({ length: n }, () => 1 + Math.floor(h() * 6)).sort((a, b) => a - b);
  e.des = { joueur: jet(e.doigts.joueur), croupier: jet(e.doigts.croupier) }; e.annonce = null; e.manche++;
  return [{ quoi: 'lance', premier: e.tour }];
}

/** Plus de dés, ou autant de dés d'une face plus haute. */
export function monte(a: Annonce, avant: Annonce | null): boolean {
  return !avant || a.nombre > avant.nombre || (a.nombre === avant.nombre && a.face > avant.face);
}

export function refusAnnonce(e: Etat, a: Annonce): string | null {
  if (a.nombre < 1 || a.nombre > enJeu(e) || !FACES.includes(a.face)) return `Il n’y a que ${enJeu(e)} dés sur la table.`;
  return monte(a, e.annonce) ? null : 'Il faut monter : plus de dés, ou une face plus haute.';
}

export function annoncer(e: Etat, a: Annonce): Evenement[] {
  if (refusAnnonce(e, a)) throw new Error('annonce impossible');
  const de = e.tour, bluff = chance(a.nombre - compter(e.des[de], a.face), e.doigts[autre(de)]) < 0.4;
  e.annonce = { ...a, de }; e.tour = autre(de);
  return [{ quoi: 'annonce', de, annonce: a, bluff }];
}

/** « Menteur » : perd un doigt celui qui a tort. « Exact » : si le compte tombe juste, on en regagne un. */
export function contester(e: Etat, exact: boolean): Evenement[] {
  if (!e.annonce) throw new Error('rien à contester');
  const de = e.tour, { nombre, face } = e.annonce, compte = compter(e.des.joueur, face) + compter(e.des.croupier, face);
  let perdant: Camp | null = null, regagne: Camp | null = null;
  if (exact) { if (compte === nombre) { if (e.doigts[de] < DOIGTS) { e.doigts[de]++; regagne = de; } } else perdant = de; }
  else perdant = compte >= nombre ? de : autre(de);
  if (perdant) e.doigts[perdant]--;
  const evs: Evenement[] = [{ quoi: 'verdict', de, exact, compte, annonce: { nombre, face }, perdant, regagne }];
  e.tour = perdant ?? de;
  if (perdant && e.doigts[perdant] <= 0) evs.push({ quoi: 'fin', gagnant: autre(perdant) });
  return evs;
}

/** Chance qu'au moins `manque` dés parmi `n` cachés aident (une chance sur trois chacun). */
export function chance(manque: number, n: number, p = 1 / 3): number {
  let s = 0;
  for (let k = Math.max(0, manque); k <= n; k++) {
    let c = 1;
    for (let i = 0; i < k; i++) c = c * (n - i) / (i + 1);
    s += c * p ** k * (1 - p) ** (n - k);
  }
  return s;
}

// ---------- le croupier : il ne regarde que ses dés et ce que l'autre a dit
export type Choix = { faire: 'annoncer'; annonce: Annonce } | { faire: 'contester'; exact: boolean };

export function choisir(e: Etat, h: Hasard): Choix {
  const moi = e.tour, n = e.doigts[autre(moi)], mes = e.des[moi], a = e.annonce;
  // celui qui annonce une face en a souvent : on y croit un peu plus que le hasard
  const croire = (x: Annonce): number => chance(x.nombre - compter(mes, x.face), n, a && a.face === x.face ? 0.46 : 1 / 3);
  const options: { x: Annonce; p: number }[] = [];
  for (let nombre = a?.nombre ?? 1; nombre <= Math.min(enJeu(e), (a?.nombre ?? Math.ceil(enJeu(e) / 3)) + 2); nombre++) for (const face of FACES) {
    const x = { nombre, face };
    if (monte(x, a)) options.push({ x, p: croire(x) });
  }
  const juste = a ? croire(a) : 1;
  // une bonne annonce est crédible sans être trop basse ; parfois il pousse exprès
  const audace = h() < 0.22 ? 0.35 : 0.62;
  const bonne = options.filter(o => o.p >= audace).sort((u, w) => w.x.nombre - u.x.nombre || w.p - u.p)[0] ?? options.sort((u, w) => w.p - u.p)[0];
  if (a) {
    const pile = juste - croire({ nombre: a.nombre + 1, face: a.face });
    if (pile > 0.5 && e.doigts[moi] < DOIGTS && pile > 1 - juste) return { faire: 'contester', exact: true };
    if (!bonne || 1 - juste > bonne.p) return { faire: 'contester', exact: false };
  }
  return { faire: 'annoncer', annonce: bonne.x };
}
