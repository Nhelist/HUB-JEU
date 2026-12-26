// Ce que les jeux à plusieurs ont en commun. Aucun affichage ici : le serveur et le navigateur utilisent les mêmes règles.
// Chaque joueur est un siège, de 0 à 3, dans le sens de la table.
export type Hasard = () => number;
export type NomJeu = 'cafards' | 'doigts' | 'chevrotine' | 'menteur' | 'saignee' | 'puits';
/** Ceux que propose la cave. La Saignée et Le Puits sont gardés à part. */
export const JEUX: NomJeu[] = ['cafards', 'doigts', 'chevrotine', 'menteur'];

/** Événements communs à tous les jeux. */
export type Commun = { quoi: 'mort'; qui: number } | { quoi: 'depart'; qui: number } | { quoi: 'fin'; gagnants: number[] };

/** Un coup interdit : la phrase est montrée au joueur. */
export class Refus extends Error {}

export interface Regles<E, A, V> {
  nouvelle(n: number, h: Hasard): { e: E; evs: V[] };
  /** Les sièges dont on attend la réponse. */
  attend(e: E): number[];
  /** Joue le coup d'un siège. Lève `Refus` si le coup est interdit, et ne change alors rien. */
  jouer(e: E, s: number, a: A, h: Hasard): V[];
  /** Ce qu'un siège a le droit de savoir : le reste est effacé. */
  vue(e: E, s: number): E;
  voir(ev: V, s: number): V;
  /** Un coup raisonnable, pour les joueurs d'exemple et pour ceux qui ne répondent plus. */
  auto(e: E, s: number, h: Hasard): A;
  partir(e: E, s: number, h: Hasard): V[];
  gagnants(e: E): number[] | null;
}

export const entier = (h: Hasard, min: number, max: number): number => min + Math.floor(h() * (max - min + 1));
export function melanger<T>(l: T[], h: Hasard): T[] {
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(h() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  return l;
}
export const auSort = <T>(l: readonly T[], h: Hasard): T => l[Math.floor(h() * l.length)];
/** Le siège suivant qui remplit la condition, en tournant autour de la table (`de` compris en dernier). */
export function suivant(n: number, de: number, bon: (s: number) => boolean): number {
  for (let i = 1; i <= n; i++) if (bon((de + i) % n)) return (de + i) % n;
  return de;
}
export const sieges = (n: number): number[] => Array.from({ length: n }, (_, i) => i);
/** Vérifie qu'un message reçu contient bien un entier entre `min` et `max`. */
export const estEntier = (x: unknown, min: number, max: number): x is number => typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max;
