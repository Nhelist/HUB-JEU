// Réglages gardés dans le navigateur du joueur.
export type Cle = 'son' | 'filtre' | 'secousses' | 'sursauts';

const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;

function lire(cle: string): string | null {
  try { return localStorage.getItem('hub.' + cle); } catch { return null; }
}
function ecrire(cle: string, valeur: string): void {
  try { localStorage.setItem('hub.' + cle, valeur); } catch { /* navigation privée : on s'en passe */ }
}

const part = (cle: string, defaut: number): number => { const x = Number(lire(cle) ?? defaut); return x >= 0 && x <= 1 ? x : defaut; };
export const reglages: Record<Cle, boolean> & { volume: number; musique: number } = {
  /** De 0 à 1. */
  volume: part('volume', 1),
  /** Volume de la musique seule, de 0 à 1. */
  musique: part('musique', 0.6),
  son: lire('son') !== 'non',
  filtre: lire('filtre') !== 'non',
  secousses: lire('secousses') === null ? !calme : lire('secousses') === 'oui',
  /** Ce qui surgit quand on perd. L'écran d'accueil prévient ; seul ce réglage le coupe. */
  sursauts: lire('sursauts') !== 'non',
};

export function basculer(cle: Cle): boolean {
  reglages[cle] = !reglages[cle];
  ecrire(cle, reglages[cle] ? 'oui' : 'non');
  return reglages[cle];
}

/** Règle le volume, de 0 à 1. À zéro, le son est coupé. */
export function regler(v: number): void {
  if (v) reglages.volume = v;
  reglages.son = v > 0;
  ecrire('volume', String(reglages.volume)); ecrire('son', reglages.son ? 'oui' : 'non');
}
export function reglerMusique(v: number): void { reglages.musique = v; ecrire('musique', String(v)); }
/** Reprend ce qui a été changé sur une autre page du hub. */
export function relire(): void {
  for (const cle of ['son', 'filtre', 'secousses', 'sursauts'] as const) { const x = lire(cle); if (x !== null) reglages[cle] = x === 'oui'; }
  reglages.volume = part('volume', reglages.volume); reglages.musique = part('musique', reglages.musique);
}

export const nomGarde = (): string => lire('nom') ?? '';
export const garderNom = (nom: string): void => ecrire('nom', nom);
