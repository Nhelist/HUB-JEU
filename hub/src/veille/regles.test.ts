import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ANOMALIES, avancer, CAMERAS, GENRES, heure, LIMITE, nouvelleNuit, NUIT, signaler, type Etat } from './regles.ts';

function hasard(graine: number): () => number {
  return () => { graine = (graine * 1664525 + 1013904223) % 4294967296; return graine / 4294967296; };
}
/** Un veilleur qui fait le tour des caméras et remarque une chose sur `flair`. */
function veiller(nuit: number, flair: number, graine: number): Etat {
  const e = nouvelleNuit(nuit), r = hasard(graine);
  for (let t = 0, i = 0; !e.fin; t++) {
    if (t % 7 === 0) i++;                                     // sept demi-secondes par caméra
    const cam = CAMERAS[i % 6]; avancer(e, 0.5, cam, r);
    const x = e.actives.find(y => y.cam === cam);
    if (x && t % 7 === 5 && r() < flair) signaler(e, cam, x.genre);
  }
  return e;
}

test('chaque caméra a plusieurs surprises, chaque ligne de la fiche sert', () => {
  for (const c of CAMERAS) assert.ok(new Set(ANOMALIES.filter(x => x.cam === c).map(x => x.genre)).size >= 4);
  for (const g of GENRES) assert.ok(ANOMALIES.some(x => x.genre === g));
  assert.equal(new Set(ANOMALIES.map(x => x.id)).size, ANOMALIES.length);
});
test('rien ne change sur la caméra regardée, ni deux fois dans la même pièce', () => {
  const r = hasard(3);
  for (let n = 0; n < 200; n++) {
    const e = nouvelleNuit(1 + n % 5);
    while (!e.fin) { const x = avancer(e, 0.5, 'cave', r); if (x) assert.notEqual(x.cam, 'cave'); }
    assert.equal(new Set(e.actives.map(x => x.cam)).size, e.actives.length);
  }
});
test('sans rien signaler, il finit par entrer ; à quatre, pas avant', () => {
  const e = nouvelleNuit(1), r = hasard(8);
  while (!e.fin) avancer(e, 0.25, null, r);
  assert.equal(e.fin, 'pris'); assert.equal(e.actives.length, LIMITE);
});
test('une fausse alerte rapproche la suivante, une vraie remet en ordre', () => {
  const e = nouvelleNuit(1); e.prochaine = 20;
  assert.equal(signaler(e, 'rue', 'disparu'), null); assert.equal(e.prochaine, 13); assert.equal(e.erreurs, 1);
  e.actives.push(ANOMALIES[0]);
  assert.equal(signaler(e, 'rue', 'ouvert'), null);
  assert.equal(signaler(e, 'rue', 'disparu')!.id, 'rue.digicode'); assert.equal(e.actives.length, 0);
});
test('l’heure va de minuit à six heures', () => {
  const e = nouvelleNuit(1); assert.equal(heure(e), '00:00'); e.temps = NUIT / 2; assert.equal(heure(e), '03:00'); e.temps = NUIT + 1; assert.equal(heure(e), '06:00');
});
test('difficulté : la première nuit se gagne, les suivantes serrent', () => {
  const taux = (nuit: number, flair: number) => { let g = 0; for (let i = 0; i < 300; i++) g += Number(veiller(nuit, flair, i * 77 + 5).fin === 'aube'); return g / 300; };
  const t = { bon1: taux(1, 0.7), moyen1: taux(1, 0.4), bon3: taux(3, 0.7), moyen3: taux(3, 0.4), bon5: taux(5, 0.7), inattentif: taux(1, 0.08) };
  console.log(t);
  assert.ok(t.bon1 > 0.9); assert.ok(t.moyen1 > 0.6); assert.ok(t.bon3 < t.bon1 + 0.01); assert.ok(t.inattentif < 0.35);
});
