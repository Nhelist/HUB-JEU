import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JEUX, type NomJeu } from './jeu.ts';
import { DELAIS, Salon, SOIREE, type Membre, type Nouvelle } from './salon.ts';

const VITE = { ...DELAIS, regles: 200, rejouer: 60, tour: 40, images: 50, retour: 60, robot: 0, entracte: 300 };
const dort = (ms: number) => new Promise(ok => setTimeout(ok, ms));
class Client {
  recu: Nouvelle[] = []; m!: Membre; muet = false;
  private readonly salon: Salon;
  constructor(salon: Salon, nom: string, joue = true) {
    this.salon = salon;
    this.m = salon.entrer(nom, m => this.lire(m, joue))!;
  }
  lire(m: Nouvelle, joue: boolean): void {
    this.recu.push(m);
    if (this.muet) return;
    if (m.t === 'etape') queueMicrotask(() => {
      this.salon.recevoir(this.m, { t: 'vu', n: m.n });
      const moi = this.derniere('partie')!.moi;
      // il joue avec ce qu'il voit, comme un vrai navigateur ; si ce n'est pas permis, le temps imparti joue pour lui
      if (joue && m.attend.includes(moi)) for (const a of this.essais(this.derniere('partie')!.jeu, m.vue)) { const n = this.recu.length; this.salon.recevoir(this.m, { t: 'coup', a }); if (!this.recu.slice(n).some(x => x.t === 'refus')) break; }
    });
  }
  private essais(jeu: NomJeu, vue: unknown): unknown[] {
    const e = vue as { vies?: number[]; annonce?: { nombre: number; face: number } | null };
    if (jeu === 'chevrotine') return [0, 1, 2, 3].filter(s => s !== this.derniere('partie')!.moi && e.vies![s]).map(sur => ({ faire: 'tirer', sur }));
    if (jeu === 'cafards') return [{ faire: 'dire', vrai: Math.random() < 0.5 }, ...[0, 1, 2, 3].map(a => ({ faire: 'donner', i: 0, a, dit: 0 }))];
    if (jeu === 'menteur') return Math.random() < 0.5 ? [{ faire: 'menteur' }, { faire: 'poser', i: [0] }] : [{ faire: 'poser', i: [0] }, { faire: 'menteur' }];
    return e.annonce ? [{ faire: 'contester', exact: false }] : [{ faire: 'annoncer', annonce: { nombre: 2, face: 4 } }];
  }
  derniere<T extends Nouvelle['t']>(t: T): Extract<Nouvelle, { t: T }> | undefined { return this.recu.filter(m => m.t === t).at(-1) as Extract<Nouvelle, { t: T }> | undefined; }
  fini(): boolean { return this.recu.some(m => m.t === 'etape' && m.evs.some(e => e.quoi === 'fin')); }
}
async function jusqua(f: () => boolean, ms = 4000): Promise<void> { for (let t = 0; !f(); t += 5) { assert.ok(t < ms, 'trop long'); await dort(5); } }

for (const jeu of JEUX) test(`${jeu} : trois vrais joueurs et un exemple finissent une partie, puis rejouent`, async () => {
  let ferme = false;
  const salon = new Salon('1234', () => { ferme = true; }, Math.random, VITE), l = ['Ana', 'Bob', 'Ana'].map(n => new Client(salon, n)); salon.exemple();
  assert.deepEqual(l[0].derniere('room')!.joueurs.map(j => j.nom), ['Ana', 'Bob', 'Ana 2', 'Vico']);
  salon.recevoir(l[1].m, { t: 'lancer', jeu });
  assert.equal(l[2].derniere('partie')!.joueurs.length, 4);
  for (const c of l) salon.recevoir(c.m, { t: 'pret' });
  await jusqua(() => l.every(c => c.fini()), 9000);
  const fins = l.map(c => (c.derniere('etape')!.evs.find(e => e.quoi === 'fin') as unknown as { gagnants: number[] }).gagnants); assert.deepEqual(fins[0], fins[1]); assert.deepEqual(fins[1], fins[2]);
  assert.equal(l[0].derniere('room')!.joueurs.reduce((a, j) => a + j.victoires, 0), fins[0].length);
  for (const c of l) c.recu = [c.derniere('partie')!];
  salon.recevoir(l[0].m, { t: 'pret' }); salon.recevoir(l[1].m, { t: 'pret' });              // le troisième ne répond pas : la revanche part sans lui
  await jusqua(() => l[2].derniere('fermee') !== undefined && l[0].derniere('etape') !== undefined); assert.equal(l[0].derniere('partie')!.joueurs.length, 3);
  for (const c of l) salon.recevoir(c.m, { t: 'quitter' });
  assert.ok(ferme);
});

test('une coupure : la place attend, on retrouve la partie ; sinon elle continue sans lui', async () => {
  const salon = new Salon('1', undefined, Math.random, { ...VITE, tour: 5000, images: 5000 }), a = new Client(salon, 'A', false), b = new Client(salon, 'B', false), c = new Client(salon, 'C', false);
  salon.recevoir(a.m, { t: 'lancer', jeu: 'cafards' }); for (const x of [a, b, c]) salon.recevoir(x.m, { t: 'pret' });
  salon.perdre(b.m); assert.equal(a.derniere('room')!.joueurs[1].present, false);
  await dort(20); b.recu = []; salon.revenir(b.m, m => b.lire(m, false)); assert.ok(b.derniere('partie')); assert.ok(b.derniere('etape'));
  salon.perdre(b.m); await jusqua(() => a.recu.some(m => m.t === 'etape' && m.evs.some(e => e.quoi === 'depart')));
  assert.equal(a.derniere('room')!.joueurs.length, 2);
  salon.recevoir(c.m, { t: 'cave' }); assert.ok(a.fini(), 'le dernier à table gagne');
});

test('un joueur qui ne répond pas ne bloque pas la table, et on ne triche pas par messages', async () => {
  const salon = new Salon('1', undefined, Math.random, VITE), a = new Client(salon, 'A', false), b = new Client(salon, 'B', false);
  salon.recevoir(a.m, { t: 'lancer', jeu: 'chevrotine' });
  await jusqua(() => a.derniere('etape') !== undefined);                                     // les règles non lues finissent par passer
  const e = a.derniere('etape')!, autre = [a, b][1 - e.attend[0]], n = autre.recu.length;
  salon.recevoir(autre.m, { t: 'coup', a: { faire: 'tirer', sur: 0 } }); assert.equal(autre.recu[n].t, 'refus');
  await jusqua(() => a.derniere('etape')!.n > e.n);
  for (const m of [null, 3, {}, { t: 'chat', texte: 5 }, { t: 'lancer', jeu: '__proto__' }, { t: 'vu', n: 'x' }]) salon.recevoir(a.m, m as never);
  salon.recevoir(a.m, { t: 'quitter' }); salon.recevoir(b.m, { t: 'quitter' });
});

test('le chat : nettoyé, limité, reçu par tous', () => {
  const salon = new Salon('1', undefined, Math.random, VITE), a = new Client(salon, 'A'), b = new Client(salon, 'B');
  salon.recevoir(a.m, { t: 'chat', texte: `  <b>salut</b>\n\n ${'x'.repeat(400)}` });
  const m = b.derniere('chat')!; assert.equal(m.nom, 'A'); assert.equal(m.texte.length, 200); assert.ok(m.texte.startsWith('<b>salut</b> x'));
  salon.recevoir(a.m, { t: 'chat', texte: '   ' }); for (let i = 0; i < 12; i++) salon.recevoir(a.m, { t: 'chat', texte: `${i}` });
  assert.equal(b.recu.filter(x => x.t === 'chat').length, 6); assert.ok(a.derniere('refus'));
  for (const c of [a, b]) salon.recevoir(c.m, { t: 'quitter' });
});

test('la soirée : les quatre jeux à la suite, un score commun, et un dernier', async () => {
  const salon = new Salon('1', undefined, Math.random, VITE), l = ['A', 'B'].map(n => new Client(salon, n)); salon.exemple();
  salon.recevoir(l[0].m, { t: 'soiree' });
  for (const [i, jeu] of SOIREE.entries()) {
    await jusqua(() => l.every(c => c.derniere('partie')?.jeu === jeu)); assert.deepEqual(l[0].derniere('partie')!.soiree, { i, total: 4 });
    for (const c of l) salon.recevoir(c.m, { t: 'pret' });
    await jusqua(() => l.every(c => c.derniere('points')?.i === i), 9000);
    const p = l[0].derniere('points')!; assert.equal(p.suivant, SOIREE[i + 1] ?? null); assert.equal(Math.max(...p.rangs.map(r => r.gain)), 3); assert.ok(p.rangs.every((r, k) => !k || r.points <= p.rangs[k - 1].points));
    if (i === 1) continue;                                                                    // un entracte où personne ne répond : on enchaîne quand même
    for (const c of l) salon.recevoir(c.m, { t: 'pret' });
  }
  const f = l[1].derniere('finale')!; assert.equal(f.rangs.length, 3); assert.ok(f.derniers.every(x => x !== f.rangs[0].place));
  const s = l[0].derniere('room')!; assert.equal(s.table, null); assert.equal(Object.values(s.souvenirs.parties).reduce((a, b) => a + b), 4); assert.ok(s.souvenirs.morts >= 4);
  salon.recevoir(l[0].m, { t: 'cave' }); assert.deepEqual(l[0].derniere('room')!.joueurs.map(j => j.libre), [true, false, true]);
  for (const c of l) salon.recevoir(c.m, { t: 'quitter' });
});

test('la soirée continue si quelqu’un part, et s’arrête s’il ne reste personne en face', async () => {
  const salon = new Salon('1', undefined, Math.random, VITE), l = ['A', 'B', 'C'].map(n => new Client(salon, n));
  salon.recevoir(l[0].m, { t: 'soiree' }); for (const c of l) salon.recevoir(c.m, { t: 'pret' });
  await jusqua(() => l[0].derniere('points') !== undefined, 9000);
  salon.recevoir(l[2].m, { t: 'cave' }); await jusqua(() => l[0].derniere('partie')!.jeu === SOIREE[1]); assert.equal(l[0].derniere('partie')!.joueurs.length, 2);
  salon.recevoir(l[1].m, { t: 'quitter' }); assert.ok(l[0].derniere('fermee')); assert.equal(l[0].derniere('room')!.table, null);
  salon.recevoir(l[0].m, { t: 'quitter' }); salon.recevoir(l[2].m, { t: 'quitter' });
});

test('les gestes, les fantômes et les allures : vérifiés, limités', async () => {
  const salon = new Salon('1', undefined, Math.random, { ...VITE, tour: 5000, images: 5000 }), l = ['A', 'B', 'C'].map(n => new Client(salon, n, false)), nb = (c: Client, t: string): number => c.recu.filter(x => x.t === t).length;
  assert.equal(new Set(l[0].derniere('room')!.joueurs.map(j => j.allure.tete)).size, 3);
  salon.recevoir(l[0].m, { t: 'allure', allure: { tete: 1, tenue: 2, mains: 3 } }); assert.deepEqual(l[1].derniere('room')!.joueurs[0].allure, { tete: 1, tenue: 2, mains: 3 });
  for (const a of [null, 4, {}, { tete: 99, tenue: 0, mains: 0 }, { tete: '1', tenue: 0, mains: 0 }]) salon.recevoir(l[0].m, { t: 'allure', allure: a } as never); assert.equal(l[1].derniere('room')!.joueurs[0].allure.tete, 1);
  salon.recevoir(l[0].m, { t: 'geste', g: 'rire' }); assert.equal(nb(l[1], 'geste'), 0, 'pas de geste hors de la table');
  salon.recevoir(l[0].m, { t: 'lancer', jeu: 'chevrotine' }); for (const c of l) salon.recevoir(c.m, { t: 'pret' });
  for (const d of [{ g: 'doigt', sur: 0 }, { g: 'doigt', sur: 9 }, { g: 'doigt' }, { g: 'danse' }]) salon.recevoir(l[0].m, { t: 'geste', ...d } as never); assert.equal(nb(l[1], 'geste'), 0);
  for (let i = 0; i < 9; i++) salon.recevoir(l[0].m, { t: 'geste', g: 'doigt', sur: 2 }); assert.equal(nb(l[1], 'geste'), 4); assert.deepEqual(l[1].derniere('geste'), { t: 'geste', de: 0, g: 'doigt', sur: 2 });
  salon.recevoir(l[1].m, { t: 'hante', h: 'lampe' }); assert.equal(nb(l[0], 'hante'), 0, 'un vivant ne hante personne');
  for (const c of l) salon.recevoir(c.m, { t: 'quitter' });
});
