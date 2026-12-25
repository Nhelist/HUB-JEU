// Le Puits de 2 à 4 : tout le monde choisit en même temps, en secret. Le plus riche après cinq descentes gagne.
import { melanger, Refus, sieges, type Commun, type Hasard, type Regles } from './jeu.ts';
import { COPIES, DESCENTES, HORREURS, TRESORS, type Horreur, type Prise } from '../puits/regles.ts';

export interface Etat {
  n: number; descente: number;
  /** Caché aux joueurs. */
  fond: Prise[]; parties: Horreur[]; vues: Horreur[];
  tient: boolean[]; main: number[]; sac: number[]; bord: number; parti: boolean[];
  /** Ce que chacun a décidé pour ce tour : vrai s'il lâche. */
  choix: (boolean | null)[]; fin: number[] | null;
}
export type Action = { faire: 'tourner' } | { faire: 'lacher' };
export type Evenement = Commun
  | { quoi: 'descente'; numero: number; joueurs: number[] }
  | { quoi: 'or'; valeur: number; part: number; reste: number; qui: number[] }
  | { quoi: 'avertissement'; horreur: Horreur }
  | { quoi: 'prise'; horreur: Horreur; perdu: number[]; qui: number[] }
  | { quoi: 'pret'; qui: number }
  | { quoi: 'lache'; qui: number[]; gagne: number; reste: number; sac: number[] }
  | { quoi: 'remontee' };

const tenants = (e: Etat): number[] => sieges(e.n).filter(s => e.tient[s]);
const restantes = (e: Etat, x: Horreur): number => COPIES - e.parties.filter(y => y === x).length;

function descendre(e: Etat, h: Hasard): Evenement {
  e.descente++; e.vues = []; e.bord = 0; e.main = e.main.map(() => 0); e.tient = e.parti.map(p => !p); e.choix = e.choix.map(() => null);
  e.fond = melanger<Prise>([...TRESORS.map(or => ({ or })), ...HORREURS.flatMap(x => Array.from({ length: restantes(e, x) }, () => ({ horreur: x })))], h);
  return { quoi: 'descente', numero: e.descente, joueurs: tenants(e) };
}
function lacher(e: Etat, qui: number[]): Evenement {
  const part = Math.floor(e.bord / qui.length);
  for (const s of qui) { e.sac[s] += e.main[s] + part; e.main[s] = 0; e.tient[s] = false; }
  e.bord -= part * qui.length;
  return { quoi: 'lache', qui, gagne: part, reste: e.bord, sac: [...e.sac] };
}
function tirer(e: Etat): Evenement {
  const x = e.fond.pop()!, qui = tenants(e);
  if ('or' in x) {
    const part = Math.floor(x.or / qui.length), reste = x.or - part * qui.length;
    for (const s of qui) e.main[s] += part;
    e.bord += reste;
    return { quoi: 'or', valeur: x.or, part, reste, qui };
  }
  if (!e.vues.includes(x.horreur)) { e.vues.push(x.horreur); return { quoi: 'avertissement', horreur: x.horreur }; }
  const perdu = [...e.main];
  e.main = e.main.map(() => 0); e.tient = e.tient.map(() => false); e.bord = 0; e.parties.push(x.horreur);
  return { quoi: 'prise', horreur: x.horreur, perdu, qui };
}
/** Fait avancer la partie jusqu'au prochain choix. */
function avancer(e: Etat, h: Hasard): Evenement[] {
  const evs: Evenement[] = [];
  for (;;) {
    if (!tenants(e).length) {
      if (e.descente) evs.push({ quoi: 'remontee' });
      const la = sieges(e.n).filter(s => !e.parti[s]);
      if (e.descente >= DESCENTES || la.length <= 1) {
        const max = Math.max(...la.map(s => e.sac[s])); e.fin = la.filter(s => e.sac[s] === max);
        return [...evs, { quoi: 'fin', gagnants: e.fin }];
      }
      evs.push(descendre(e, h));
    }
    evs.push(tirer(e)); e.choix = e.choix.map(() => null);
    if (!tenants(e).length) continue;
    if (!e.fond.length) { evs.push(lacher(e, tenants(e))); continue; }
    return evs;
  }
}
/** Quand tout le monde a choisi : les uns lâchent, les autres tournent. */
function resoudre(e: Etat, h: Hasard): Evenement[] {
  const l = tenants(e);
  if (l.some(s => e.choix[s] === null)) return [];
  const qui = l.filter(s => e.choix[s]);
  return [...(qui.length ? [lacher(e, qui)] : []), ...avancer(e, h)];
}
export function danger(e: Etat, reste = e.fond.length): number { return reste ? e.vues.reduce((s, x) => s + restantes(e, x) - 1, 0) / reste : 0; }

export const regles: Regles<Etat, Action, Evenement> = {
  nouvelle(n, h) {
    const zero = (): number[] => Array<number>(n).fill(0), e: Etat = { n, descente: 0, fond: [], parties: [], vues: [], tient: zero().map(() => false), main: zero(), sac: zero(), bord: 0, parti: zero().map(() => false), choix: zero().map(() => null), fin: null };
    return { e, evs: avancer(e, h) };
  },
  attend: e => (e.fin ? [] : tenants(e).filter(s => e.choix[s] === null)),
  jouer(e, s, a, h) {
    if (e.fin || !e.tient[s]) throw new Refus('Tu as déjà lâché.');
    if (e.choix[s] !== null) throw new Refus('Tu as déjà choisi.');
    if (a?.faire !== 'tourner' && a?.faire !== 'lacher') throw new Refus('Coup inconnu.');
    e.choix[s] = a.faire === 'lacher';
    return [{ quoi: 'pret', qui: s }, ...resoudre(e, h)];
  },
  vue: (e, s) => ({ ...e, fond: [], choix: e.choix.map((c, i) => (i === s ? c : null)) }),
  voir: ev => ev,
  auto(e, s, h) {
    const n = tenants(e).length, risque = danger(e), ors = TRESORS.reduce((a, b) => a + b, 0) / TRESORS.length;
    if (!risque) return { faire: 'tourner' };
    const espoir = (1 - risque) * ors * 0.6 / n, perte = risque * (e.main[s] + e.bord / n), retard = Math.max(...e.sac) - e.sac[s] - e.main[s];
    const audace = 1 + Math.max(-0.4, Math.min(0.9, retard / 30)) * (e.descente / DESCENTES);
    return { faire: perte > espoir * audace * (0.7 + 0.9 * h()) ? 'lacher' : 'tourner' };
  },
  partir(e, s, h) {
    if (e.fin || e.parti[s]) return [{ quoi: 'depart', qui: s }];
    e.parti[s] = true; const evs: Evenement[] = [{ quoi: 'depart', qui: s }], la = sieges(e.n).filter(x => !e.parti[x]);
    e.main[s] = 0;
    if (la.length <= 1) { e.fin = la; return [...evs, { quoi: 'fin', gagnants: la }]; }
    if (!e.tient[s]) return evs;
    e.tient[s] = false;
    return [...evs, ...(tenants(e).length ? resoudre(e, h) : avancer(e, h))];
  },
  gagnants: e => e.fin,
};
