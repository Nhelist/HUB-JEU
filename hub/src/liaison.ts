// Le lien avec la room. En ligne, il passe par le serveur ; dans l'aperçu sans serveur, la room tourne ici même, avec des joueurs d'exemple.
import { Salon, type Demande, type Membre, type Nouvelle } from './multi/salon';

export interface Liaison {
  readonly code: string;
  /** Vrai quand de vrais amis peuvent venir. */
  readonly enLigne: boolean;
  envoyer(d: Demande): void;
  /** Aperçu seulement : fait venir ou renvoie un joueur d'exemple. */
  exemple?(place?: number): void;
  quitter(): void;
}
export interface Ecoute { nouvelle: (n: Nouvelle | { t: 'dehors' }) => void; /** Vrai quand le lien est rétabli. */ lien: (oui: boolean) => void }

let serveur: Promise<boolean> | null = null;
/** Y a-t-il un serveur derrière cette page ? Demandé une seule fois. */
export function serveurPresent(): Promise<boolean> {
  return serveur ??= fetch('enligne.json', { cache: 'no-store' }).then(async r => r.ok && ((await r.json()) as { hub?: boolean }).hub === true).catch(() => false);
}

/** Ouvre une room (`code` nul) ou en rejoint une. Lève une erreur dont le texte peut être montré. */
export async function relier(nom: string, code: string | null, e: Ecoute): Promise<Liaison> {
  return await serveurPresent() ? enLigne(nom, code, e) : ici(nom, code, e);
}

function ici(nom: string, code: string | null, e: Ecoute): Liaison {
  const salon = new Salon(code ?? String(1000 + Math.floor(Math.random() * 9000)));
  // les réponses arrivent toujours un peu après, comme sur le réseau
  const m: Membre = salon.entrer(nom, n => { const x = structuredClone(n); queueMicrotask(() => e.nouvelle(x)); })!;
  if (code) salon.exemple();
  return { code: salon.code, enLigne: false, envoyer: d => { const x = structuredClone(d); queueMicrotask(() => salon.recevoir(m, x)); }, exemple: p => salon.exemple(p), quitter: () => salon.sortir(m) };
}

/** La place gardée au chaud : si la page est rechargée par erreur, on retrouve sa chaise. */
const CLEF = 'hub.place';
function garder(c: { code: string; jeton: string } | null): void { try { if (c) sessionStorage.setItem(CLEF, JSON.stringify(c)); else sessionStorage.removeItem(CLEF); } catch { /* navigation privée */ } }
function gardee(): { code: string; jeton: string } | null { try { return JSON.parse(sessionStorage.getItem(CLEF) ?? 'null') as { code: string; jeton: string } | null; } catch { return null; } }

/** Reprend la place qu'on avait avant de recharger la page, ou rend null. */
export async function retrouver(e: Ecoute): Promise<Liaison | null> {
  const c = gardee();
  if (!c || !await serveurPresent()) return null;
  try { return await enLigne('', null, e, c); } catch { garder(null); return null; }
}

type Accueil = { t: 'bienvenue'; code: string; jeton: string } | { t: 'erreur'; texte: string };
const ESSAIS = 10;

function enLigne(nom: string, code: string | null, e: Ecoute, avant: { code: string; jeton: string } | null = null): Promise<Liaison> {
  const adresse = new URL('salon', location.href); adresse.protocol = adresse.protocol === 'https:' ? 'wss:' : 'ws:'; adresse.search = adresse.hash = '';
  return new Promise((ok, non) => {
    let ws: WebSocket, fini = false, clef = avant, essais = 0, entre = false;
    const attente: string[] = [];
    const brancher = (): void => {
      let accueilli = false;
      ws = new WebSocket(adresse);
      ws.onopen = () => ws.send(JSON.stringify(clef ? { t: 'revenir', ...clef } : { t: 'entrer', nom, code }));
      ws.onmessage = ev => {
        const n = JSON.parse(String(ev.data)) as Nouvelle | Accueil;
        if (n.t === 'erreur') { fini = true; ws.close(); garder(null); if (entre) { e.nouvelle({ t: 'refus', texte: n.texte }); e.nouvelle({ t: 'dehors' }); } else non(new Error(n.texte)); return; }
        if (n.t !== 'bienvenue') { e.nouvelle(n); return; }
        const retour = entre;
        accueilli = true; essais = 0; entre = true; clef = { code: n.code, jeton: n.jeton }; garder(clef);
        for (const m of attente.splice(0)) ws.send(m);
        if (retour) { e.lien(true); return; }
        ok({
          code: n.code, enLigne: true,
          envoyer: d => { const m = JSON.stringify(d); if (ws.readyState === WebSocket.OPEN && accueilli) ws.send(m); else if (attente.length < 20) attente.push(m); },
          quitter: () => { fini = true; garder(null); if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 'quitter' })); ws.close(); },
        });
      };
      ws.onclose = () => {
        accueilli = false;
        if (fini) return;
        if (!entre) { fini = true; non(new Error('Personne ne répond. Vérifie ta connexion.')); return; }
        if (essais === 0) e.lien(false);
        if (++essais > ESSAIS) { fini = true; e.nouvelle({ t: 'refus', texte: 'La connexion est perdue.' }); e.nouvelle({ t: 'dehors' }); return; }
        setTimeout(brancher, Math.min(8000, 400 * 1.7 ** essais));
      };
    };
    brancher();
  });
}
