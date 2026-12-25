import assert from 'node:assert/strict';
import { test } from 'node:test';
import { annoncer, chance, choisir, compter, contester, enJeu, lancer, nouvellePartie, refusAnnonce, type Camp, type Etat } from './regles.ts';

const graine = (s: number) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
const table = (joueur: number[], croupier: number[], tour: Camp = 'joueur'): Etat => ({ doigts: { joueur: joueur.length, croupier: croupier.length }, des: { joueur, croupier }, annonce: null, tour, manche: 1 });

test('les 1 comptent pour toutes les faces', () => assert.equal(compter([1, 1, 4, 5, 5], 5), 4));

test('il faut monter', () => {
  const e = table([2, 2, 3], [4, 5, 6]);
  annoncer(e, { nombre: 2, face: 4 });
  assert.ok(refusAnnonce(e, { nombre: 2, face: 3 })); assert.ok(refusAnnonce(e, { nombre: 7, face: 2 }));
  assert.equal(refusAnnonce(e, { nombre: 2, face: 5 }), null); assert.equal(refusAnnonce(e, { nombre: 3, face: 2 }), null);
});

test('menteur : celui qui a tort perd un doigt et recommence', () => {
  const e = table([2, 2, 3], [2, 5, 6]);
  annoncer(e, { nombre: 3, face: 2 }); contester(e, false);
  assert.deepEqual([e.doigts, e.tour], [{ joueur: 3, croupier: 2 }, 'croupier']);
  const f = table([2, 2, 3], [2, 5, 6]);
  annoncer(f, { nombre: 4, face: 2 }); contester(f, false);
  assert.equal(f.doigts.joueur, 2);
});

test('exact : juste, on regagne un doigt, jamais plus de cinq', () => {
  const e = table([4, 4], [4, 5, 6]);
  annoncer(e, { nombre: 3, face: 4 }); contester(e, true); assert.equal(e.doigts.croupier, 4);
  const f = table([4, 4], [4, 5, 6, 6, 6]);
  annoncer(f, { nombre: 3, face: 4 }); contester(f, true); assert.equal(f.doigts.croupier, 5);
});

test('la chance est une vraie probabilité', () => { assert.ok(Math.abs(chance(0, 5) - 1) < 1e-9); assert.ok(Math.abs(chance(1, 1) - 1 / 3) < 1e-9); assert.equal(chance(3, 2), 0); });

test('le croupier contre lui-même : parties finies et équilibrées, et il bat un joueur au hasard', () => {
  const h = graine(7);
  const partie = (hasard: boolean): Camp => {
    const e = nouvellePartie(h); lancer(e, h);
    for (let i = 0; i < 2000; i++) {
      let evs;
      if (hasard && e.tour === 'joueur') {
        const min = e.annonce ? { nombre: e.annonce.nombre + 1, face: 2 + Math.floor(h() * 5) } : { nombre: 1, face: 2 + Math.floor(h() * 5) };
        evs = e.annonce && (min.nombre > enJeu(e) || h() < 0.4) ? contester(e, false) : annoncer(e, min);
      } else { const c = choisir(e, h); evs = c.faire === 'annoncer' ? annoncer(e, c.annonce) : contester(e, c.exact); }
      const fin = evs.find(x => x.quoi === 'fin');
      if (fin) return (fin as { gagnant: Camp }).gagnant;
      if (evs[0].quoi === 'verdict') lancer(e, h);
    }
    throw new Error('partie sans fin');
  };
  const N = 1500, part = (x: boolean): number => Array.from({ length: N }, () => partie(x)).filter(g => g === 'joueur').length / N;
  const seul = part(false), nul = part(true);
  console.log('contre lui-même', seul, 'au hasard', nul);
  assert.ok(seul > 0.44 && seul < 0.56); assert.ok(nul < 0.3);
});
