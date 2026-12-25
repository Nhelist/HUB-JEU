import assert from 'node:assert/strict';
import { test } from 'node:test';
import { danger, descendre, descentes, descenteFinie, ilLache, lacher, nouvellePartie, partieFinie, tirer, type Etat } from './regles.ts';

function hasard(a: number): () => number { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const total = (e: Etat): number => e.sac.joueur + e.sac.croupier + e.main.joueur + e.main.croupier;
/** Joue une partie ; `sage` décide quand le joueur lâche. */
function partie(r: () => number, sage: (e: Etat) => boolean): Etat {
  const e = nouvellePartie();
  while (!partieFinie(e)) {
    descendre(e, r);
    while (!descenteFinie(e)) {
      if (!e.fond.length || (e.main[e.tour] > 0 && (e.tour === 'joueur' ? sage(e) : ilLache(e, r)))) { lacher(e); continue; }
      const avant = total(e), ev = tirer(e);
      assert.equal(total(e), avant + (ev.quoi === 'or' ? ev.valeur : ev.quoi === 'prise' ? -ev.perdu : 0));
    }
  }
  return e;
}

test('rien ne se perd, et la partie finit toujours', () => { for (let i = 0; i < 400; i++) { const r = hasard(i), e = partie(r, () => r() < 0.2); assert.equal(e.descente, descentes(2)); assert.equal(e.main.joueur, 0); } });
test('l’or est à celui qui le remonte, et on tourne chacun son tour', () => {
  const e = nouvellePartie(); descendre(e, hasard(1)); e.tour = 'joueur'; e.fond = [{ or: 5 }, { or: 7 }];
  assert.deepEqual(tirer(e), { quoi: 'or', valeur: 7 }); assert.equal(e.main.joueur, 7); assert.equal(e.main.croupier, 0); assert.equal(e.tour, 'croupier');
  tirer(e); assert.equal(e.main.croupier, 5); assert.equal(e.tour, 'joueur');
  assert.equal(lacher(e), 7); assert.equal(e.sac.joueur, 7); assert.equal(e.tour, 'croupier'); assert.ok(!descenteFinie(e));
});
test('une horreur déjà vue ne prend que celui qui l’a remontée', () => {
  const e = nouvellePartie(); descendre(e, hasard(1)); e.tour = 'joueur'; e.fond = [{ horreur: 'main' }, { horreur: 'main' }, { or: 6 }, { horreur: 'main' }];
  assert.equal(tirer(e).quoi, 'avertissement'); assert.equal(danger(e), 2 / 3);
  tirer(e); assert.deepEqual(tirer(e), { quoi: 'prise', horreur: 'main', perdu: 0 });
  assert.ok(!e.tient.joueur); assert.equal(e.main.croupier, 6); assert.equal(e.tour, 'croupier'); assert.equal(danger(e), 1); assert.deepEqual(e.parties, ['main']);
});
test('équilibre contre le croupier : bien jouer paie, sans gagner à tous les coups', () => {
  const N = 3000, part = (f: (e: Etat) => boolean): number => { let g = 0; for (let i = 0; i < N; i++) { const e = partie(hasard(i * 17 + 3), f); g += Number(e.sac.joueur > e.sac.croupier); } return g / N; };
  const calcule = part(e => danger(e) * e.main.joueur > (1 - danger(e)) * 7.6), peureux = part(() => true), fou = part(e => danger(e) > 0.4);
  assert.ok(calcule > 0.45 && calcule < 0.6, `calcule ${calcule}`); assert.ok(peureux < 0.3, `peureux ${peureux}`); assert.ok(fou < calcule, `fou ${fou}`);
});
