import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { WebSocket } from 'ws';
import { creerServeur } from './index.ts';

const ouverts: WebSocket[] = [];
type M = Record<string, unknown> & { t: string };
async function client(port: number, origine?: string) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/salon`, origine ? { origin: origine } : {}), recu: M[] = [];
  ouverts.push(ws);
  ws.on('message', d => recu.push(JSON.parse(String(d)) as M));
  await new Promise((ok, non) => { ws.on('open', ok); ws.on('error', non); });
  const attendre = async (t: string, bon: (m: M) => boolean = () => true): Promise<M> => { for (let i = 0; i < 400; i++) { const m = recu.find(x => x.t === t && bon(x)); if (m) return m; await new Promise(ok => setTimeout(ok, 5)); } throw new Error(`pas reçu : ${t} ${JSON.stringify(recu).slice(0, 300)}`); };
  return { ws, recu, attendre, dire: (m: object | string) => ws.send(typeof m === 'string' ? m : JSON.stringify(m)) };
}

test('deux navigateurs se rejoignent par un code, parlent, jouent, et l’un revient après une coupure', async () => {
  const d = mkdtempSync(join(tmpdir(), 'hub-')); writeFileSync(join(d, 'index.html'), '<p>bonjour</p>'); writeFileSync(join(d, '..', 'secret.json'), '{}');
  const s = creerServeur(d).listen(0); await new Promise(ok => s.once('listening', ok)); const port = (s.address() as AddressInfo).port;
  try {
    assert.equal(await (await fetch(`http://127.0.0.1:${port}/`)).text(), '<p>bonjour</p>');
    assert.deepEqual(await (await fetch(`http://127.0.0.1:${port}/enligne.json`)).json(), { hub: true });
    for (const path of ['/../secret.json', '/%2e%2e/secret.json', '/..%2fsecret.json', '/%', '/rien.html', '/.git']) { const code = await new Promise(ok => request({ port, host: '127.0.0.1', path }, r => { r.resume(); ok(r.statusCode); }).end()); assert.ok(code === 404 || code === 400, `${path} : ${code}`); }
    await assert.rejects(client(port, 'https://ailleurs.example'));

    const a = await client(port, `http://127.0.0.1:${port}`); a.dire('pas du json'); a.dire({ t: 'entrer', nom: 'Ana' });
    const { code } = await a.attendre('bienvenue');
    const b = await client(port); b.dire({ t: 'entrer', nom: 'Bob', code: '0000' }); await b.attendre('erreur'); b.dire({ t: 'entrer', nom: 'Bob', code });
    const { jeton } = await b.attendre('bienvenue'); await a.attendre('room', m => (m['joueurs'] as unknown[]).length === 2);
    b.dire({ t: 'chat', texte: 'on est là' }); assert.equal((await a.attendre('chat'))['nom'], 'Bob');
    a.dire({ t: 'exemple' }); a.dire({ t: 'lancer', jeu: 'puits' }); await b.attendre('partie'); a.dire({ t: 'pret' }); b.dire({ t: 'pret' });
    const etape = await a.attendre('etape'); const [tour] = etape['attend'] as number[]; assert.ok(tour === 0 || tour === 1); assert.equal((a.recu.filter(m => m.t === 'room').at(-1)!['joueurs'] as unknown[]).length, 2, 'pas de joueur d’exemple en ligne');
    b.ws.terminate(); await a.attendre('room', m => (m['joueurs'] as { present: boolean }[]).some(j => !j.present));
    const faux = await client(port); faux.dire({ t: 'revenir', code, jeton: 'faux' }); await faux.attendre('erreur');
    const b2 = await client(port); b2.dire({ t: 'revenir', code, jeton }); await b2.attendre('etape'); (tour ? b2 : a).dire({ t: 'coup', a: { faire: 'tourner' } });
    for (const x of [a, b2]) await x.attendre('etape', m => (m['evs'] as { quoi: string }[]).some(e => e.quoi === 'or' || e.quoi === 'avertissement'));
    a.dire({ t: 'quitter' }); await b2.attendre('etape', m => (m['evs'] as { quoi: string }[]).some(e => e.quoi === 'fin')); b2.dire({ t: 'quitter' });
    const c = await client(port); c.dire({ t: 'entrer', nom: 'Cid', code }); await c.attendre('erreur');
  } finally { for (const w of ouverts) w.terminate(); s.close(); s.closeAllConnections(); }
});

test('le site n’est pas renvoyé deux fois, et l’hébergeur peut se placer devant', async () => {
  const d = mkdtempSync(join(tmpdir(), 'hub-')); writeFileSync(join(d, 'index.html'), '<p>bonjour</p>');
  const s = creerServeur(d).listen(0); await new Promise(ok => s.once('listening', ok)); const port = (s.address() as AddressInfo).port;
  try {
    const marque = (await fetch(`http://127.0.0.1:${port}/`)).headers.get('etag'); assert.ok(marque);
    assert.equal((await fetch(`http://127.0.0.1:${port}/`, { headers: { 'if-none-match': marque } })).status, 304);
    const derriere = new WebSocket(`ws://127.0.0.1:${port}/salon`, { origin: 'https://redroom.example', headers: { 'x-forwarded-host': 'redroom.example' } }); ouverts.push(derriere);
    await new Promise((ok, non) => { derriere.on('open', ok); derriere.on('error', non); });
  } finally { for (const w of ouverts) w.terminate(); s.close(); s.closeAllConnections(); }
});

test('une même adresse ne peut pas essayer tous les codes', async () => {
  const d = mkdtempSync(join(tmpdir(), 'hub-')); writeFileSync(join(d, 'index.html'), 'x');
  const s = creerServeur(d).listen(0); await new Promise(ok => s.once('listening', ok)); const port = (s.address() as AddressInfo).port;
  try {
    for (let i = 0; i < 6; i++) { const c = await client(port); for (let k = 0; k < 10; k++) c.dire({ t: 'entrer', nom: 'Max', code: 'abcd' }); await new Promise(ok => setTimeout(ok, 80)); }
    const c = await client(port); c.dire({ t: 'entrer', nom: 'Max' }); assert.match(String((await c.attendre('erreur'))['texte']), /Trop de codes/);
  } finally { for (const w of ouverts) w.terminate(); s.close(); s.closeAllConnections(); }
});
