import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Refus, type Hasard, type NomJeu } from './jeu.ts';
import { REGLES } from './tous.ts';
import { regles as chev, type Etat as Chev } from './chevrotine.ts';
import { CACHEE, mortel, regles as bete } from './cafards.ts';
import { doitAccuser, JOKER, regles as menteur } from './menteur.ts';
import { regles as sang, mal } from './saignee.ts';
import { regles as des } from './doigts.ts';
import { regles as puits } from './puits.ts';

// ceux de la cave, et les deux qu'on garde à part
const JEUX = Object.keys(REGLES) as NomJeu[];
function graine(s: number): Hasard { return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

for (const nom of JEUX) for (const n of [2, 3, 4]) test(`${nom} à ${n} : toutes les parties se terminent, avec un gagnant assis`, () => {
  const R = REGLES[nom], longueurs: number[] = [], victoires = Array<number>(n).fill(0);
  for (let g = 0; g < 150; g++) {
    const h = graine(g * 7 + n), { e } = R.nouvelle(n, h);
    let coups = 0;
    while (!R.gagnants(e)) {
      const s = R.attend(e)[0];
      assert.ok(s !== undefined && s < n, 'quelqu’un doit jouer');
      R.jouer(e, s, R.auto(e, s, h), h);
      assert.ok(++coups < 2000, 'partie sans fin');
    }
    const w = R.gagnants(e)!; assert.ok(w.length >= 1); for (const s of w) victoires[s]++;
    assert.deepEqual(R.attend(e), []); longueurs.push(coups);
  }
  assert.ok(victoires.every(v => v > 150 / n * 0.4), `places trop inégales : ${victoires}`);
  console.log(nom, n, 'coups en moyenne', Math.round(longueurs.reduce((a, b) => a + b) / 150), victoires.join('/'));
});

for (const nom of JEUX) test(`${nom} : un départ à n’importe quel moment ne bloque jamais`, () => {
  const R = REGLES[nom];
  for (let g = 0; g < 200; g++) {
    const h = graine(g + 900), n = 2 + g % 3, { e } = R.nouvelle(n, h), partis = new Set<number>(), quand = Math.floor(h() * 30);
    for (let c = 0; !R.gagnants(e); c++) {
      assert.ok(c < 2000);
      if (c === quand || c === quand + 5) { const s = Math.floor(h() * n); if (!partis.has(s)) { partis.add(s); R.partir(e, s, h); continue; } }
      const s = R.attend(e)[0]; assert.ok(s !== undefined && !partis.has(s), 'on attend un absent'); R.jouer(e, s, R.auto(e, s, h), h);
    }
    if (partis.size < n) assert.ok(R.gagnants(e)!.every(s => !partis.has(s)));
  }
});

for (const nom of JEUX) test(`${nom} : un coup absurde est refusé et ne change rien`, () => {
  const R = REGLES[nom], h = graine(3), { e } = R.nouvelle(3, h), avant = JSON.stringify(e), s = R.attend(e)[0];
  for (const a of [null, 5, 'x', {}, { faire: 'tirer', sur: 9 }, { faire: 'tirer', sur: '1' }, { faire: 'utiliser', place: -1 }, { faire: 'utiliser', place: 0.5 }, { faire: 'employer', rang: 99 }, { faire: 'annoncer' }, { faire: 'annoncer', annonce: { nombre: 1e9, face: 3 } }, { faire: 'contester', exact: true }, { faire: 'donner', i: 9, a: 1, dit: 0 }, { faire: 'donner', i: 0, a: s, dit: 0 }, { faire: 'donner', i: 0, a: (s + 1) % 3, dit: 6 }, { faire: 'dire', vrai: true }, { faire: 'regarder' }, { faire: 'poser', i: [] }, { faire: 'poser', i: [0, 0] }, { faire: 'poser', i: [0, 1, 2, 3] }, { faire: 'poser', i: [5] }, { faire: 'menteur' }]) {
    if (nom === 'saignee' && (a as { faire?: string })?.faire === 'tirer') continue;            // coup permis dans ce jeu
    assert.throws(() => R.jouer(e, s, a, h), Refus, JSON.stringify(a));
  }
  assert.throws(() => R.jouer(e, 7, { faire: 'tourner' }, h), Refus);
  assert.equal(JSON.stringify(e), avant);
});

test('personne ne reçoit les secrets des autres', () => {
  const h = graine(11);
  const c = chev.nouvelle(3, h); assert.equal(chev.vue(c.e, 1).chargeur.length, 0); assert.ok(chev.vue(c.e, 1).reste > 0);
  assert.equal(chev.voir({ quoi: 'objet', de: 0, a: 0, objet: 'loupe', place: 0, vu: 'vive' }, 1).quoi === 'objet' && (chev.voir({ quoi: 'objet', de: 0, a: 0, objet: 'loupe', place: 0, vu: 'vive' }, 1) as { vu?: string }).vu, undefined);
  const s = sang.nouvelle(3, h), vue = sang.vue(s.e, 1);
  assert.equal(vue.paquet.length, 0); assert.equal(vue.mains[0][0], 0); assert.equal(vue.mains[1][0], s.e.mains[1][0]); assert.ok(vue.mains[0][1] > 0);
  for (const ev of s.evs) { const x = sang.voir(ev, 1); if (x.quoi === 'carte' && x.cachee) assert.equal(x.carte > 0, x.a === 1); }
  const d = des.nouvelle(4, h); assert.deepEqual(des.vue(d.e, 2).des.map(l => l.length), [0, 0, 3, 0]);
  for (const ev of d.evs) { const x = des.voir(ev, 2); if (x.quoi === 'lance') assert.deepEqual(x.des.map(l => l.length), [0, 0, 3, 0]); }
  const p = puits.nouvelle(2, h); assert.equal(puits.vue(p.e, 0).fond.length, 0);
});

test('puits : chacun remonte pour soi, une horreur ne prend que lui, et le plus pauvre commence', () => {
  const h = graine(2), { e } = puits.nouvelle(3, h); e.tour = 0; e.fond = [{ or: 9 }, { horreur: 'main' }, { or: 4 }, { horreur: 'main' }, { or: 7 }];
  assert.throws(() => puits.jouer(e, 1, { faire: 'tourner' }, h), Refus); assert.throws(() => puits.jouer(e, 0, { faire: 'lacher' }, h), Refus, 'on ne lâche pas les mains vides');
  puits.jouer(e, 0, { faire: 'tourner' }, h); assert.deepEqual(e.main, [7, 0, 0]); puits.jouer(e, 1, { faire: 'tourner' }, h); puits.jouer(e, 2, { faire: 'tourner' }, h); assert.deepEqual(e.main, [7, 0, 4]);
  puits.jouer(e, 0, { faire: 'lacher' }, h); assert.equal(e.sac[0], 7); assert.equal(e.tour, 1);
  const pris = puits.jouer(e, 1, { faire: 'tourner' }, h); assert.equal(pris[0].quoi, 'prise'); assert.deepEqual(e.main, [0, 0, 4]); assert.equal(e.tour, 2, 'il reste seul');
  puits.jouer(e, 2, { faire: 'tourner' }, h); assert.equal(e.descente, 2, 'le puits est vide : on redescend'); assert.deepEqual(e.sac, [7, 0, 13]); assert.equal(e.tour, 1);
});

test('chevrotine : à blanc sur soi on rejoue, les menottes font sauter un tour, le mort ne joue plus', () => {
  const h = graine(1), base = (): Chev => { const { e } = chev.nouvelle(3, h); e.tour = 0; e.objets = [['menottes', null, null, null], [null, null, null, null], [null, null, null, null]]; e.chargeur = (['blanche', 'vive', 'vive', 'vive'] as const).map(t => ({ type: t, origine: t })); e.reste = 4; e.sait = [0, 1, 2].map(() => [null, null, null, null]); return e; };
  const e = base(); chev.jouer(e, 0, { faire: 'tirer', sur: 0 }, h); assert.equal(e.tour, 0);
  chev.jouer(e, 0, { faire: 'utiliser', place: 0, cible: 1 }, h); chev.jouer(e, 0, { faire: 'tirer', sur: 1 }, h);
  assert.equal(e.tour, 2, 'le siège 1 est menotté'); e.vies[1] = 1; chev.jouer(e, 2, { faire: 'tirer', sur: 1 }, h);
  assert.equal(e.vies[1], 0); assert.equal(e.tour, 0); chev.jouer(e, 0, { faire: 'tirer', sur: 2 }, h); assert.equal(e.tour, 2);
});

test('saignée : dépasser est pire que tout, et une égalité générale ne coûte rien', () => {
  assert.ok(mal(22, 21) > mal(2, 21)); assert.ok(mal(25, 21) > mal(22, 21));
  const h = graine(4), { e } = sang.nouvelle(3, h); e.mains = [[10, 10], [11, 11], [9, 10]]; e.tour = 0; e.restes = 2;
  const v = sang.jouer(e, 0, { faire: 'rester' }, h)[1]; assert.ok(v.quoi === 'verdict'); assert.deepEqual(v.perdants, [1]);
  const f = sang.nouvelle(3, h).e; f.mains = [[10, 10], [9, 11], [10, 10]]; f.tour = 0; f.restes = 2;
  const w = sang.jouer(f, 0, { faire: 'rester' }, h)[1]; assert.ok(w.quoi === 'verdict'); assert.deepEqual(w.perdants, []);
});

test('cafards et menteur : les cartes cachées le restent', () => {
  const h = graine(5), { e, evs } = bete.nouvelle(3, h); assert.ok(bete.vue(e, 1).mains[0].every(c => c === CACHEE)); assert.deepEqual(bete.vue(e, 1).mains[1], e.mains[1]); assert.ok(bete.vue(e, 1).pile.every(c => c === CACHEE));
  assert.ok(evs.map(x => bete.voir(x, 2)).every(x => x.quoi !== 'distribue' || x.mains[0].every(c => c === CACHEE)));
  const s = e.tour, a = (s + 1) % 3, carte = e.mains[s][0], [ev] = bete.jouer(e, s, { faire: 'donner', i: 0, a, dit: (carte + 1) % 6 }, h), vu = bete.voir(ev, a);
  assert.ok(vu.quoi === 'donne' && vu.carte === CACHEE && vu.pioche === CACHEE && !vu.bluff); assert.equal(bete.vue(e, a).offre!.carte, CACHEE);
  bete.jouer(e, a, { faire: 'regarder' }, h); assert.equal(bete.vue(e, a).offre!.carte, carte); assert.equal(bete.vue(e, 3 - s - a).offre!.carte, CACHEE);
  const m = menteur.nouvelle(3, h).e, q = m.tour, [p] = menteur.jouer(m, q, { faire: 'poser', i: [0, 1] }, h), autre = (q + 1) % 3, x = menteur.voir(p, autre);
  assert.ok(x.quoi === 'pose' && x.cartes.every(c => c < 0) && !x.bluff && x.combien === 2); const v = menteur.vue(m, autre); assert.ok(v.balle.every(b => b === 0) && v.tas[0].cartes.every(c => c < 0) && v.mains[q].every(c => c < 0));
});

test('cafards : le perdant garde la carte, on ne la refile pas à qui l’a vue, et assez de pareilles tuent', () => {
  assert.equal(mortel(2), 4); assert.equal(mortel(3), 3);
  const h = graine(8), { e } = bete.nouvelle(3, h); e.tour = 0; e.mains[0][0] = 1; bete.jouer(e, 0, { faire: 'donner', i: 0, a: 1, dit: 2 }, h); assert.equal(e.mains[0].length, 5);
  bete.jouer(e, 1, { faire: 'regarder' }, h); assert.throws(() => bete.jouer(e, 1, { faire: 'passer', a: 0, dit: 1 }, h), Refus); bete.jouer(e, 1, { faire: 'passer', a: 2, dit: 1 }, h);
  assert.throws(() => bete.jouer(e, 2, { faire: 'regarder' }, h), Refus, 'plus personne à qui la donner');
  bete.jouer(e, 2, { faire: 'dire', vrai: false }, h); assert.deepEqual(e.prises, [[], [], [1]]); assert.equal(e.tour, 2);
  e.prises[0] = [4, 4]; e.mains[2][0] = 4; bete.jouer(e, 2, { faire: 'donner', i: 0, a: 0, dit: 4 }, h); const evs = bete.jouer(e, 0, { faire: 'dire', vrai: false }, h); assert.ok(evs.some(x => x.quoi === 'mort' && x.qui === 0)); assert.ok(e.mort[0]); assert.notEqual(e.tour as number, 0);
});

test('menteur : le joker est toujours bon, l’accusateur peut se tromper, et la balle est à sa place', () => {
  const h = graine(4), { e } = menteur.nouvelle(2, h); e.tour = 0; e.demande = 1; e.mains = [[1, JOKER, 0, 0, 2], [1, 1, 0, 2, 2]]; e.balle = [6, 2];
  menteur.jouer(e, 0, { faire: 'poser', i: [0, 1] }, h); let evs = menteur.jouer(e, 1, { faire: 'menteur' }, h);
  assert.ok(evs[0].quoi === 'accuse' && !evs[0].menti && evs[0].perdant === 1); assert.ok(evs[1].quoi === 'tir' && !evs[1].mortel); assert.equal(e.tour, 1, 'le perdant commence');
  e.demande = 0; e.mains = [[0, 0, 0, 0, 0], [2, 2, 2, 2, 2]]; menteur.jouer(e, 1, { faire: 'poser', i: [0] }, h); evs = menteur.jouer(e, 0, { faire: 'menteur' }, h);
  assert.ok(evs[1].quoi === 'tir' && evs[1].mortel && evs[1].tirs === 2); assert.deepEqual(e.fin, [0]);
  const m = menteur.nouvelle(2, h).e; m.tour = 0; m.mains = [[0, 0], [1]]; menteur.jouer(m, 0, { faire: 'poser', i: [0, 1] }, h); assert.ok(doitAccuser(m, 1)); assert.throws(() => menteur.jouer(m, 1, { faire: 'poser', i: [0] }, h), Refus);
});
