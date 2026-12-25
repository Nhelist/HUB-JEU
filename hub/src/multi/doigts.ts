// Cinq Doigts de 2 à 4 : les dés menteurs autour de la table. Le dernier qui tient encore ses dés gagne.
import { auSort, entier, estEntier, Refus, sieges, suivant, type Commun, type Hasard, type Regles } from './jeu.ts';
import { chance, compter, FACES, monte, type Annonce } from '../doigts/regles.ts';

export interface Etat {
  n: number; max: number; doigts: number[];
  /** Chacun ne voit que ses dés. */
  des: number[][]; annonce: (Annonce & { de: number }) | null; tour: number; manche: number; fin: number[] | null;
}
export type Action = { faire: 'annoncer'; annonce: Annonce } | { faire: 'contester'; exact: boolean };
export type Evenement = Commun
  | { quoi: 'lance'; premier: number; doigts: number[]; des: number[][] }
  | { quoi: 'annonce'; de: number; annonce: Annonce; a: number }
  | { quoi: 'verdict'; de: number; sur: number; exact: boolean; compte: number; annonce: Annonce; des: number[][]; perdant: number | null; regagne: number | null; doigts: number[] };

const vivant = (e: Etat) => (s: number): boolean => e.doigts[s] > 0;
export const enJeu = (e: Etat): number => e.doigts.reduce((a, b) => a + b, 0);

function lancer(e: Etat, h: Hasard): Evenement {
  e.des = e.doigts.map(n => Array.from({ length: n }, () => entier(h, 1, 6)).sort((a, b) => a - b)); e.annonce = null; e.manche++;
  if (!vivant(e)(e.tour)) e.tour = suivant(e.n, e.tour, vivant(e));
  return { quoi: 'lance', premier: e.tour, doigts: [...e.doigts], des: e.des };
}
function finir(e: Etat): Evenement[] {
  const v = sieges(e.n).filter(vivant(e));
  if (v.length > 1) return [];
  e.fin = v; return [{ quoi: 'fin', gagnants: v }];
}
export function refusAnnonce(e: Etat, a: Annonce): string | null {
  if (!estEntier(a?.nombre, 1, enJeu(e)) || !FACES.includes(a.face)) return `Il n’y a que ${enJeu(e)} dés sur la table.`;
  return monte(a, e.annonce) ? null : 'Il faut monter : plus de dés, ou une face plus haute.';
}

export const regles: Regles<Etat, Action, Evenement> = {
  nouvelle(n, h) {
    const max = n === 2 ? 5 : n === 3 ? 4 : 3, e: Etat = { n, max, doigts: Array<number>(n).fill(max), des: [], annonce: null, tour: entier(h, 0, n - 1), manche: 0, fin: null };
    return { e, evs: [lancer(e, h)] };
  },
  attend: e => (e.fin ? [] : [e.tour]),
  jouer(e, s, a, h) {
    if (e.fin || s !== e.tour) throw new Refus('Ce n’est pas ton tour.');
    if (a?.faire === 'annoncer') {
      const non = refusAnnonce(e, a.annonce);
      if (non) throw new Refus(non);
      const annonce = { nombre: a.annonce.nombre, face: a.annonce.face };
      e.annonce = { ...annonce, de: s }; e.tour = suivant(e.n, s, vivant(e));
      return [{ quoi: 'annonce', de: s, annonce, a: e.tour }];
    }
    if (a?.faire !== 'contester' || typeof a.exact !== 'boolean') throw new Refus('Coup inconnu.');
    if (!e.annonce) throw new Refus('Personne n’a encore parlé.');
    const { nombre, face, de: sur } = e.annonce, compte = compter(e.des.flat(), face);
    let perdant: number | null = null, regagne: number | null = null;
    if (a.exact) { if (compte === nombre) { if (e.doigts[s] < e.max) { e.doigts[s]++; regagne = s; } } else perdant = s; }
    else perdant = compte >= nombre ? s : sur;
    if (perdant !== null) e.doigts[perdant]--;
    e.tour = perdant ?? s;
    const evs: Evenement[] = [{ quoi: 'verdict', de: s, sur, exact: a.exact, compte, annonce: { nombre, face }, des: e.des, perdant, regagne, doigts: [...e.doigts] }];
    if (perdant !== null && !e.doigts[perdant]) evs.push({ quoi: 'mort', qui: perdant });
    const f = finir(e);
    return [...evs, ...(f.length ? f : [lancer(e, h)])];
  },
  vue: (e, s) => ({ ...e, des: e.des.map((d, i) => (i === s ? d : [])) }),
  voir: (ev, s) => (ev.quoi === 'lance' ? { ...ev, des: ev.des.map((d, i) => (i === s ? d : [])) } : ev),
  auto(e, s, h) {
    const mes = e.des[s], n = enJeu(e) - mes.length, a = e.annonce, croire = (x: Annonce): number => chance(x.nombre - compter(mes, x.face), n, a?.face === x.face ? 0.45 : 1 / 3);
    const options: { x: Annonce; p: number }[] = [];
    for (let nombre = a?.nombre ?? 1; nombre <= Math.min(enJeu(e), (a?.nombre ?? Math.ceil(enJeu(e) / 3)) + 2); nombre++) for (const face of FACES) { const x = { nombre, face }; if (monte(x, a)) options.push({ x, p: croire(x) }); }
    const audace = h() < 0.22 ? 0.35 : 0.62, sures = options.filter(o => o.p >= audace), bonne = sures.length ? auSort(sures.sort((u, w) => w.x.nombre - u.x.nombre || w.p - u.p).slice(0, 3), h) : options.sort((u, w) => w.p - u.p)[0];
    if (a) {
      const juste = croire(a), pile = juste - croire({ nombre: a.nombre + 1, face: a.face });
      if (pile > 0.5 && e.doigts[s] < e.max && pile > 1 - juste) return { faire: 'contester', exact: true };
      if (!bonne || 1 - juste > bonne.p) return { faire: 'contester', exact: false };
    }
    return { faire: 'annoncer', annonce: bonne.x };
  },
  partir(e, s, h) {
    if (e.fin || !e.doigts[s]) return [{ quoi: 'depart', qui: s }];
    e.doigts[s] = 0;
    const f = finir(e);
    return [{ quoi: 'depart', qui: s }, { quoi: 'mort', qui: s }, ...(f.length ? f : [lancer(e, h)])];
  },
  gagnants: e => e.fin,
};
