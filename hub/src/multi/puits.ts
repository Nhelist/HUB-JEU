// Le Puits de 2 à 4 : chacun son tour remonte quelque chose, pour lui seul. Le plus riche après la dernière descente gagne.
import { Refus, sieges, type Commun, type Hasard, type Regles } from './jeu.ts';
import { danger, descentes, prefereLacher, remplir, type Horreur, type Prise } from '../puits/regles.ts';

export interface Etat {
  n: number; descente: number;
  /** Caché aux joueurs. */
  fond: Prise[]; parties: Horreur[]; vues: Horreur[];
  tient: boolean[]; main: number[]; sac: number[]; parti: boolean[];
  tour: number; fin: number[] | null;
}
export type Action = { faire: 'tourner' } | { faire: 'lacher' };
export type Evenement = Commun
  | { quoi: 'descente'; numero: number; joueurs: number[] }
  | { quoi: 'tour'; a: number }
  | { quoi: 'or'; qui: number; valeur: number }
  | { quoi: 'avertissement'; qui: number; horreur: Horreur }
  | { quoi: 'prise'; qui: number; horreur: Horreur; perdu: number }
  | { quoi: 'lache'; qui: number; gagne: number; vide?: boolean }
  | { quoi: 'remontee' };

const presents = (e: Etat): number[] => sieges(e.n).filter(s => !e.parti[s]);
const suivant = (e: Etat, s: number, ok: (x: number) => boolean): number => { for (let i = 1; i <= e.n; i++) if (ok((s + i) % e.n)) return (s + i) % e.n; return s; };

function descendre(e: Etat, h: Hasard): Evenement {
  // le plus pauvre commence ; à égalité, le premier après celui qui avait commencé
  if (e.descente) { const bas = Math.min(...presents(e).map(s => e.sac[s])); e.tour = suivant(e, e.tour, s => !e.parti[s] && e.sac[s] === bas); }
  e.descente++; e.vues = []; e.main = e.main.map(() => 0); e.tient = e.parti.map(p => !p); e.fond = remplir(e.parties, h);
  return { quoi: 'descente', numero: e.descente, joueurs: presents(e) };
}
function lacher(e: Etat, s: number): Evenement {
  const gagne = e.main[s]; e.sac[s] += gagne; e.main[s] = 0; e.tient[s] = false;
  return { quoi: 'lache', qui: s, gagne };
}
function tirer(e: Etat, s: number): Evenement {
  const x = e.fond.pop()!;
  if ('or' in x) { e.main[s] += x.or; return { quoi: 'or', qui: s, valeur: x.or }; }
  if (!e.vues.includes(x.horreur)) { e.vues.push(x.horreur); return { quoi: 'avertissement', qui: s, horreur: x.horreur }; }
  const perdu = e.main[s]; e.main[s] = 0; e.tient[s] = false; e.parties.push(x.horreur);
  return { quoi: 'prise', qui: s, horreur: x.horreur, perdu };
}
/** Passe la chaîne au suivant ; quand plus personne ne la tient, on redescend, ou la partie finit. */
function passer(e: Etat, h: Hasard): Evenement[] {
  const evs: Evenement[] = [];
  if (!e.fond.length) for (const s of sieges(e.n)) if (e.tient[s]) evs.push({ ...lacher(e, s), vide: true } as Evenement);
  if (e.tient.some(Boolean)) e.tour = suivant(e, e.tour, s => e.tient[s]);
  else {
    evs.push({ quoi: 'remontee' });
    if (e.descente >= descentes(e.n)) { const la = presents(e), max = Math.max(...la.map(s => e.sac[s])); e.fin = la.filter(s => e.sac[s] === max); return [...evs, { quoi: 'fin', gagnants: e.fin }]; }
    evs.push(descendre(e, h));
  }
  return [...evs, { quoi: 'tour', a: e.tour }];
}

export const regles: Regles<Etat, Action, Evenement> = {
  nouvelle(n, h) {
    const zero = (): number[] => Array<number>(n).fill(0), non = (): boolean[] => Array<boolean>(n).fill(false);
    const e: Etat = { n, descente: 0, fond: [], parties: [], vues: [], tient: non(), main: zero(), sac: zero(), parti: non(), tour: Math.floor(h() * n), fin: null };
    return { e, evs: [descendre(e, h), { quoi: 'tour', a: e.tour }] };
  },
  attend: e => (e.fin ? [] : [e.tour]),
  jouer(e, s, a, h) {
    if (e.fin || !e.tient[s]) throw new Refus('Tu as déjà lâché.');
    if (e.tour !== s) throw new Refus('Ce n’est pas ton tour.');
    if (a?.faire !== 'tourner' && a?.faire !== 'lacher') throw new Refus('Coup inconnu.');
    if (a.faire === 'lacher' && !e.main[s]) throw new Refus('Tu ne tiens rien : tourne.');
    return [a.faire === 'lacher' ? lacher(e, s) : tirer(e, s), ...passer(e, h)];
  },
  vue: e => ({ ...e, fond: [] }),
  voir: ev => ev,
  auto(e, s, h) {
    const devant = Math.max(...presents(e).filter(x => x !== s).map(x => e.sac[x] + e.main[x] * 0.6));
    return { faire: prefereLacher(danger(e), e.main[s], devant - e.sac[s] - e.main[s], e.descente / descentes(e.n), h) ? 'lacher' : 'tourner' };
  },
  partir(e, s, h) {
    if (e.fin || e.parti[s]) return [{ quoi: 'depart', qui: s }];
    e.parti[s] = true; e.tient[s] = false; e.main[s] = 0;
    const evs: Evenement[] = [{ quoi: 'depart', qui: s }], la = presents(e);
    if (la.length <= 1) { e.fin = la; return [...evs, { quoi: 'fin', gagnants: la }]; }
    return e.tour === s || !e.tient.some(Boolean) ? [...evs, ...passer(e, h)] : evs;
  },
  gagnants: e => e.fin,
};
