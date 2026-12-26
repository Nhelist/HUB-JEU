// Une partie à plusieurs : la page reçoit ce que raconte la room, le montre, et renvoie nos coups.
import { $, type Interface } from '../interface';
import type { NomJeu } from '../multi/jeu';
import type { Demande, Nouvelle } from '../multi/salon';
import { demander, demarrer } from '../partie';
import type { Regie } from '../regie';
import { son } from '../son';
import { TableCafards, TableMenteur } from './cartes';
import { TableChevrotine } from './chevrotine';
import { TableDoigts } from './doigts';
import { TablePuits } from './puits';
import { TableSaignee } from './saignee';
import type { Salle } from './salle';

type Recu = Nouvelle | { t: 'arrivee'; nom: string };
type Etape = Extract<Nouvelle, { t: 'etape' }>;
type Partie = Extract<Nouvelle, { t: 'partie' }>;
const TABLES: Record<NomJeu, new (r: Regie) => Salle> = { cafards: TableCafards, menteur: TableMenteur, chevrotine: TableChevrotine, saignee: TableSaignee, doigts: TableDoigts, puits: TablePuits };
const ENTRER: Record<NomJeu, string> = { cafards: 'S’attabler', menteur: 'S’asseoir', chevrotine: 'S’asseoir', saignee: 'S’allonger', doigts: 'Poser les mains', puits: 'S’approcher' };
const jeu = (new URLSearchParams(location.search).get('jeu') ?? 'chevrotine') as NomJeu;

// ---------- le fil avec la cave
const envoyer = (d: Demande | { t: 'sortir' } | { t: 'pretARecevoir' }): void => parent.postMessage({ hub: d }, '*');
const file: Recu[] = [];
let reveil: (() => void) | null = null;
addEventListener('message', e => {
  const n = (e.data as { hub?: Recu } | null)?.hub;
  if (e.source !== parent || !n) return;
  if (n.t === 'prets') prets(n); else file.push(n);
  if (n.t === 'etape' || n.t === 'fermee') commencer();
  reveil?.();
});
async function suivante(): Promise<Recu> { while (!file.length) await new Promise<void>(ok => { reveil = ok; }); return file.shift()!; }

let commencer: () => void = () => {};
const commence = new Promise<void>(ok => { commencer = ok; });
let partie: Partie, regie: Regie, ui: Interface, table: Salle;
let attente: ((t: string) => void) | null = null;
function prets(n: Extract<Nouvelle, { t: 'prets' }>): void {
  const l = partie?.joueurs.filter((_, s) => !n.prets[s] && s !== partie.moi).map(j => j.nom) ?? [];
  attente?.(l.length ? `On attend ${l.join(' et ')}.` : 'Tout le monde est là.');
}

// ---------- la partie
let derniere: Etape | null = null, enCours = false, aNous = false, finTour = 0, courante: Etape | null = null;
function afficher(): void {
  if (!courante) return;
  const e = courante.vue, [titre, droite] = table.titre(e), reste = aNous ? Math.ceil((finTour - performance.now()) / 1000) : 99;
  table.compteur.tableau(reste <= 20 && reste >= 0 ? 'À toi, vite' : titre, reste <= 20 && reste >= 0 ? `${reste}` : droite, partie.joueurs.map((_, s) => ({ nom: table.nom(s), actif: courante!.attend.includes(s), ...table.ligne(e, s) })));
}
setInterval(() => { if (aNous && finTour - performance.now() < 21_000) afficher(); }, 1000);

/** Sur un téléphone, le moniteur posé sur la table est trop petit : on le montre aussi en bas de l'écran. */
function petitEcran(): HTMLElement { const c = table.compteur.texture.image as HTMLCanvasElement; c.className = 'moniteur'; c.setAttribute('aria-hidden', 'true'); return c; }

function installer(p: Partie): void { partie = p; table.installer(p.joueurs, p.moi); }
/** Attend que le geste en cours chez nous soit fini avant de montrer la suite. */
async function libre(): Promise<void> { while (ui.occupe) await regie.attendre(0.05); }

function offrir(n: Etape): void {
  const oui = n.attend.includes(partie.moi);
  if (oui && !aNous) finTour = performance.now() + n.secondes * 1000;
  aNous = oui;
  if (oui) table.choisir(n.vue, a => { aNous = false; envoyer({ t: 'coup', a }); }); else ui.poser([]);
  afficher();
}

async function etape(n: Etape): Promise<void> {
  const debut = !enCours; derniere = n;
  // quelqu'un d'autre a choisi pendant qu'on réfléchit : on ne nous coupe pas
  if (enCours && aNous && n.evs.length && n.evs.every(x => x.quoi === 'pret') && n.attend.includes(partie.moi)) { courante = n; for (const ev of n.evs) await table.jouer(ev, n.vue, n.evs); envoyer({ t: 'vu', n: n.n }); return; }
  await libre(); ui.poser([]); aNous = false;
  if (regie.grosPlan) { regie.grosPlan = false; const [p, c] = table.plan.vues.jeu; await regie.aller({ par: [p], vers: [c], duree: 0.4, marche: false }, 60); }
  if (!n.evs.length) { table.installer(partie.joueurs, partie.moi); table.remettre(n.vue); enCours = true; courante = n; table.dire('Te revoilà.', 2000); }
  else {
    if (debut) { $('#choix').hidden = true; table.debut(n.vue); enCours = true; courante = { ...n, attend: [] }; }
    await ui.scene(async () => {
      for (const ev of n.evs) {
        if (ev.quoi === 'depart') { const { qui } = ev as unknown as { qui: number }; table.dire(`${table.nom(qui)} a quitté la table.`, 2600); await table.partir(qui); table.oublierJoueur(qui); }
        else if (ev.quoi === 'fin') { courante = n; afficher(); await finir((ev as unknown as { gagnants: number[] }).gagnants); }
        else {
          courante = { ...n, attend: [] }; await table.jouer(ev, n.vue, n.evs);
          if (ev.quoi === 'mort' && (ev as unknown as { qui: number }).qui === partie.moi && !n.evs.some(x => x.quoi === 'fin')) { table.dire('C’est fini pour toi. Reste, et regarde.', 3600); await regie.attendre(1.6); }
        }
        afficher();
      }
    });
  }
  courante = n; envoyer({ t: 'vu', n: n.n });
  if (n.evs.some(x => x.quoi === 'fin')) return;
  offrir(n);
  const a = n.attend[0];
  if (!aNous && n.attend.length === 1 && a !== undefined) table.dire(`${table.nom(a)} réfléchit.`, 2600);
}

async function finir(gagnants: number[]): Promise<void> {
  enCours = false; table.attention(null);
  const moi = gagnants.includes(partie.moi), noms = gagnants.map(s => (s === partie.moi ? 'toi' : table.nom(s))).join(' et ');
  if (moi) son.sonnette(); else son.rire();
  table.dire('', 0); await regie.attendre(1);
  if (jeu === 'puits' && courante) {                         // personne n'est éliminé avant la fin : le puits se paie sur le plus pauvre
    const { sac, parti } = courante.vue as { sac: number[]; parti: boolean[] }, la = sac.map((_, s) => s).filter(s => !parti[s]), bas = Math.min(...la.map(s => sac[s]));
    for (const s of la) if (sac[s] === bas && !gagnants.includes(s)) { table.dire(s === partie.moi ? 'Le puits se paie sur toi.' : `Le puits se paie sur ${table.nom(s)}.`, 2600); if (s !== partie.moi) await table.affaisser(s); else await regie.attendre(2); }
  }
  const titre = moi ? (gagnants.length > 1 ? `Égalité : ${noms}.` : 'Tu es le dernier à table.\nTu gagnes.') : `${gagnants.length > 1 ? 'Égalité' : 'Vainqueur'} : ${noms}.`;
  const texte = jeu === 'puits' && moi && gagnants.length === 1 ? 'Personne n’a plus d’or que toi.\nTu gagnes.' : titre;
  void demander(texte, 'Rejouer', 'Retourner à la cave').then(r => {
    if (r) { envoyer({ t: 'sortir' }); return; }
    attente = t => table.dire(t, 0); table.dire('On attend les autres.', 0); envoyer({ t: 'pret' });
  });
}

async function traiter(n: Recu): Promise<void> {
  switch (n.t) {
    case 'partie': if (enCours) partie = n; else { attente = null; $('#choix').hidden = true; installer(n); } return;
    case 'etape': return etape(n);
    case 'refus': son.refus(); table.dire(n.texte); if (derniere && enCours && !ui.occupe) offrir(derniere); return;
    case 'arrivee': table.dire(`${n.nom} attend dans la cave.`, 3000); return;
    case 'fermee': $('#choix').hidden = true; await libre(); table.dire('La table est finie. Retour à la cave.', 0); await regie.attendre(2); envoyer({ t: 'sortir' });
  }
}

async function ouvrir(): Promise<void> {
  if (parent === window || !(jeu in TABLES)) { location.replace('index.html'); return; }
  envoyer({ t: 'pretARecevoir' });
  let n = await suivante(); while (n.t !== 'partie') n = await suivante();
  partie = n;
  await demarrer({
    regles: { jeu, joueurs: n.joueurs.length, entrer: ENTRER[jeu] },
    table: r => new TABLES[jeu](r), vue: 'jeu', champ: 60,
    ensemble: { commence, attendre: poste => { attente = t => poste.patienter(t); poste.patienter('On attend les autres.'); envoyer({ t: 'pret' }); return commence; } },
    pret: s => { ({ regie, ui, table } = s); table.ui = ui; installer(partie); $('#jeu').append(petitEcran()); },
    accueil: () => { attente = null; table.dire(partie.joueurs.length === 2 ? 'Vous n’êtes que deux.' : `Vous êtes ${partie.joueurs.length} à table.`, 2600); },
    jouer: async () => { for (;;) await traiter(await suivante()); },
    essai: () => ({ partie, courante, aNous, enCours, file: file.length }),
  });
}
void ouvrir();
