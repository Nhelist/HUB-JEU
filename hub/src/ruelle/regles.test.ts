import assert from 'node:assert/strict';
import { test } from 'node:test';
import { avancer, BOND, LONGUEUR, nouvelleRuelle, VITESSE_MAX, type Etat } from './regles.ts';

function hasard(graine: number): () => number {
  return () => { graine = (graine * 1664525 + 1013904223) % 4294967296; return graine / 4294967296; };
}
/** Un joueur qui lâche `reflexe` secondes après le raclement, et repart `reflexe` après la fermeture. */
function traverser(ruelle: number, reflexe: number, graine: number): Etat {
  const e = nouvelleRuelle(ruelle), r = hasard(graine); let marche = true, veut = true, delai = 0;
  while (!e.fin) {
    for (const x of avancer(e, 1 / 60, marche, r)) if (x === 'alerte' || x === 'ferme') { veut = x === 'ferme'; delai = reflexe; }
    if ((delai -= 1 / 60) <= 0) marche = veut;
  }
  return e;
}
const reussite = (ruelle: number, reflexe: number): number => { let n = 0; for (let i = 0; i < 400; i++) n += Number(traverser(ruelle, reflexe, i * 97 + 3).fin === 'porte'); return n / 400; };

test('immobile sous l’œil, on n’est pas vu ; en marche, la faute se répète, mais pas à chaque image', () => {
  const r = hasard(4), e = nouvelleRuelle(1);
  e.judas = 'ouvert'; e.reste = 1; const avant = e.ecart;
  for (let i = 0; i < 30; i++) assert.deepEqual(avancer(e, 1 / 60, false, r), []);
  assert.equal(e.ecart, avant);
  e.vitesse = VITESSE_MAX; const vus = []; for (let i = 0; i < 20; i++) vus.push(...avancer(e, 1 / 60, true, r));
  assert.deepEqual(vus, ['vu']); assert.ok(e.ecart < avant - BOND + 0.4);
});
test('ne rien faire, c’est être rattrapé ; foncer sans s’arrêter aussi', () => {
  const r = hasard(8), e = nouvelleRuelle(1); while (!e.fin) avancer(e, 1 / 60, false, r);
  assert.equal(e.fin, 'pris'); assert.ok(e.temps > 6);
  let passe = 0; for (let i = 0; i < 300; i++) { const f = nouvelleRuelle(3), s = hasard(i * 13 + 1); while (!f.fin) avancer(f, 1 / 60, true, s); passe += Number(f.fin === 'porte'); assert.ok(f.pos <= LONGUEUR); }
  assert.ok(passe < 60, `${passe} réussites en fonçant`);
});
test('difficulté selon les réflexes', () => {
  for (const n of [1, 2, 3, 5, 8]) console.log(`ruelle ${n} : ${[0.25, 0.4, 0.55].map(x => `${x}s ${(reussite(n, x) * 100).toFixed(0)} %`).join(', ')} ; durée ${traverser(n, 0.3, 5).temps.toFixed(0)} s`);
  assert.ok(reussite(1, 0.4) > 0.9); assert.ok(reussite(3, 0.4) > reussite(8, 0.4)); assert.ok(reussite(5, 0.25) > 0.3);
});
