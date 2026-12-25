import { $, type Interface, type Objet } from '../interface';
import { demander, demarrer, record } from '../partie';
import type { Regie } from '../regie';
import { nomGarde } from '../reglages';
import { son } from '../son';
import { avancer, consignes, CONSIGNES, decale, ERREURS_MAX, nouvelleNuit, patience, repondre, type Appel, type Etat, type Faute } from './regles';
import { Standard } from './table';

const alea = Math.random, rouge = $('#rouge'), moi = nomGarde(), RECORD = 'hub.standard';
let regie: Regie, ui: Interface, table: Standard, e: Etat;
let enLigne: Appel | null = null, occupe = false, fini: (() => void) | null = null, sonnerie = 0;
const dire = (t: string, duree?: number) => ui.dire(t, duree), attendre = (s: number) => regie.attendre(s);

const FAUTES: Record<Faute, string> = {
  mauvaise: 'Mauvais numéro. Quelqu’un crie au bout du fil.', coupe: 'Tu as coupé quelqu’un de vivant.', attente: 'Plus personne au bout du fil.',
  treize: 'Le 13 a décroché. Il n’a rien dit.', mort: 'Cette ligne est morte. Elle sait où tu es, maintenant.', versMort: 'Ça décroche. Chez les morts.', soi: 'Il s’appelait lui-même. Il a ri.', nom: 'C’était lui.',
};
const REUSSITES = ['« Merci. »', 'Ça sonne. On décroche.', '« Enfin. »', 'Un souffle, puis deux voix.', '« C’est toi ? »'];

function feuille(): void {
  const c = consignes(e.nuit), avant = consignes(e.nuit - 1).length;
  table.ecrire(`Nuit ${e.nuit}`, `${e.passes} / ${e.objectif}`, c.map(x => CONSIGNES[x].replace('{x}', e.nom)), e.nuit > 1 ? avant : 99);
}
function apres(glissait: boolean): void {
  feuille(); table.menace = e.erreurs / (ERREURS_MAX - 0.5);
  if (!glissait && decale(e) && !e.fin) { table.courant = 0.15; son.gresiller(); void attendre(0.6).then(() => { table.courant = 1; }); dire('Minuit. Les lignes glissent : ajoute un à chaque numéro.', 5200); }
}

function passer(dt: number): void {
  if (!fini || e.fin) return;
  const glissait = decale(e), tenu = enLigne;
  if (occupe) return;                                         // le temps s'arrête pendant qu'on branche
  for (const s of avancer(e, dt, alea)) {
    if (s.quoi === 'sonne') { son.sonnerie(); continue; }
    table.sonner(s.appel.de, null);
    if (s.appel === tenu) { enLigne = null; void table.brancher(0, null); }
    if (s.appel.juste !== null) { son.refus(); dire(FAUTES.attente, 2600); } else if (s.appel === tenu) dire('La voix s’est tue toute seule.', 2400);
    apres(glissait);
  }
  for (const x of e.actifs) if (x !== enLigne) table.sonner(x.de, 1 - x.patience / patience(e.nuit));
  sonnerie -= dt; if (e.actifs.some(x => x !== enLigne) && sonnerie < 0) { son.sonnerie(); sonnerie = 2.4; }
  if (e.fin) fini();
}

async function decrocher(a: Appel): Promise<void> {
  occupe = true; enLigne = a; table.sonner(a.de, null);
  await table.brancher(0, a.de); son.voix(a.piege === 'nom' || a.piege === 'mort' ? 0.6 : 0.85 + (a.de * 37 % 60) / 100, a.texte.length);
  dire(`Ligne ${a.de} : « ${a.texte} »`, 0); occupe = false;
}
async function conclure(prise: number | null): Promise<void> {
  const a = enLigne; if (!a) return;
  occupe = true; const glissait = decale(e);
  if (prise === null) await table.couper(); else { await table.brancher(1, prise); await attendre(0.25); }
  const faute = repondre(e, a, prise); enLigne = null;
  if (faute) {
    son.refus(); regie.trembler(0.012); rouge.style.opacity = '.45'; void regie.animer(1.1, k => { rouge.style.opacity = String(0.45 * (1 - k)); }); dire(FAUTES[faute], 3400);
    if (e.erreurs < ERREURS_MAX) void attendre(0.9).then(() => son.pas());
  } else if (prise === null) dire('La ligne est coupée.', 2000); else { son.accord(); dire(REUSSITES[Math.floor(alea() * REUSSITES.length)], 2200); }
  apres(glissait);
  if (prise !== null) { await attendre(0.5); await Promise.all([table.brancher(0, null), table.brancher(1, null)]); }
  occupe = false;
  if (e.fin) fini?.();
}

/** On touche une prise : décrocher si elle sonne, sinon y envoyer l'appel en cours. */
function toucher(n: number): void {
  if (occupe || e.fin || !fini) return;
  const sonne = e.actifs.find(x => x.de === n && x !== enLigne);
  if (enLigne) { if (n === enLigne.de) { dire(`Ligne ${n} : « ${enLigne.texte} »`, 0); return; } void conclure(n); }
  else if (sonne) void decrocher(sonne);
  else dire('Personne sur cette ligne. Attends qu’une lampe clignote.', 2200);
}

/** Se penche sur la feuille. Les lignes attendent pendant qu'on lit. */
async function lire(): Promise<void> {
  if (occupe || e.fin || !fini) return;
  occupe = true; ui.poser([]); dire('', 0); son.clic();
  const [x, y, z, l] = table.plan.feuille, [p, c] = table.plan.vues['jeu'], recul = l * 0.54 / Math.tan(CHAMP * Math.PI / 360);
  await regie.aller({ par: [[x, y - recul, z]], vers: [[x, y, z]], duree: 0.55, marche: false }, CHAMP);
  await new Promise<void>(ok => ui.poser([{ nom: 'Reposer la feuille', centre: [x, y, z], taille: [l, 0.02, 0.6], style: 'muet', action: ok }]));
  ui.poser([]); await regie.aller({ par: [p], vers: [c], duree: 0.45, marche: false }, CHAMP);
  occupe = false; commandes(); if (enLigne) dire(`Ligne ${enLigne.de} : « ${enLigne.texte} »`, 0);
}

function commandes(): void {
  const { prises, levier, feuille: f } = table.plan;
  ui.poser([
    ...prises.map(([x, y, z], i): Objet => ({ nom: `Ligne ${i + 1}`, centre: [x + 0.012, y, z], taille: [0.21, 0.03, 0.145], style: 'muet', action: () => toucher(i + 1), survol: k => table.survoler(i + 1, k) })),
    { nom: 'Couper', centre: [levier[0], levier[1], 0.06], taille: [0.17, 0.24, 0.15], style: 'muet', action: () => { if (occupe || e.fin) return; if (enLigne) void conclure(null); else dire('Rien à couper pour l’instant.', 1800); } },
    { nom: 'Lire la feuille', centre: [f[0], f[1], f[2]], taille: [f[3], 0.02, f[4]], style: 'muet', action: () => void lire() },
  ]);
}

async function nuit(n: number): Promise<boolean> {
  e = nouvelleNuit(n, moi, alea); enLigne = null; occupe = false; table.menace = 0; table.courant = 1; table.eteindre(); table.barrer(e.morts); feuille(); rouge.style.opacity = '0';
  dire(n === 1 ? 'Une lampe clignote : touche la prise pour répondre, puis celle qu’on te demande.' : consignes(n).length > consignes(n - 1).length ? 'Une consigne de plus sur la feuille. Touche-la pour la lire.' : 'Les mêmes consignes. Plus de lignes.', 6500);
  await attendre(n === 1 ? 2.5 : 3.5); commandes();
  await new Promise<void>(ok => { fini = ok; }); fini = null; ui.poser([]); table.eteindre();
  return e.fin === 'aube';
}

async function pris(): Promise<void> {
  await attendre(1.6); dire('', 0); void table.couper(); son.gresiller(); await attendre(0.7);
  table.sonner(13, 0.6); son.sonnerie(); await attendre(1.3); await table.brancher(0, 13); son.voix(0.45, 34); dire(`Ligne 13 : « ${moi ? `Retourne-toi, ${moi}` : 'Retourne-toi'}. »`, 0); await attendre(2.2);
  table.menace = 1; const [p, c] = table.plan.vues['miroir']; await regie.aller({ par: [p], vers: [c], duree: 1.1, marche: false }, 34); await attendre(1.0);
  table.courant = 0; son.claquer(); regie.trembler(0.05); rouge.style.opacity = '.9'; await attendre(0.35); dire('', 0); regie.noir = 1; son.rire(); await attendre(1.4);
}

async function garde(): Promise<void> {
  for (let n = 1; ; n++) {
    if (await nuit(n)) {
      son.sonnette(); dire('Les lampes s’éteignent. C’est le matin.', 2600); await attendre(2);
      const mieux = record(RECORD, n), r = await demander(`Nuit ${n} terminée.\n${e.erreurs ? `${e.erreurs} erreur${e.erreurs > 1 ? 's' : ''}.` : 'Aucune erreur.'}${mieux ? '\nC’est ton record.' : ''}`, 'Nuit suivante', 'Raccrocher');
      if (r === 1) return;
    } else {
      await pris();
      await demander(`Ta ligne est barrée.${n > 1 ? `\nTu as tenu ${n - 1} nuit${n > 2 ? 's' : ''}.` : ''}`, 'Reprendre le casque');
      const [p, c] = table.plan.vues['jeu']; regie.poser(p, c); regie.champ = CHAMP; table.menace = 0; table.courant = 1; await table.couper(); rouge.style.opacity = '0'; await regie.fondu(0, 1);
      return;
    }
  }
}

/** Le meuble doit tenir en largeur sur un téléphone, et en hauteur sur un ordinateur. */
const CHAMP = innerWidth < innerHeight ? 44 : 84;
void demarrer({
  table: r => new Standard(r), vue: 'jeu', champ: CHAMP,
  pret: s => { ({ regie, ui, table } = s); e = nouvelleNuit(1, moi, alea); feuille(); table.suivre = passer; regie.grosPlan = true; },
  accueil: () => dire('« Standard, j’écoute. » C’est tout ce que tu as à dire.', 2800),
  jouer: async () => { await attendre(2); for (;;) await garde(); },
  essai: () => ({ ...e, enLigne, occupe }),
});
