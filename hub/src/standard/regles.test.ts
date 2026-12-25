import assert from 'node:assert/strict';
import { test } from 'node:test';
import { avancer, cible, consignes, decale, ERREURS_MAX, inventer, LIGNES, MAUDITE, nouvelleNuit, repondre, type Etat } from './regles.ts';

function hasard(graine: number): () => number {
  return () => { graine = (graine * 1664525 + 1013904223) % 4294967296; return graine / 4294967296; };
}
/** Ce que déduit un joueur qui ne lit que la feuille, les lignes barrées et la phrase entendue. */
function lire(e: Etat, de: number, texte: string): number | null {
  const regles = consignes(e.nuit), sansNon = texte.replace(/Le \d+… non\. /, '').replace(/Pas le \d+, surtout pas\. /, '').replace(/J’ai déjà eu le \d+\. Maintenant, /, '').replace(/ Pas le \d+,/, '');
  const n = Number(sansNon.match(/le (\d+)/i)![1]);
  if (n === MAUDITE || (regles.includes('mort') && (e.morts.includes(n) || e.morts.includes(de))) || (regles.includes('soi') && n === de) || (regles.includes('nom') && texte.includes(e.nom))) return null;
  return decale(e) ? n + 1 : n;
}

test('la feuille suffit toujours pour trouver la bonne réponse', () => {
  const r = hasard(5);
  for (let i = 0; i < 6000; i++) {
    const e = nouvelleNuit(1 + i % 7, 'Zoé', r); e.passes = Math.floor(r() * e.objectif);
    const a = inventer(e, r); assert.equal(lire(e, a.de, a.texte), cible(e, a), `${e.nuit} ${a.de} ${a.texte} ${e.morts}`);
    const c = cible(e, a); assert.ok(c === null || (c >= 1 && c <= LIGNES));
    // même décalée, la bonne prise n'est jamais celle de l'appelant, ni une ligne interdite
    assert.ok(c === null || (c !== a.de && c !== MAUDITE && !e.morts.includes(c)), `${e.nuit} ${a.de} -> ${c}`);
  }
});
test('sans faute on voit l’aube, sans rien faire on est pris', () => {
  for (let nuit = 1; nuit <= 7; nuit++) {
    const r = hasard(nuit * 31), bon = nouvelleNuit(nuit, 'Zoé', r), rien = nouvelleNuit(nuit, 'Zoé', r);
    while (!bon.fin) { avancer(bon, 0.5, r); if (bon.actifs[0] && r() < 0.4) assert.equal(repondre(bon, bon.actifs[0], cible(bon, bon.actifs[0])), null); }
    assert.equal(bon.fin, 'aube');
    while (!rien.fin) avancer(rien, 0.5, r);
    assert.equal(rien.fin, 'pris'); assert.equal(rien.erreurs, ERREURS_MAX);
  }
});
test('passer un piège est une faute, le laisser sonner n’en est pas une', () => {
  const r = hasard(2), e = nouvelleNuit(1, '', r), a = { de: 4, texte: 'Le 13.', juste: null, piege: 'treize' as const, patience: 0.1 };
  e.actifs.push(a); assert.equal(repondre(e, a, 13), 'treize'); assert.equal(e.erreurs, 1);
  e.actifs.push({ ...a }); avancer(e, 0.2, r); assert.equal(e.erreurs, 1); assert.equal(e.passes, 2);
});
test('jamais deux appels sur la même ligne', () => {
  const r = hasard(9);
  for (let i = 0; i < 60; i++) { const e = nouvelleNuit(5, 'Zoé', r); while (!e.fin) { avancer(e, 0.5, r); assert.equal(new Set(e.actifs.map(x => x.de)).size, e.actifs.length); } }
});
test('durée et difficulté d’une nuit', () => {
  for (const [nuit, adresse] of [[1, 0.9], [3, 0.9], [5, 0.9], [1, 0.75], [5, 0.75]]) {
    let g = 0, duree = 0; const N = 300;
    for (let i = 0; i < N; i++) {
      const r = hasard(i * 91 + 7), e = nouvelleNuit(nuit, 'Zoé', r); let pense = 4;
      while (!e.fin) { avancer(e, 0.25, r); duree += 0.25; const a = e.actifs[0]; if (!a) { pense = 4; continue; } if ((pense -= 0.25) <= 0 && !e.fin) { const c = cible(e, a); repondre(e, a, r() < adresse ? c : c === null ? 5 : null); pense = 4; } }
      g += Number(e.fin === 'aube');
    }
    console.log(`nuit ${nuit}, juste ${adresse} : ${(g / N * 100).toFixed(0)} % d'aubes, ${(duree / N).toFixed(0)} s`);
  }
});
