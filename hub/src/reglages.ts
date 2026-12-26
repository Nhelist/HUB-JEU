// Les réglages du joueur, gardés dans son navigateur. Une seule liste : le petit menu et la boîte à leviers de la rue la lisent tous les deux.
import type { Allure } from './multi/salon';
export type Bascule = 'filtre' | 'secousses' | 'sursauts';
export type Glissiere = 'volume' | 'musique';
export type Cle = Glissiere | Bascule;

/** Dans l'ordre où on les voit, dans le menu comme sur les leviers. */
export const COMMANDES: { cle: Cle; nom: string; glisse: boolean }[] = [
  { cle: 'volume', nom: 'Volume', glisse: true },
  { cle: 'musique', nom: 'Musique', glisse: true },
  { cle: 'filtre', nom: 'Filtre vieille vidéo', glisse: false },
  { cle: 'secousses', nom: 'Mouvements de caméra', glisse: false },
  { cle: 'sursauts', nom: 'Sursauts', glisse: false },
];

function lire(cle: string): string | null {
  try { return localStorage.getItem('hub.' + cle); } catch { return null; }
}
function ecrire(cle: string, valeur: string): void {
  try { localStorage.setItem('hub.' + cle, valeur); } catch { /* navigation privée : on s'en passe */ }
}

const part = (cle: string, defaut: number): number => { const t = lire(cle), x = t === null || t === '' ? defaut : Number(t); return x >= 0 && x <= 1 ? x : defaut; };
export const reglages: Record<Glissiere, number> & Record<Bascule, boolean> = {
  /** De 0 à 1. À zéro, le son est coupé. (« son » : ancien réglage, remplacé par le volume.) */
  volume: lire('son') === 'non' ? 0 : part('volume', 1),
  /** Volume de la musique seule, de 0 à 1. */
  musique: part('musique', 0.6),
  filtre: lire('filtre') !== 'non',
  secousses: lire('secousses') === null ? !matchMedia('(prefers-reduced-motion: reduce)').matches : lire('secousses') === 'oui',
  /** Ce qui surgit quand on perd. Seul ce réglage le coupe. */
  sursauts: lire('sursauts') !== 'non',
};

/** La valeur d'une commande, de 0 à 1. */
export const valeur = (cle: Cle): number => Number(reglages[cle]);

function appliquer(cle: Cle, x: number): boolean {
  if (!(x >= 0 && x <= 1) || valeur(cle) === x) return false;
  if (cle === 'volume' || cle === 'musique') reglages[cle] = x; else reglages[cle] = x >= 0.5;
  return true;
}
const prevenir = (): void => { dispatchEvent(new Event('reglages')); };

/** Change un réglage, d'où que vienne la main : tout ce qui écoute « reglages » suit aussitôt, sur la page du menu comme dans le jeu ouvert. */
export function changer(cle: Cle, x: number): void {
  if (!appliquer(cle, x)) return;
  if (cle === 'volume') ecrire('son', 'oui');
  ecrire(cle, cle === 'volume' || cle === 'musique' ? String(x) : x >= 0.5 ? 'oui' : 'non');
  prevenir(); for (const w of voisines()) envoyer(w);
}

// ---------- le hub et le jeu ouvert dedans sont deux pages : elles se tiennent au courant
const voisines = (): Window[] => [...(parent !== window ? [parent as Window] : []), ...Array.from({ length: frames.length }, (_, i) => frames[i] as Window)];
const envoyer = (w: Window): void => w.postMessage({ reglages: Object.fromEntries(COMMANDES.map(({ cle }) => [cle, valeur(cle)])) }, '*');
addEventListener('message', e => {
  const r = (e.data as { reglages?: unknown } | null)?.reglages;
  if (!r || !voisines().includes(e.source as Window)) return;
  if (r === 'demande') { envoyer(e.source as Window); return; }
  const recu = r as Record<string, unknown>;
  if (COMMANDES.map(({ cle }) => typeof recu[cle] === 'number' && appliquer(cle, recu[cle])).some(Boolean)) prevenir();
});
if (parent !== window) (parent as Window).postMessage({ reglages: 'demande' }, '*');

/** L'allure choisie, en trois numéros. Le serveur vérifie. */
export const allureGardee = (): Allure | null => { const l = lire('allure')?.split(',').map(Number); return l?.length === 3 && l.every(Number.isInteger) ? { tete: l[0], tenue: l[1], mains: l[2] } : null; };
export const garderAllure = (a: Allure): void => ecrire('allure', [a.tete, a.tenue, a.mains].join());
export const nomGarde = (): string => lire('nom') ?? '';
export const garderNom = (nom: string): void => ecrire('nom', nom);
