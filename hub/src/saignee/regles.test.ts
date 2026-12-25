import assert from 'node:assert/strict';
import { test } from 'node:test';
import { choisir, donner, employer, juger, nouvellePartie, rester, SANG, tirerCarte, total, type Etat, type Instrument } from './regles.ts';

const pose = (joueur: number[], croupier: number[], paquet: number[], ...i: Instrument[]): Etat => {
  const e = nouvellePartie(0);
  return { ...e, donne: 1, enjeu: 1, mains: { joueur, croupier }, paquet, instruments: { joueur: i, croupier: [] } };
};

test('le plus près de la cible gagne', () => {
  assert.equal(juger(20, 19, 21), 'croupier'); assert.equal(juger(22, 5, 21), 'joueur'); assert.equal(juger(23, 25, 21), 'croupier'); assert.equal(juger(18, 18, 21), null); assert.equal(juger(20, 16, 17), 'joueur');
});
test('deux « je reste » d’affilée retournent les cartes', () => {
  const e = pose([10, 9], [8, 7], [1]); assert.equal(rester(e).length, 2);
  const v = rester(e)[1]; assert.ok(v.quoi === 'verdict' && v.perdant === 'croupier' && v.verres === 1); assert.equal(e.sang.croupier, SANG - 2);
});
test('un instrument relance la parole', () => {
  const e = pose([10, 9], [8, 7], [1], 'entaille'); e.tour = 'croupier'; rester(e); assert.equal(e.restes, 1);
  employer(e, 0, Math.random); assert.equal(e.restes, 0); rester(e); rester(e); assert.equal(e.sang.croupier, SANG - 3);
});
test('effets des instruments', () => {
  const e = pose([10, 9, 5], [8, 7], [1, 2, 3], 'pince', 'aiguille', 'crochet', 'garrot');
  employer(e, 0, Math.random); assert.deepEqual(e.mains.joueur, [10, 9]); employer(e, 0, Math.random); assert.equal(total(e.mains.joueur), 21);
  employer(e, 0, Math.random); assert.deepEqual(e.mains.croupier, [8]); employer(e, 0, Math.random); assert.equal(e.poids.joueur, -1);
  assert.throws(() => tirerCarte(e, Math.random));
});
test('les parties se terminent, cartes toujours uniques, chances équilibrées', () => {
  let g = 0; const N = 3000;
  for (let i = 0; i < N; i++) {
    const e = nouvellePartie(0); let fini = false; donner(e, Math.random);
    for (let k = 0; !fini; k++) {
      assert.ok(k < 5000);
      const c = choisir(e, Math.random), evs = c.faire === 'tirer' ? tirerCarte(e, Math.random) : c.faire === 'rester' ? rester(e) : employer(e, c.rang, Math.random);
      assert.equal(new Set([...e.paquet, ...e.mains.joueur, ...e.mains.croupier]).size, 11);
      const f = evs.find(x => x.quoi === 'fin'); if (f?.quoi === 'fin') { fini = true; if (f.gagnant === 'joueur') g++; } else if (evs.some(x => x.quoi === 'verdict')) donner(e, Math.random);
    }
  }
  console.log('part gagnée par le joueur', g / N); assert.ok(g / N > 0.42 && g / N < 0.62);
});
