// Les règles du Standard : qui appelle, ce qu'il demande, et s'il faut le passer ou couper. Aucune image ici.
export type Alea = () => number;
export const LIGNES = 20;
/** La ligne qu'on ne passe jamais. */
export const MAUDITE = 13;
export const ERREURS_MAX = 3;

/** Pourquoi il fallait couper. */
export type Piege = 'treize' | 'mort' | 'versMort' | 'soi' | 'nom';
export interface Appel {
  de: number; texte: string;
  /** La prise où il faut le brancher, ou null s'il faut couper. */
  juste: number | null; piege: Piege | null;
  /** Secondes avant qu'il se lasse. */
  patience: number;
}
export type Faute = 'mauvaise' | 'coupe' | 'attente' | Piege;
export interface Etat {
  nuit: number; morts: number[]; passes: number; objectif: number; erreurs: number;
  actifs: Appel[]; prochain: number; fin: 'aube' | 'pris' | null;
  /** À partir de cet appel, chaque numéro est décalé d'un cran (0 : jamais). */
  decalage: number; nom: string;
}
export type Suite = { quoi: 'sonne'; appel: Appel } | { quoi: 'raccroche'; appel: Appel };

/** Ce qui est tapé sur la feuille. `{x}` est le nom du joueur. */
export const CONSIGNES = {
  base: 'Branche le numéro demandé. Coupe si :',
  treize: `on demande le ${MAUDITE} ;`,
  mort: 'une ligne barrée appelle, ou est demandée ;',
  soi: 'quelqu’un demande sa propre ligne ;',
  nom: 'la voix t’appelle « {x} ».',
  decalage: 'Après minuit : un cran plus loin (7 devient 8).',
} as const;
export type Consigne = keyof typeof CONSIGNES;
const DEPUIS: [Consigne, number][] = [['base', 1], ['treize', 1], ['mort', 2], ['soi', 3], ['nom', 4], ['decalage', 5]];
export const consignes = (nuit: number): Consigne[] => DEPUIS.filter(([, n]) => nuit >= n).map(([c]) => c);

const tirer = <T>(l: readonly T[], alea: Alea): T => l[Math.floor(alea() * l.length)];
const SIMPLES = [
  'Le {n}, s’il vous plaît.', 'Passez-moi le {n}. Vite.', 'Le {n}. C’est pour ma fille.', 'Je voudrais le {n}. Il ne répond plus depuis hier.',
  'Essayez encore le {n}.', 'Le {n}. Parlez moins fort.', 'Il y a de l’eau partout. Le {n}, je vous en prie.', 'Le {n}. Dites que c’est moi.',
  'On m’a dit de demander le {n}.', 'Allô ? Le {n}. Je n’ai plus de lumière.', 'Le {n}. Ne lui dites pas d’où j’appelle.', 'Réveillez le {n}.',
];
const HESITANTS = ['Le {m}… non. Le {n}.', 'Pas le {m}, surtout pas. Le {n}.', 'J’ai déjà eu le {m}. Maintenant, le {n}.', 'Le {n}. Pas le {m}, le {n}.'];
const NOMMES = ['Bonsoir, {x}. Le {n}.', 'Le {n}, {x}. Je te vois hésiter.', 'Tu as froid, {x} ? Passe-moi le {n}.', '{x}. Le {n}.'];

export const patience = (nuit: number): number => Math.max(8, 15 - 1.2 * (nuit - 1));

export function nouvelleNuit(nuit: number, nom: string, alea: Alea): Etat {
  const morts: number[] = [];
  while (nuit >= 2 && morts.length < Math.min(5, 1 + nuit)) { const n = 1 + Math.floor(alea() * LIGNES); if (n !== MAUDITE && n !== LIGNES && !morts.includes(n)) morts.push(n); }
  const objectif = 8 + 2 * Math.min(nuit, 5);
  return { nuit, morts, passes: 0, objectif, erreurs: 0, actifs: [], prochain: 1.5, fin: null, decalage: nuit >= 5 ? Math.floor(objectif / 2) : 0, nom: nom || 'veilleur' };
}
export const decale = (e: Etat): boolean => e.decalage > 0 && e.passes >= e.decalage;

/** Invente un appel. Environ deux sur cinq sont des pièges. */
export function inventer(e: Etat, alea: Alea): Appel {
  const pris = new Set(e.actifs.map(x => x.de)), regles = consignes(e.nuit);
  const vivante = (sauf: number[]): number => { for (;;) { const n = 1 + Math.floor(alea() * LIGNES); if (n !== MAUDITE && !e.morts.includes(n) && !pris.has(n) && !sauf.includes(n)) return n; } };
  const pieges: Piege[] = ['treize', ...(regles.includes('mort') ? ['mort', 'versMort'] as const : []), ...(regles.includes('soi') ? ['soi'] as const : []), ...(regles.includes('nom') ? ['nom'] as const : [])];
  const piege = alea() < 0.24 + 0.04 * Math.min(4, e.nuit) ? tirer(pieges, alea) : null, mortesLibres = e.morts.filter(n => !pris.has(n));
  let de = vivante([]);
  // quand les lignes glissent, la prise d'à côté doit rester permise : ni le 13, ni une ligne morte, ni l'appelant
  const glissantes = e.decalage ? [MAUDITE, de, ...e.morts].map(n => n - 1) : [];
  let vers = vivante([de, LIGNES, ...glissantes]);
  if (piege === 'treize') vers = MAUDITE;
  if (piege === 'mort') { if (mortesLibres.length) de = tirer(mortesLibres, alea); else vers = MAUDITE; }
  if (piege === 'versMort') vers = tirer(e.morts, alea);
  if (piege === 'soi') vers = de;
  const modele = piege === 'nom' ? tirer(NOMMES, alea) : e.nuit > 1 && alea() < 0.28 ? tirer(HESITANTS, alea) : tirer(SIMPLES, alea);
  const autre = vivante([de, vers]);
  const texte = modele.replaceAll('{n}', String(vers)).replaceAll('{m}', String(autre)).replaceAll('{x}', e.nom);
  const reel: Piege | null = piege === 'mort' && !mortesLibres.length ? 'treize' : piege;
  return { de, texte, juste: reel ? null : vers, piege: reel, patience: patience(e.nuit) };
}

/** Où brancher vraiment, une fois les lignes glissées. */
export function cible(e: Etat, a: Appel): number | null { return a.juste === null ? null : decale(e) ? a.juste + 1 : a.juste; }

function compter(e: Etat): void {
  e.passes++;
  if (e.erreurs >= ERREURS_MAX) e.fin = 'pris'; else if (e.passes >= e.objectif) e.fin = 'aube';
}

/** Fait passer le temps : de nouvelles lignes sonnent, d'autres se lassent. */
export function avancer(e: Etat, dt: number, alea: Alea): Suite[] {
  if (e.fin) return [];
  const s: Suite[] = [];
  for (const x of [...e.actifs]) {
    x.patience -= dt;
    if (x.patience > 0 || e.fin) continue;
    e.actifs.splice(e.actifs.indexOf(x), 1); s.push({ quoi: 'raccroche', appel: x });
    if (x.juste !== null) e.erreurs++;                        // laisser sonner un piège n'est pas une faute
    compter(e);
  }
  if (e.fin) return s;
  e.prochain -= dt;
  const max = e.nuit >= 4 ? 3 : e.nuit >= 2 ? 2 : 1;
  if (!e.actifs.length) e.prochain = Math.min(e.prochain, 1.6);
  if (e.prochain <= 0 && e.actifs.length < max && e.passes + e.actifs.length < e.objectif) {
    const a = inventer(e, alea); e.actifs.push(a); s.push({ quoi: 'sonne', appel: a });
    e.prochain = Math.max(3.5, 8 - e.nuit * 0.8) * (0.7 + 0.6 * alea());
  }
  return s;
}

/** Le joueur branche l'appel sur une prise, ou coupe (null). Rend la faute commise, ou null si c'était juste. */
export function repondre(e: Etat, a: Appel, prise: number | null): Faute | null {
  const but = cible(e, a), faute: Faute | null = prise === but ? null : a.piege ?? (prise === null ? 'coupe' : 'mauvaise');
  e.actifs.splice(e.actifs.indexOf(a), 1);
  if (faute) e.erreurs++;
  compter(e);
  return faute;
}
