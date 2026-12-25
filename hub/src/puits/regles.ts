// Les règles du Puits : cinq descentes, de l'or qu'on partage, et des choses qu'il ne faut pas remonter deux fois. Aucune image ici.
export type Alea = () => number;
export type Camp = 'joueur' | 'croupier';
export const HORREURS = ['main', 'globe', 'poupee', 'cheveux', 'crane'] as const;
export type Horreur = typeof HORREURS[number];
export type Prise = { or: number } | { horreur: Horreur };
export const DESCENTES = 5;
/** Combien il y a de chaque horreur au fond, au début de la partie. */
export const COPIES = 3;
/** Dents en or de chaque prise. */
export const TRESORS = [1, 2, 3, 4, 5, 5, 7, 7, 9, 11, 11, 13, 14, 15, 17];

export interface Etat {
  descente: number; fond: Prise[];
  /** Celles qui ont déjà pris quelqu'un ne remontent plus. */
  parties: Horreur[];
  vues: Horreur[]; tient: Record<Camp, boolean>;
  /** Remonté pendant cette descente, mais pas encore à l'abri. */
  main: Record<Camp, number>;
  /** À l'abri pour de bon. */
  sac: Record<Camp, number>;
  /** Ce qui ne se partage pas reste au bord. */
  bord: number; finie: boolean;
}
export type Evenement =
  | { quoi: 'or'; valeur: number; part: number; reste: number }
  | { quoi: 'avertissement'; horreur: Horreur }
  | { quoi: 'prise'; horreur: Horreur; perdu: Record<Camp, number> }
  | { quoi: 'lache'; qui: Camp[]; gagne: number; reste: number }
  | { quoi: 'vide' };

function melanger<T>(l: T[], alea: Alea): T[] { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(alea() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }
const restantes = (e: Etat, h: Horreur): number => COPIES - e.parties.filter(x => x === h).length;

export function nouvellePartie(): Etat {
  return { descente: 0, fond: [], parties: [], vues: [], tient: { joueur: false, croupier: false }, main: { joueur: 0, croupier: 0 }, sac: { joueur: 0, croupier: 0 }, bord: 0, finie: false };
}
export const partieFinie = (e: Etat): boolean => e.finie && e.descente >= DESCENTES;

export function descendre(e: Etat, alea: Alea): void {
  e.descente++; e.finie = false; e.vues = []; e.bord = 0; e.main = { joueur: 0, croupier: 0 }; e.tient = { joueur: true, croupier: true };
  e.fond = melanger<Prise>([...TRESORS.map(or => ({ or })), ...HORREURS.flatMap(h => Array.from({ length: restantes(e, h) }, () => ({ horreur: h })))], alea);
}

const tenants = (e: Etat): Camp[] => (['joueur', 'croupier'] as const).filter(c => e.tient[c]);

/** Un tour de manivelle : quelque chose remonte. */
export function tirer(e: Etat): Evenement {
  const x = e.fond.pop();
  if (!x) return { quoi: 'vide' };
  const qui = tenants(e);
  if ('or' in x) {
    const part = Math.floor(x.or / qui.length), reste = x.or - part * qui.length;
    for (const c of qui) e.main[c] += part;
    e.bord += reste;
    return { quoi: 'or', valeur: x.or, part, reste };
  }
  if (!e.vues.includes(x.horreur)) { e.vues.push(x.horreur); return { quoi: 'avertissement', horreur: x.horreur }; }
  const perdu = { ...e.main };
  e.main = { joueur: 0, croupier: 0 }; e.tient = { joueur: false, croupier: false }; e.bord = 0; e.finie = true; e.parties.push(x.horreur);
  return { quoi: 'prise', horreur: x.horreur, perdu };
}

/** Ceux qui lâchent la chaîne mettent leur or à l'abri et se partagent ce qui traîne au bord. */
export function lacher(e: Etat, qui: Camp[]): Evenement {
  const l = qui.filter(c => e.tient[c]), part = l.length ? Math.floor(e.bord / l.length) : 0;
  for (const c of l) { e.sac[c] += e.main[c] + part; e.main[c] = 0; e.tient[c] = false; }
  e.bord -= part * l.length;
  if (!tenants(e).length) e.finie = true;
  return { quoi: 'lache', qui: l, gagne: part, reste: e.bord };
}

/** Risque que le prochain tour ramène une horreur déjà vue. */
export function danger(e: Etat): number {
  if (!e.fond.length) return 0;
  return e.vues.reduce((s, h) => s + restantes(e, h) - 1, 0) / e.fond.length;
}
/** Le croupier compare ce qu'il risque et ce qu'il peut espérer, avec un peu d'humeur. */
export function ilLache(e: Etat, alea: Alea): boolean {
  const n = tenants(e).length, risque = danger(e), ors = TRESORS.reduce((a, b) => a + b, 0) / TRESORS.length;
  if (!risque) return false;
  const espoir = (1 - risque) * ors * 0.55 / n, perte = risque * (e.main.croupier + e.bord / n);
  const retard = e.sac.joueur + e.main.joueur - e.sac.croupier - e.main.croupier, audace = 1 + Math.max(-0.4, Math.min(0.9, retard / 40)) * (e.descente / DESCENTES);
  return perte > espoir * audace * (0.75 + 0.6 * alea());
}
