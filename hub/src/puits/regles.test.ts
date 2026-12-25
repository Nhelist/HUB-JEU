import assert from 'node:assert/strict';
import { test } from 'node:test';
import { danger, descendre, DESCENTES, ilLache, lacher, nouvellePartie, partieFinie, tirer, type Camp, type Etat } from './regles.ts';

function hasard(graine: number): () => number { return () => { graine = (graine * 1664525 + 1013904223) % 4294967296; return graine / 4294967296; }; }
/** Joue une partie ; `sage` décide quand le joueur lâche. */
function partie(r: () => number, sage: (e: Etat) => boolean): Etat {
  const e = nouvellePartie();
  while (!partieFinie(e)) {
    descendre(e, r);
    while (!e.finie) {
      const avant = e.sac.joueur + e.sac.croupier + e.main.joueur + e.main.croupier + e.bord, ev = tirer(e), apres = e.sac.joueur + e.sac.croupier + e.main.joueur + e.main.croupier + e.bord;
      if (ev.quoi === 'or') assert.equal(apres, avant + ev.valeur);
      if (e.finie) break;
      const qui: Camp[] = [];
      if (e.tient.joueur && (sage(e) || ev.quoi === 'vide')) qui.push('joueur');
      if (e.tient.croupier && (ilLache(e, r) || ev.quoi === 'vide')) qui.push('croupier');
      if (qui.length) lacher(e, qui);
      assert.ok(e.bord >= 0 && e.main.joueur >= 0);
    }
  }
  return e;
}

test('rien ne se perd, et la partie finit toujours', () => { for (let i = 0; i < 400; i++) { const r = hasard(i), e = partie(r, () => r() < 0.2); assert.equal(e.descente, DESCENTES); } });
test('la deuxième horreur prend tout ce qui n’est pas à l’abri', () => {
  const e = nouvellePartie(); descendre(e, hasard(1)); e.sac.joueur = 10; e.fond = [{ horreur: 'main' }, { or: 7 }, { horreur: 'main' }];
  assert.equal(tirer(e).quoi, 'avertissement'); assert.ok(danger(e) > 0);
  assert.deepEqual(tirer(e), { quoi: 'or', valeur: 7, part: 3, reste: 1 });
  assert.deepEqual(tirer(e), { quoi: 'prise', horreur: 'main', perdu: { joueur: 3, croupier: 3 } });
  assert.equal(e.sac.joueur, 10); assert.ok(e.finie); assert.deepEqual(e.parties, ['main']);
});
test('celui qui lâche seul ramasse ce qui traîne, l’autre continue seul', () => {
  const e = nouvellePartie(); descendre(e, hasard(1)); e.fond = [{ or: 5 }, { or: 7 }]; tirer(e);
  assert.deepEqual(lacher(e, ['joueur']), { quoi: 'lache', qui: ['joueur'], gagne: 1, reste: 0 }); assert.equal(e.sac.joueur, 4); assert.ok(!e.finie);
  tirer(e); assert.equal(e.main.croupier, 8); lacher(e, ['croupier']); assert.ok(e.finie);
});
test('équilibre contre le croupier', () => {
  const l: [string, (e: Etat) => boolean][] = [['prudent', e => danger(e) > 0.06], ['moyen', e => danger(e) > 0.13], ['calcule', e => danger(e) * e.main.joueur > (1 - danger(e)) * 4], ['fou', e => danger(e) > 0.3]];
  for (const [nom, f] of l) { let g = 0, or = 0, lui = 0; const N = 3000; for (let i = 0; i < N; i++) { const e = partie(hasard(i * 17 + 3), f); g += Number(e.sac.joueur > e.sac.croupier); or += e.sac.joueur; lui += e.sac.croupier; } console.log(`${nom} : ${(g / N * 100).toFixed(0)} %, ${(or / N).toFixed(0)} contre ${(lui / N).toFixed(0)}`); }
});
