// Réglages gardés dans le navigateur du joueur.
export type Cle = 'son' | 'filtre' | 'secousses';

const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;

function lire(cle: string): string | null {
  try { return localStorage.getItem('hub.' + cle); } catch { return null; }
}
function ecrire(cle: string, valeur: string): void {
  try { localStorage.setItem('hub.' + cle, valeur); } catch { /* navigation privée : on s'en passe */ }
}

const fort = Number(lire('volume') ?? 1);
export const reglages: Record<Cle, boolean> & { volume: number } = {
  /** De 0 à 1. */
  volume: fort >= 0 && fort <= 1 ? fort : 1,
  son: lire('son') !== 'non',
  filtre: lire('filtre') !== 'non',
  secousses: lire('secousses') === null ? !calme : lire('secousses') === 'oui',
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
/** Reprend ce qui a été changé sur une autre page du hub. */
export function relire(): void {
  for (const cle of ['son', 'filtre', 'secousses'] as const) { const x = lire(cle); if (x !== null) reglages[cle] = x === 'oui'; }
  reglages.volume = Number(lire('volume') ?? reglages.volume);
}

export const nomGarde = (): string => lire('nom') ?? '';
export const garderNom = (nom: string): void => ecrire('nom', nom);
