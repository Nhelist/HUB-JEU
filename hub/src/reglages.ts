// Réglages gardés dans le navigateur du joueur.
export type Cle = 'son' | 'filtre' | 'secousses';

const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;

function lire(cle: string): string | null {
  try { return localStorage.getItem('hub.' + cle); } catch { return null; }
}
function ecrire(cle: string, valeur: string): void {
  try { localStorage.setItem('hub.' + cle, valeur); } catch { /* navigation privée : on s'en passe */ }
}

export const reglages: Record<Cle, boolean> = {
  son: lire('son') !== 'non',
  filtre: lire('filtre') !== 'non',
  secousses: lire('secousses') === null ? !calme : lire('secousses') === 'oui',
};

export function basculer(cle: Cle): boolean {
  reglages[cle] = !reglages[cle];
  ecrire(cle, reglages[cle] ? 'oui' : 'non');
  return reglages[cle];
}

export const nomGarde = (): string => lire('nom') ?? '';
export const garderNom = (nom: string): void => ecrire('nom', nom);
