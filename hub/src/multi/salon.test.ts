import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JEUX, type NomJeu } from './jeu.ts';
import { DELAIS, Salon, type Membre, type Nouvelle } from './salon.ts';

const VITE = { ...DELAIS, regles: 200, rejouer: 60, tour: 40, images: 50, retour: 60, robot: 0 };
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
