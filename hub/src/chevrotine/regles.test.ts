// node --test src/chevrotine/regles.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chanceVive, choisir, nouvelleManche, recharger, tirer, utiliser, type Cartouche, type Etat, type Objet } from './regles.ts';

const partie = (chargeur: Cartouche[], objets: Objet[] = [], chez: Objet[] = []): Etat => {
  const e = nouvelleManche(3, false, () => 0);
  e.chargeur = chargeur.map(type => ({ type, origine: type }));
  e.sait = { joueur: chargeur.map(() => null), croupier: chargeur.map(() => null) };
  objets.forEach((o, i) => { e.objets.joueur[i] = o; }); chez.forEach((o, i) => { e.objets.croupier[i] = o; });
  return e;
};

test('se tirer dessus à blanc garde la main, tout autre tir la passe', () => {
  let e = partie(['blanche', 'vive', 'vive']); tirer(e, 'joueur'); assert.equal(e.tour, 'joueur');
  tirer(e, 'joueur'); assert.equal(e.tour, 'croupier'); assert.equal(e.vies.joueur, 4);
  e = partie(['blanche', 'vive']); tirer(e, 'croupier'); assert.equal(e.tour, 'croupier'); assert.equal(e.vies.croupier, 5);
});
test('la scie double les dégâts d’un seul tir, même à blanc', () => {
  const e = partie(['vive', 'vive'], ['scie']); utiliser(e, 0, Math.random); tirer(e, 'croupier'); assert.equal(e.vies.croupier, 3); assert.equal(e.scie, false);
  const f = partie(['blanche', 'vive'], ['scie']); utiliser(f, 0, Math.random); tirer(f, 'joueur'); assert.equal(f.scie, false);
});
test('les menottes font sauter un seul tour et ne se remettent pas aussitôt', () => {
  const e = partie(['vive', 'vive', 'vive', 'vive'], ['menottes', 'menottes']); utiliser(e, 0, Math.random);
  assert.throws(() => utiliser(e, 1, Math.random));
  tirer(e, 'croupier'); assert.equal(e.tour, 'joueur'); assert.throws(() => utiliser(e, 1, Math.random));
  tirer(e, 'croupier'); assert.equal(e.tour, 'croupier'); tirer(e, 'joueur'); utiliser(e, 1, Math.random); assert.equal(e.menotte, 'croupier');
});
test('loupe, inverseur, bière, téléphone', () => {
  const e = partie(['blanche', 'vive', 'vive'], ['loupe', 'inverseur', 'biere', 'telephone']);
  utiliser(e, 0, Math.random); assert.equal(chanceVive(e, 'joueur'), 0);
  utiliser(e, 1, Math.random); assert.equal(chanceVive(e, 'joueur'), 1); assert.ok(Math.abs(chanceVive(e, 'croupier') - 1 / 3) < 1e-9);
  const [b] = utiliser(e, 2, Math.random); assert.equal(b.quoi === 'objet' && b.vu, 'vive'); assert.equal(e.chargeur.length, 2);
  const [t] = utiliser(e, 3, Math.random); assert.equal(t.quoi === 'objet' && t.rang, 2);
});
test('soins plafonnés, pilules à double tranchant, adrénaline', () => {
  const e = partie(['vive'], ['cigarettes', 'pilules', 'pilules', 'adrenaline'], ['adrenaline', 'scie']);
  utiliser(e, 0, Math.random); assert.equal(e.vies.joueur, 5);
  utiliser(e, 1, () => 0.9); assert.equal(e.vies.joueur, 4); utiliser(e, 2, () => 0.1); assert.equal(e.vies.joueur, 5);
  assert.throws(() => utiliser(e, 3, Math.random, 0)); utiliser(e, 3, Math.random, 1); assert.ok(e.scie); assert.equal(e.objets.croupier[1], null);
});
test('des milliers de manches se terminent, sans avantage écrasant', () => {
  let gagnees = 0; const N = 4000;
  for (let i = 0; i < N; i++) {
    const e = nouvelleManche((i % 3 + 1) as 1 | 2 | 3, i % 2 === 0, Math.random); let fini = false;
    for (let k = 0; !fini; k++) {
      assert.ok(k < 3000);
      if (!e.chargeur.length) recharger(e, Math.random);
      const c = choisir(e, Math.random), ev = c.faire === 'tirer' ? tirer(e, c.sur) : utiliser(e, c.place, Math.random, c.vol);
      const f = ev.find(x => x.quoi === 'fin'); if (f?.quoi === 'fin') { fini = true; if (f.gagnant === 'joueur') gagnees++; }
    }
  }
  console.log('part gagnée par celui qui commence', gagnees / N); assert.ok(gagnees / N > 0.4 && gagnees / N < 0.75);
});
