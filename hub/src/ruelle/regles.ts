// Les règles de Ne bouge plus : on avance quand le judas est fermé, on se fige quand il s'ouvre. Derrière, quelqu'un suit. Aucune image ici.
export type Alea = () => number;
/** Mètres entre le départ et la porte. */
export const LONGUEUR = 7;
export const VITESSE_MAX = 0.74;
const ELAN = 0.55, FREIN = 2.2;
/** En dessous, on est immobile à ses yeux. */
export const IMMOBILE = 0.10;
/** Ce que le suiveur gagne quand on se fait voir. */
export const BOND = 1.9;
/** Tant qu'on continue de bouger sous l'œil, la faute se répète. */
const REPIT = 0.6;
const AVANCE = 3;

/** `alerte` : le volet racle, il va s'ouvrir, ou faire semblant. */
export type Judas = 'ferme' | 'alerte' | 'ouvert';
export interface Etat {
  ruelle: number; pos: number; vitesse: number; judas: Judas; reste: number; feinte: boolean;
  /** Mètres entre lui et nous. */
  ecart: number;
  /** Secondes avant que la prochaine faute puisse compter. */
  repit: number; fautes: number; temps: number; fin: 'porte' | 'pris' | null;
}
export type Evenement = 'alerte' | 'ouvre' | 'ferme' | 'vu' | 'porte' | 'pris';

/** Temps, en secondes, entre le raclement et l'œil. */
export const preavis = (ruelle: number): number => Math.max(0.64, 0.95 - 0.05 * (ruelle - 1));
/** Vitesse du suiveur, quand personne ne regarde. */
export const allure = (ruelle: number): number => Math.min(0.52, 0.30 + 0.035 * (ruelle - 1));
/** Dès la deuxième ruelle, le volet racle parfois pour rien. */
export const feintes = (ruelle: number): number => (ruelle < 2 ? 0 : Math.min(0.35, 0.12 + 0.05 * ruelle));
const entre = (a: number, b: number, alea: Alea): number => a + (b - a) * alea();
const calme = (ruelle: number, alea: Alea): number => entre(1.3, Math.max(2.4, 3.8 - 0.2 * ruelle), alea);

export function nouvelleRuelle(ruelle: number): Etat {
  return { ruelle, pos: 0, vitesse: 0, judas: 'ferme', reste: 2.6, feinte: false, ecart: AVANCE, repit: 0, fautes: 0, temps: 0, fin: null };
}

/** Fait passer un court instant. `marche` : le joueur tient appuyé. */
export function avancer(e: Etat, dt: number, marche: boolean, alea: Alea): Evenement[] {
  if (e.fin) return [];
  const evs: Evenement[] = [];
  e.temps += dt;
  e.vitesse = marche ? Math.min(VITESSE_MAX, e.vitesse + ELAN * dt) : Math.max(0, e.vitesse - FREIN * dt);
  const pas = Math.min(e.vitesse * dt, LONGUEUR - e.pos);
  e.pos += pas; e.ecart += pas;
  if (e.judas !== 'ouvert') e.ecart -= allure(e.ruelle) * dt;
  e.repit -= dt;
  if (e.judas === 'ouvert' && e.repit <= 0 && e.vitesse > IMMOBILE) { e.repit = REPIT; e.fautes++; e.ecart -= BOND; evs.push('vu'); }
  if (e.ecart <= 0) { e.ecart = 0; e.fin = 'pris'; return [...evs, 'pris']; }
  if (e.pos >= LONGUEUR - 1e-6) { e.fin = 'porte'; return [...evs, 'porte']; }
  e.reste -= dt;
  if (e.reste > 0) return evs;
  if (e.judas === 'ferme') { e.judas = 'alerte'; e.reste = preavis(e.ruelle); e.feinte = alea() < feintes(e.ruelle); evs.push('alerte'); }
  else if (e.judas === 'alerte' && !e.feinte) { e.judas = 'ouvert'; e.reste = entre(1.1, 2.6, alea); e.repit = 0; evs.push('ouvre'); }
  else { e.judas = 'ferme'; e.reste = calme(e.ruelle, alea); evs.push('ferme'); }
  return evs;
}
