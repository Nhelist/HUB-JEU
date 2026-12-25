// Le serveur de Red Room : il donne les pages du jeu, et relie les joueurs d'une même room.
// Il garde tout en mémoire : ni compte, ni base de données. Un redémarrage ferme les rooms.
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { WebSocketServer, type WebSocket } from 'ws';
import { nettoyer, Salon, type Demande, type Membre, type Nouvelle } from '../src/multi/salon.ts';

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' };
const COMPRESSE = new Set(['.html', '.js', '.css', '.json', '.svg']);
const ROOMS_MAX = 500, ECHECS_MAX = 12, MESSAGES_MAX = 40;
/** Codes faux acceptés d'une même adresse en dix minutes : personne ne peut essayer tous les codes. */
const ECHECS_ADRESSE = 60, DIX_MINUTES = 600_000;

/** L'adresse du joueur. Derrière un hébergeur, c'est lui qui la donne, en dernier dans la liste. */
const adresse = (req: IncomingMessage): string => String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1)!.trim() || (req.socket.remoteAddress ?? '?');
/** Une page étrangère ne peut pas se brancher : l'origine doit être notre site, ou une adresse de ORIGINES. */
function notrePage(req: IncomingMessage): boolean {
  const { origin } = req.headers;
  if (!origin) return true;
  try {
    const { host } = new URL(origin), permis = [req.headers.host, ...String(req.headers['x-forwarded-host'] ?? '').split(','), ...(process.env['ORIGINES'] ?? '').split(',')];
    return permis.some(x => x?.trim() === host);
  } catch { return false; }
}

interface Ouvert { salon: Salon; jetons: Map<string, Membre> }

export function creerServeur(dossier: string): Server {
  const rooms = new Map<string, Ouvert>(), cache = new Map<string, { corps: Buffer; gz: Buffer | null; type: string; marque: string }>(), faux = new Map<string, number>();
  const oubli = setInterval(() => faux.clear(), DIX_MINUTES); oubli.unref();

  // ---------- les pages
  const serveur = createServer(async (req, res) => {
    const securite = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'SAMEORIGIN' };
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, securite).end(); return; }
    let chemin: string;
    try { chemin = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname); } catch { res.writeHead(400, securite).end(); return; }
    if (chemin === '/enligne.json') { res.writeHead(200, { ...securite, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end('{"hub":true}'); return; }
    if (chemin.endsWith('/')) chemin += 'index.html';
    const fichier = normalize(join(dossier, chemin)), ext = extname(fichier);
    if (!fichier.startsWith(dossier + sep) || !(ext in TYPES)) { res.writeHead(404, securite).end('Introuvable'); return; }
    try {
      let f = cache.get(fichier);
      if (!f) { const corps = await readFile(fichier); f = { corps, gz: COMPRESSE.has(ext) ? gzipSync(corps) : null, type: TYPES[ext], marque: `"${createHash('sha1').update(corps).digest('base64url')}"` }; cache.set(fichier, f); }
      const gz = f.gz && /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? '')), corps = gz ? f.gz! : f.corps;
      // déjà chez le joueur, et rien n'a changé : on ne renvoie pas le fichier
      if (req.headers['if-none-match']?.includes(f.marque)) { res.writeHead(304, { ...securite, ETag: f.marque, 'Cache-Control': 'no-cache' }).end(); return; }
      const image = ext === '.webp' || ext === '.woff2' || ext === '.mp3';
      res.writeHead(200, { ...securite, 'Content-Type': f.type, 'Content-Length': corps.length, ETag: f.marque, 'Cache-Control': image ? 'public, max-age=86400' : 'no-cache', Vary: 'Accept-Encoding', ...(gz ? { 'Content-Encoding': 'gzip' } : {}) });
      res.end(req.method === 'HEAD' ? undefined : corps);
    } catch { res.writeHead(404, securite).end('Introuvable'); }
  });

  // ---------- les joueurs
  const prises = new WebSocketServer({ noServer: true, maxPayload: 4096 });
  serveur.on('upgrade', (req, socket, tete) => {
    if (req.url?.split('?')[0] !== '/salon' || !notrePage(req)) { socket.destroy(); return; }
    prises.handleUpgrade(req, socket, tete, ws => brancher(ws, adresse(req)));
  });

  function ouvrir(): Ouvert | null {
    if (rooms.size >= ROOMS_MAX) return null;
    let code: string;
    do code = String(randomInt(1000, 10000)); while (rooms.has(code));
    const o: Ouvert = { salon: new Salon(code, () => { rooms.delete(code); }), jetons: new Map() };
    rooms.set(code, o);
    return o;
  }

  function brancher(ws: WebSocket, ip: string): void {
    let ici: { o: Ouvert; m: Membre } | null = null, echecs = 0, recents = 0, vivant = true;
    const envoyer = (m: Nouvelle | object): void => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m)); };
    const battement = setInterval(() => { if (!vivant) { ws.terminate(); return; } vivant = false; ws.ping(); }, 20_000), compteur = setInterval(() => { recents = 0; }, 2000);
    ws.on('pong', () => { vivant = true; });
    ws.on('error', () => ws.terminate());
    ws.on('close', () => { clearInterval(battement); clearInterval(compteur); if (ici && ici.m.envoyer === envoyer) ici.o.salon.perdre(ici.m); });
    ws.on('message', brut => {
      if (++recents > MESSAGES_MAX) { ws.close(1008); return; }
      let d: Demande | { t: 'entrer'; nom: unknown; code: unknown } | { t: 'revenir'; code: unknown; jeton: unknown };
      try { d = JSON.parse(String(brut)); } catch { return; }
      if (!d || typeof d !== 'object') return;
      if (ici) { if (d.t !== 'entrer' && d.t !== 'revenir' && d.t !== 'exemple') { ici.o.salon.recevoir(ici.m, d); if (d.t === 'quitter') { for (const [j, m] of ici.o.jetons) if (m === ici.m) ici.o.jetons.delete(j); ici = null; } } return; }
      if (d.t === 'revenir') {
        const o = rooms.get(String(d.code)), m = o?.jetons.get(String(d.jeton));
        if (!o || !m || !o.salon.assis(m)) { envoyer({ t: 'erreur', texte: 'La room est fermée.' }); return; }
        ici = { o, m }; envoyer({ t: 'bienvenue', code: o.salon.code, jeton: d.jeton }); o.salon.revenir(m, envoyer);
      } else if (d.t === 'entrer') {
        const nom = nettoyer(d.nom, 16);
        if (!nom) { envoyer({ t: 'erreur', texte: 'Il me faut un nom.' }); return; }
        if ((faux.get(ip) ?? 0) >= ECHECS_ADRESSE) { envoyer({ t: 'erreur', texte: 'Trop de codes faux. Reviens plus tard.' }); ws.close(1008); return; }
        const o = d.code === null || d.code === undefined ? ouvrir() : rooms.get(String(d.code));
        if (!o) { envoyer({ t: 'erreur', texte: d.code ? 'Personne n’attend derrière ce code.' : 'Toutes les caves sont pleines. Réessaie plus tard.' }); if (d.code) faux.set(ip, (faux.get(ip) ?? 0) + 1); if (++echecs >= ECHECS_MAX) ws.close(1008); return; }
        const m = o.salon.pleine ? null : o.salon.entrer(nom, null);
        if (!m) { envoyer({ t: 'erreur', texte: 'Les quatre chaises sont prises.' }); return; }
        const jeton = randomBytes(16).toString('hex');
        o.jetons.set(jeton, m); ici = { o, m };
        envoyer({ t: 'bienvenue', code: o.salon.code, jeton }); o.salon.revenir(m, envoyer);
      }
    });
  }
  return serveur;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env['PORT'] ?? 8080);
  const dossier = fileURLToPath(new URL('../dist', import.meta.url));
  if (!existsSync(join(dossier, 'index.html'))) { console.error('Le site n’est pas construit. Lance d’abord : npm run build'); process.exit(1); }
  const serveur = creerServeur(dossier).listen(port, () => console.log(`Red Room est ouvert sur le port ${port}`));
  // l'hébergeur demande l'arrêt : on finit proprement, sans attendre les joueurs
  for (const s of ['SIGTERM', 'SIGINT'] as const) process.on(s, () => { serveur.close(() => process.exit(0)); serveur.closeAllConnections(); setTimeout(() => process.exit(0), 1500).unref(); });
  // une erreur imprévue dans une room ne doit pas fermer toutes les autres
  process.on('uncaughtException', e => console.error('Erreur imprévue', e));
}
