// Les règles de Ronde de nuit : ce qui change dans les pièces, quand, et ce qu'on a le droit de rater. Aucune image ici.
export type Alea = () => number;
export const CAMERAS = ['rue', 'escalier', 'cave', 'duel', 'bloc', 'four'] as const;
export type Camera = (typeof CAMERAS)[number];
export const GENRES = ['disparu', 'bouge', 'quelquun', 'lumiere', 'ouvert', 'regard'] as const;
export type Genre = (typeof GENRES)[number];
export interface Anomalie { id: string; cam: Camera; genre: Genre }

const a = (cam: Camera, ...l: [string, Genre][]): Anomalie[] => l.map(([id, genre]) => ({ id: `${cam}.${id}`, cam, genre }));
export const ANOMALIES: Anomalie[] = [
  ...a('rue', ['digicode', 'disparu'], ['armoire', 'disparu'], ['homme', 'quelquun'], ['noir', 'lumiere'], ['porte', 'ouvert'], ['judas', 'regard']),
  ...a('escalier', ['homme', 'quelquun'], ['noir', 'lumiere'], ['porte', 'ouvert'], ['oeil', 'regard']),
  ...a('cave', ['tele', 'disparu'], ['teleTournee', 'bouge'], ['homme', 'quelquun'], ['noir', 'lumiere'], ['porte', 'ouvert'], ['trappe', 'ouvert']),
  ...a('duel', ['fusil', 'disparu'], ['tete', 'disparu'], ['fusilTourne', 'bouge'], ['homme', 'quelquun'], ['noir', 'lumiere'], ['oeil', 'regard']),
  ...a('bloc', ['tete', 'disparu'], ['mains', 'disparu'], ['tetePosee', 'bouge'], ['homme', 'quelquun'], ['noir', 'lumiere'], ['oeil', 'regard']),
  ...a('four', ['hachoir', 'disparu'], ['hachoirPlante', 'bouge'], ['homme', 'quelquun'], ['noir', 'lumiere'], ['tete', 'disparu'], ['oeil', 'regard']),
];

/** Durée d'une nuit en secondes, de minuit à six heures. */
export const NUIT = 270;
/** À ce nombre de choses oubliées en même temps, il entre. */
export const LIMITE = 4;

export interface Etat {
  nuit: number; temps: number; actives: Anomalie[]; vues: Set<string>;
  /** Secondes avant le prochain changement. */
  prochaine: number;
  signales: number; erreurs: number; fin: 'aube' | 'pris' | null;
}

export const ecart = (nuit: number): number => Math.max(11, 25 - 4 * (nuit - 1));

export const nouvelleNuit = (nuit: number): Etat => ({ nuit, temps: 0, actives: [], vues: new Set(), prochaine: Math.max(14, 30 - 4 * nuit), signales: 0, erreurs: 0, fin: null });

/** Heure affichée, de « 00:00 » à « 06:00 ». */
export function heure(e: Etat): string {
  const m = Math.min(360, Math.floor(e.temps / NUIT * 360));
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** Fait passer le temps. Rend la chose qui vient de changer, s'il y en a une : jamais sous les yeux du joueur. */
export function avancer(e: Etat, dt: number, regardee: Camera | null, alea: Alea): Anomalie | null {
  if (e.fin) return null;
  e.temps += dt; e.prochaine -= dt;
  if (e.temps >= NUIT) { e.fin = 'aube'; return null; }
  if (e.prochaine > 0) return null;
  const libres = ANOMALIES.filter(x => x.cam !== regardee && !e.actives.some(y => y.cam === x.cam));
  let choix = libres.filter(x => !e.vues.has(x.id));
  if (!choix.length) choix = libres;
  if (!choix.length) { e.prochaine = 3; return null; }
  const x = choix[Math.floor(alea() * choix.length)];
  e.vues.add(x.id); e.actives.push(x);
  e.prochaine = ecart(e.nuit) * (0.7 + 0.6 * alea());
  if (e.actives.length >= LIMITE) e.fin = 'pris';
  return x;
}

/** Le joueur coche une ligne de la fiche. Rend ce qui est rentré dans l'ordre, ou null s'il s'est trompé. */
export function signaler(e: Etat, cam: Camera, genre: Genre): Anomalie | null {
  const i = e.actives.findIndex(x => x.cam === cam && x.genre === genre);
  if (i < 0) { e.erreurs++; e.prochaine = Math.max(1, e.prochaine - 7); return null; }
  e.signales++;
  return e.actives.splice(i, 1)[0];
}
