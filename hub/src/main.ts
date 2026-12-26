import { cesserLAvance, prendreDAvance } from './avance';
import * as THREE from 'three';
import { v, type P3 } from './cuisson';
import { $, Interface, type Choix, type Objet } from './interface';
import { Lieu } from './lieu';
import { Regie } from './regie';
import { allureGardee, changer, COMMANDES, garderAllure, garderNom, nomGarde, valeur, type Cle } from './reglages';
import { Chat } from './chat';
import { crier, preparerCri } from './cri';
import { choisirAllure, MainLevee } from './reflet';
import { relier, retrouver, serveurPresent, type Liaison } from './liaison';
import type { NomJeu } from './multi/jeu';
import type { Allure, Assis, Nouvelle, Souvenirs } from './multi/salon';
import { machineAEcrire } from './clavier';
import { ambiance, pause, reveiller, son } from './son';

const question = $<HTMLFormElement>('#question'), champNom = $<HTMLInputElement>('#nom'), table = $('#table'), cadre = $<HTMLIFrameElement>('#table iframe'), entree = $('#entree');

machineAEcrire(champNom);
const lieu = new Lieu();
let regie: Regie;
let ui: Interface;
let chat: Chat;
let room: Liaison | null = null;
/** Ce que la room nous a dit en dernier : qui est là, et quelle chaise est la nôtre. */
let presents: Assis[] = [], maPlace = 0;
let souvenirs: Souvenirs = { morts: 0, parties: {} };
/** Le classement d'une soirée qui vient de finir, à montrer de retour à table. */
let finale: Extract<Nouvelle, { t: 'finale' }> | null = null;
let moi = nomGarde();

const dire = (texte: string, duree?: number) => ui.dire(texte, duree);
const poserObjets = (liste: Objet[], quitter?: Choix, ...aussi: Choix[]) => ui.poser(liste, quitter, ...aussi);
/** Joue une scène. Si la room a lancé un jeu pendant ce temps, on la suit dès que la scène est finie. */
async function scene(f: () => Promise<void>): Promise<void> {
  await ui.scene(f);
  if (invitation && aTable && !ouvert && !ui.occupe) void scene(rejoindre);
}
const briller = (nom: string) => (x: number) => { lieu.survol[nom] = x; };

// ---------- la ruelle
const vue = (nom: string): { par: P3[]; vers: P3[] } => { const [p, c] = lieu.plan.vues[nom]; return { par: [p], vers: [c] }; };

function objetsRue(): void {
  const [px, pl, ph] = lieu.plan.porte, [dx, dz] = lieu.plan.digicode, [ax, az] = lieu.plan.armoire;
  poserObjets([
    { nom: 'Réglages', centre: [ax, -0.1, az], taille: [0.62, 0.2, 0.66], action: () => void scene(allerReglages), survol: briller('armoire'), style: 'dessus' },
    { nom: 'Ouvrir une room', centre: [px, 0, ph / 2], taille: [pl, 0.05, ph], action: () => void scene(allerPorte), survol: briller('porte'), style: 'dedans' },
    { nom: 'Rejoindre', centre: [dx, -0.1, dz + 0.04], taille: [0.4, 0.2, 0.72], action: () => void scene(allerDigicode), survol: briller('digicode'), style: 'dessus' },
  ]);
}

async function reculer(): Promise<void> {
  poserObjets([]); regie.grosPlan = false;
  await regie.aller({ ...vue('rue'), duree: 2.2 }, 34);
  objetsRue();
}

async function allerPorte(): Promise<void> {
  dire(''); regie.grosPlan = true;
  await regie.aller({ ...vue('porte'), duree: 3.6 }, 40);
  await frapper(null);
}

/** On frappe, le judas s'ouvre, on donne son nom. `code` : room à rejoindre, ou null pour en ouvrir une. */
async function frapper(code: string | null): Promise<void> {
  son.frapper(); regie.trembler(0.006);
  await regie.attendre(1.5);
  son.volet();
  await regie.animer(0.30, k => { lieu.volet = 1 - (1 - k) ** 3; });
  await regie.attendre(0.5);
  question.hidden = false; champNom.value = moi;
  if (matchMedia('(pointer: fine)').matches) champNom.focus();
  poserObjets([], { texte: 'Reculer', action: () => void scene(async () => { await fermerJudas(); await reculer(); }) });
  question.onsubmit = e => {
    e.preventDefault();
    const nom = champNom.value.trim();
    if (!nom) { dire('« Plus fort. »'); return; }
    moi = nom; garderNom(nom); champNom.blur();
    void scene(async () => {
      dire('« Attends. »', 0);
      try { room = await relier(nom, code, { nouvelle: entendre, lien: coupure }); }
      catch (err) { son.refus(); dire(`« ${(err as Error).message} »`); if (code) { await regie.attendre(1.6); await fermerJudas(); await reculer(); } return; }
      const a = allureGardee(); if (a) room.envoyer({ t: 'allure', allure: a });
      dire(''); await descendre(code);
    });
  };
}

const coupure = (oui: boolean): void => dire(oui ? 'La connexion est revenue.' : 'La connexion est coupée. On essaie de te retrouver.', oui ? 2500 : 0);

/** La page a été rechargée : on se rassoit à sa place, sans refaire tout le chemin. */
async function reprendre(): Promise<void> {
  await regie.fondu(1, 0.5); lieu.presents = enFace(); ambiance(0.04, 1); lieu.nuit = 1;
  const [p, c] = lieu.plan.vues['cave']; regie.poser(p, c); regie.champ = champTable(); asseoirJoueur();
  await regie.fondu(0, 0.9); await arriver(); dire('Te revoilà. Ta chaise est encore chaude.', 4000);
}

async function fermerJudas(): Promise<void> {
  question.hidden = true;
  son.volet();
  await regie.animer(0.2, k => { lieu.volet = 1 - k * k; });
}

async function allerDigicode(): Promise<void> {
  const { touches } = lieu.plan;
  let code = '';
  dire('');
  lieu.afficheur.chiffres(code);
  regie.grosPlan = true;
  await regie.aller({ ...vue('digicode'), duree: 3.4 }, 26);
  const taper = (t: string): void => {
    if (ui.occupe) return;
    if (t === 'C') { code = ''; son.touche(); son.frappe(); }
    else if (t === 'OK') {
      if (code.length < 4) { son.refus(); dire('Quatre chiffres. Ton ami te les a donnés.'); return; }
      void scene(async () => {
        son.accord(); lieu.afficheur.chiffres(code, '#8fce62');
        await regie.attendre(0.6);
        poserObjets([]); clavier = null;
        await regie.aller({ ...vue('porte'), duree: 1.6 }, 40);
        await frapper(code);
      });
      return;
    } else if (code.length < 4) { code += t; son.touche(); son.frappe(); }
    lieu.afficheur.chiffres(code);
  };
  poserObjets(['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK'].map((t, i) => ({
    nom: t === 'C' ? 'Effacer' : t === 'OK' ? 'Valider' : t, centre: [touches[i][0], -0.122, touches[i][1]], taille: [0.084, 0.002, 0.071], action: () => taper(t), style: 'muet' as const,
  })), { texte: 'Reculer', action: () => { clavier = null; void scene(reculer); } });
  clavier = e => { if (/^\d$/.test(e.key)) taper(e.key); else if (e.key === 'Backspace') taper('C'); else if (e.key === 'Enter' && !(document.activeElement instanceof HTMLButtonElement)) taper('OK'); };
  void serveurPresent().then(oui => dire(oui ? 'Tape le code de ton ami.' : 'Tape le code de ton ami. Dans cet aperçu, n’importe quel code ouvre.', 6000));
}
let clavier: ((e: KeyboardEvent) => void) | null = null;

/** Où se tient chaque levier : ceux du son glissent entre le silence, en bas, et le plus fort, en haut. */
const COURSE = 0.12, hauteurLevier = (cle: Cle): number => (valeur(cle) - 0.5) * COURSE * (cle === 'volume' || cle === 'musique' ? 1 : 0.8);

async function allerReglages(): Promise<void> {
  const { leviers } = lieu.plan;
  dire('');
  regie.grosPlan = true;
  const [ax, az] = lieu.plan.armoire;                       // tout près, pour lire les étiquettes
  await regie.aller({ par: [[ax + 0.03, -0.80, az + 0.05]], vers: [[ax, 0, az - 0.005]], duree: 3.4 }, 47);
  const annoncer = (cle: Cle, nom: string, glisse: boolean): void => dire(`${nom} : ${glisse ? `${Math.round(valeur(cle) * 100)} %` : valeur(cle) ? 'oui' : 'non'}.`, 2200);
  poserObjets(COMMANDES.map(({ cle, nom, glisse }, i): Objet => ({
    nom, centre: [leviers[i][0], -0.1, leviers[i][1]], taille: [0.1, 0.02, 0.24], style: 'muet', survol: x => { if (x) annoncer(cle, nom, glisse); },
    ...(glisse
      ? { action: () => {}, glisse: { part: COURSE / 0.24, valeur: () => valeur(cle), changer: (x: number) => { changer(cle, x); annoncer(cle, nom, true); }, fini: () => son.levier() } }
      : { etat: () => valeur(cle) === 1, action: () => { changer(cle, 1 - valeur(cle)); son.levier(); annoncer(cle, nom, false); } }),
  })), { texte: 'Reculer', action: () => void scene(reculer) });
  dire('Tire les leviers.');
}

// ---------- la descente
const oeilMarche = (y: number): number => {
  const { y1, yb, n, h } = lieu.plan.escalier;
  return 1.62 - n * h * Math.min(1, Math.max(0, (y - y1) / (yb - y1)));
};

async function descendre(code: string | null): Promise<void> {
  const { porte: [px], cave, table: [tx, ty] } = lieu.plan, { zc, yc } = cave;
  question.hidden = true; poserObjets([]); regie.grosPlan = false;
  dire(code ? '« On t’attend. »' : `« Entre, ${moi}. Ne touche à rien. »`, 3200);
  await regie.attendre(1.1);
  await fermerJudas();
  await regie.attendre(0.3);
  son.verrou(); regie.trembler(0.003);
  await regie.attendre(0.9);
  son.grincer();
  const ouvrir = regie.animer(2.4, k => { lieu.porte.rotation.y = 1.5 * battant(k); });
  await regie.attendre(1.3);
  lieu.tele.eteindre(); lieu.presents = enFace(); lieu.assis = false;
  ambiance(0.35, 1);
  let claque = false;
  const marche: P3[] = [-0.6, 0.3, 1.2, 2.4, 3.6, 4.9].map(y => [px + 0.04, y, oeilMarche(y)]);
  marche.push([tx - 0.35, yc + 0.35, zc + 1.6], [tx - 0.62, ty - 1.12, zc + 1.56], lieu.plan.vues['cave'][0]);   // on contourne sa chaise, puis on s'assoit
  await regie.aller({ par: marche, vers: [[px, 2, 1.2], [px, 3.2, -0.2], [px, 4.6, -1.4], [px, 6.2, zc + 1.0], [tx, ty + 1, zc + 0.9], lieu.plan.vues['cave'][1]], duree: 10 }, champTable(), k => {
    if (k < 0.5 || claque) return;
    claque = true;                                          // la porte se referme toute seule derrière nous
    ambiance(0.04, 1);
    const de = lieu.porte.rotation.y;
    void regie.animer(0.35, x => { lieu.porte.rotation.y = de * (1 - x * x); }).then(() => { son.claquer(); regie.trembler(0.012); void panne('escalier'); });
  });
  await ouvrir;
  lieu.porte.rotation.y = 0; asseoirJoueur(); son.poser();
  await arriver();
}

/** Assez large pour que les quatre enseignes tiennent sur un téléphone debout. */
const champTable = (): number => (innerWidth < innerHeight ? 57 : 50);

/** Une porte lourde : elle résiste, cède, puis finit sa course toute seule. */
const battant = (k: number): number => { const s = k * k * (3 - 2 * k); return 0.06 * Math.min(1, k * 5) * (1 - s) + s; };

/** À table : sur un écran étroit, on recule un peu plutôt que de couper les portes. */
function asseoirJoueur(): void { lieu.assis = true; regie.recule = true; document.querySelector('main')!.classList.add('assis'); }

/** Coupure de courant : noir, puis la lampe revient en grésillant. */
async function panne(q: 'rue' | 'escalier' | 'cave', pendant?: () => void): Promise<void> {
  son.gresiller();
  lieu.courant[q] = 0.05; await regie.attendre(0.12); lieu.courant[q] = 0.8; await regie.attendre(0.08); lieu.courant[q] = 0;
  await regie.attendre(0.55); pendant?.();
  for (const f of [0.6, 0.1, 0.9, 0.3, 1]) { lieu.courant[q] = f; await regie.attendre(0.07); }
}

/** Les trois chaises d'en face, de gauche à droite, en tournant autour de la table depuis la nôtre. */
const enFace = (): (Allure | null)[] => [1, 2, 3].map(k => presents.find(j => j.place === (maPlace + k) % 4)?.allure ?? null);
const memoire = (): void => lieu.traces.montrer(souvenirs, presents);
const autres = (): Assis[] => presents.filter(j => j.place !== maPlace);
let aTable = false;
/** Le lien d'aperçu n'est pas le vrai site : on n'y charge rien d'avance. */
const preparer = (): void => { if (room?.enLigne && !ouvert) void prendreDAvance(presents.length); };

async function arriver(): Promise<void> {
  son.tele();
  if (!room) return;
  lieu.tele.room(room.code, presents, maPlace);
  await regie.animer(0.5, k => { lieu.teleAllumee = Math.random() * 0.4 + 0.6 * k; });
  lieu.teleAllumee = 1; lieu.presents = enFace(); memoire(); aTable = true; preparer();
  const l = autres(), { code } = room;
  chat.vider(); chat.montrer(true);
  chat.ajouter('', room.enLigne ? `Donne le code ${code} à tes amis, ou touche la télé pour copier le lien.` : 'Aperçu : les autres joueurs sont des exemples. Touche une chaise pour en faire venir un ou le renvoyer.');
  dire(l.length ? `${l[0].nom} est déjà là. Il t’attendait.` : 'Touche la télé pour copier le code.', 6500);
  void regie.attendre(7).then(() => { if (room?.code === code && !ouvert && !ui.occupe) dire('Pour jouer, touche une enseigne.', 5000); });
  objetsCave();
}

/** Tout ce que la room nous raconte. `dehors` : elle n'existe plus, on se retrouve dans la rue. */
function entendre(n: Nouvelle | { t: 'dehors' }): void {
  switch (n.t) {
    case 'dehors': void expulser(); return;
    case 'room': {
      const avant = presents;
      presents = n.joueurs; maPlace = n.toi; souvenirs = n.souvenirs;
      if (!aTable) return;
      const venu = n.joueurs.find(j => !avant.some(a => a.place === j.place && a.nom === j.nom)), parti = avant.find(a => !n.joueurs.some(j => j.place === a.place && j.nom === a.nom));
      const montrer = (): void => { if (!room || auMiroir) return; lieu.tele.room(room.code, presents, maPlace); lieu.presents = enFace(); memoire(); };
      if (venu) chat.ajouter('', `${venu.nom} s’assoit.`);
      if (parti) chat.ajouter('', `${parti.nom} est parti.`);
      if (ouvert || !(venu || parti)) { montrer(); if (venu && ouvert) versJeu({ t: 'arrivee', nom: venu.nom }); if (!ouvert && !ui.occupe && !auMiroir) objetsCave(); return; }
      void panne('cave', montrer);
      dire(venu ? `${venu.nom} est là. Une chaise de moins.` : `${parti!.nom} n’est plus là.`, 5000);
      if (!ui.occupe) objetsCave();
      if (venu) { cesserLAvance(); preparer(); }
      return;
    }
    case 'finale': finale = n; return;
    case 'chat': chat.ajouter(n.place === maPlace ? 'toi' : n.nom, n.texte, n.place === maPlace); return;
    case 'partie':
      derniers = [n]; finale = null; lieu.sansTete.clear();
      if (ouvert?.ensemble) {
        if (ouvert.page.endsWith(`=${n.jeu}`)) versJeu(n); else changerDeJeu(n.jeu);
        return;
      }
      invitation = n.jeu; document.querySelector<HTMLButtonElement>('#reflet p button')?.click();   // on ne fait pas attendre les autres devant le miroir
      if (aTable && !ouvert && !ui.occupe) void scene(rejoindre);
      return;
    case 'refus': if (ouvert?.ensemble) versJeu(n); else dire(n.texte); return;
    case 'fermee': invitation = null; derniers = []; if (ouvert?.ensemble) versJeu(n); return;
    default: if (ouvert?.ensemble && pret) versJeu(n); else derniers.push(n);
  }
}
/** Ce que la page du jeu n'a pas encore reçu, parce qu'elle se charge. */
let derniers: Nouvelle[] = [], pret = false;
let invitation: NomJeu | null = null;
type VersJeu = Nouvelle | { t: 'arrivee'; nom: string };
const versJeu = (n: VersJeu): void => cadre.contentWindow?.postMessage({ hub: n }, '*');
addEventListener('message', e => {
  if (e.source !== cadre.contentWindow || !ouvert?.ensemble) return;
  const d = (e.data as { hub?: { t: string } }).hub;
  if (!d) return;
  if (d.t === 'pretARecevoir') { pret = true; for (const n of derniers.splice(0)) versJeu(n); }
  else if (d.t === 'sortir') void scene(quitterTable);
  else if (d.t === 'tour') { aMoi = (d as unknown as { oui: boolean }).oui; appeler(); }
  else room?.envoyer(d as never);
});
/** On joue pendant que la page est derrière une autre : le titre de l'onglet appelle. */
let aMoi = false, appel = 0;
const TITRE = document.title;
function appeler(): void {
  clearInterval(appel); document.title = TITRE;
  if (aMoi && document.hidden) { let k = 0; appel = window.setInterval(() => { document.title = ++k % 2 ? 'À toi de jouer !' : TITRE; }, 1000); document.title = 'À toi de jouer !'; }
}
document.addEventListener('visibilitychange', appeler);

/** La soirée continue : la page du jeu suivant remplace celle-ci, sans repasser par la cave. */
function changerDeJeu(jeu: NomJeu): void {
  const page = `ensemble.html?jeu=${jeu}`, titre = JEUX.find(j => j.page === `${jeu}.html`)?.titre ?? 'Jeu';
  pret = false; ouvert = { page, titre, ensemble: true }; cadre.title = titre; cadre.src = page;
  cadre.onload = () => cadre.focus();
}

/** Quelqu'un a choisi une porte : toute la room y va. */
async function rejoindre(): Promise<void> {
  const jeu = invitation, i = JEUX.findIndex(j => j.page === `${jeu}.html`);
  if (i < 0) { invitation = null; return; }
  dire(`On passe la porte : ${JEUX[i].titre}.`, 2500);
  await approcher(i);
  if (!invitation) { await quitterTable(); return; }
  invitation = null; pret = false;
  await asseoir({ page: `ensemble.html?jeu=${jeu}`, titre: JEUX[i].titre, ensemble: true });
}

function objetsCave(): void {
  regie.grosPlan = true;                                    // les quatre portes restent visibles, même sur téléphone
  const { table: t, enseignes, cave: { yf, zc } } = lieu.plan;
  poserObjets([
    ...JEUX.map((j, i): Objet => ({ nom: j.titre, centre: [enseignes[i][0], yf - 0.16, zc + 2.05], taille: [1.04, 0.02, 0.98], style: 'muet', survol: briller(`enseigne${i}`), action: () => void scene(() => jouer(i)) })),
    ...(room?.exemple ? [1, 2, 3].flatMap((k): Objet[] => {
      const place = (maPlace + k) % 4, j = presents.find(x => x.place === place), [x, y] = lieu.plan.chaises[k];
      return j && !j.exemple ? [] : [{ nom: j ? `Renvoyer ${j.nom}` : 'Faire venir un joueur d’exemple', centre: [x, y, zc + 0.92], taille: [0.42, 0.3, 0.72], style: 'muet', action: () => room?.exemple?.(j ? place : undefined) }];
    }) : []),
    { nom: 'Copier le code', centre: [t[0], t[1] - 0.18, t[2] + 0.17], taille: [0.42, 0.02, 0.34], style: 'muet', action: copier, survol: briller('tele') },
  ], { texte: 'Remonter', action: () => void scene(remonter) },
  ...(autres().some(j => j.present && j.libre) ? [{ texte: 'Soirée complète', action: () => room?.envoyer({ t: 'soiree' }) }] : []),
  { texte: 'Changer de tête', action: () => void scene(seRegarder) });
}

// ---------- le reflet : on se voit assis en face
let auMiroir = false, levee: MainLevee | null = null;
async function seRegarder(): Promise<void> {
  const moiIci = presents.find(j => j.place === maPlace); if (!room || !moiIci) return;
  const { table: [tx, ty], cave: { zc }, chaises, lampeCave } = lieu.plan, [cx, cy] = chaises[2], etroit = innerWidth < innerHeight;
  auMiroir = true; dire(''); poserObjets([]); chat.montrer(false); regie.recule = false;
  const voir = (a: Allure): void => { lieu.presents = [null, a, null]; if (levee) levee.soin = a.mains; };
  // la lumière tombe ; quand elle revient, il n'y a plus que nous
  son.gresiller(); lieu.courant.cave = 0; lieu.teleAllumee = 0;
  const main = MainLevee.creer(v(...lampeCave)).catch(() => null);
  regie.poser([tx, ty - 0.62, zc + 1.52], [cx, cy, zc + (etroit ? 1.10 : 1.12)]); regie.champ = etroit ? 58 : 50;
  levee = await main; if (levee) lieu.scene.add(levee.groupe);
  await lieu.habiller(1, moiIci.allure); voir(moiIci.allure); await regie.attendre(0.4);
  for (const f of [0.5, 0.1, 0.7, 0.3, 1]) { lieu.courant.cave = f; await regie.attendre(0.08); }
  const choix = await choisirAllure($('#jeu'), moiIci.allure, voir);
  if (choix) { garderAllure(choix); room?.envoyer({ t: 'allure', allure: choix }); }
  son.gresiller(); lieu.courant.cave = 0; levee?.jeter(); levee = null; await regie.attendre(0.3);
  auMiroir = false; if (!room) { lieu.courant.cave = 1; return; }
  const [p, c] = lieu.plan.vues['cave']; regie.poser(p, c); regie.champ = champTable(); asseoirJoueur();
  lieu.tele.room(room.code, presents, maPlace); lieu.teleAllumee = 1; lieu.presents = enFace(); memoire(); chat.montrer(true);
  for (const f of [0.6, 0.1, 0.8, 1]) { lieu.courant.cave = f; await regie.attendre(0.08); }
  objetsCave();
}

// ---------- la fin d'une soirée : le classement, puis le dernier paie
async function finirSoiree(f: Extract<Nouvelle, { t: 'finale' }>): Promise<void> {
  const nom = (p: number): string => f.rangs.find(r => r.place === p)?.nom ?? 'Quelqu’un', premiers = f.rangs.filter(r => r.points === f.rangs[0].points), perdants = premiers.length === f.rangs.length ? [] : f.derniers;
  poserObjets([]); chat.montrer(false); lieu.tele.rangs('LA SOIREE', f.rangs, maPlace); son.tele();
  dire(!perdants.length ? 'Égalité parfaite. La maison n’aime pas ça.' : premiers.some(r => r.place === maPlace) ? 'La soirée est à toi.' : `La soirée est à ${premiers.map(r => r.nom).join(' et ')}.`, 0);
  await regie.attendre(4.2);
  if (perdants.length) {
    const perdu = perdants.includes(maPlace), loin = perdants.filter(p => p !== maPlace);
    dire(perdu ? 'Tu as fini dernier.' : `${loin.map(nom).join(' et ')} ${loin.length > 1 ? 'ont' : 'a'} fini dernier${loin.length > 1 ? 's' : ''}.`, 0); preparerCri();
    await regie.attendre(2.4);
    const { courant: c } = lieu, { cave: { zc }, chaises } = lieu.plan, { malaise } = regie; regie.malaise = 1;
    for (const x of [0.6, 0.15, 0.5, 0]) { c.cave = x; await regie.attendre(0.1); }
    lieu.devant = 1; dire(''); await regie.attendre(0.7);
    if (loin.length) {
      const l = loin.map(p => (p - maPlace + 3) % 4), k0 = l[0], [x, y] = chaises[k0 + 1];                          // de 0 à 2, comme les corps
      lieu.invite.position.copy(v(x, y + 0.62, zc)); lieu.invite.rotation.y = 0; lieu.invite.visible = true;     // quelqu'un se tient derrière sa chaise
      c.cave = 0.34; await regie.attendre(1.3); son.trainer();
      const bases = l.map(i => lieu.corpsDe(i).position.clone());
      await regie.animer(1.5, k => { const e = k * k; c.cave = 0.34 * (Math.random() < 0.12 ? 0.2 : 1) * (1 - k); l.forEach((i, j) => { lieu.corpsDe(i).position.copy(bases[j]).add(new THREE.Vector3(0.02 * Math.sin(k * 60), -0.55 * e, -0.85 * e)); }); lieu.invite.position.z = -(y + 0.62 + 0.5 * e); });
      c.cave = 0; lieu.invite.visible = false; await regie.attendre(1.1); son.hacher(); regie.trembler(0.012);
      l.forEach((i, j) => { lieu.corpsDe(i).position.copy(bases[j]); lieu.sansTete.add(i); });
      await regie.attendre(0.9);
    }
    if (perdu) { c.cave = 0.3; await regie.attendre(1.4); c.cave = 0; await regie.fondu(1, 0.05); await crier(); void regie.fondu(0, 1); }
    lieu.devant = 0; regie.malaise = malaise; memoire();
    for (const x of [0.5, 0.1, 0.8, 1]) { c.cave = x; await regie.attendre(0.08); }
    dire(perdu ? 'La maison te laisse repartir. Cette fois.' : 'La maison garde quelque chose des derniers.', 0); await regie.attendre(3.6);
  }
  dire(''); if (room) lieu.tele.room(room.code, presents, maPlace); chat.montrer(true); objetsCave();
}

function copier(): void {
  if (!room) return;
  const { code, enLigne } = room;
  son.touche();
  // en ligne, le lien mène tout droit à la porte, avec le code déjà tapé
  const texte = enLigne ? `${location.origin}${location.pathname}#${code}` : code;
  const rate = (): void => dire(`Le code est ${code}.`);
  if (!navigator.clipboard) { rate(); return; }
  navigator.clipboard.writeText(texte).then(() => dire(enLigne ? `Lien copié, avec le code ${code}. Envoie-le à tes amis.` : `Code ${code} copié. Envoie-le à tes amis.`), rate);
}

/** La room est perdue pour de bon : on revient à la porte, d'où que l'on soit. */
async function expulser(): Promise<void> {
  invitation = null; room = null;
  while (ui.occupe) await new Promise(ok => { setTimeout(ok, 200); });
  if (ouvert) await scene(quitterTable);
  await scene(async () => { await regie.fondu(1, 0.8); await dehors('On t’a remis dehors. La connexion est perdue.'); });
}

async function remonter(): Promise<void> {
  regie.grosPlan = false; regie.recule = false; document.querySelector('main')!.classList.remove('assis');
  const { porte: [px], cave: { yc, zc }, table: [tx, ty] } = lieu.plan;
  poserObjets([]); dire('« Déjà ? »', 2500); chat.montrer(false); aTable = false; invitation = null;
  room?.quitter(); room = null; presents = [];
  // on se lève, on se retourne, puis on remonte les marches
  await regie.aller({ par: [[tx + 0.45, ty - 1.2, zc + 1.6], [tx + 0.4, yc + 0.75, zc + 1.62]], vers: [[tx + 2, ty + 0.4, zc + 1.4], [tx + 2.2, ty - 1.2, zc + 1.5], [px, 3.4, -0.7]], duree: 2.6 }, 44);
  const marche = [4.8, 3.6, 2.4, 1.2, 0.85].map((y): P3 => [px + 0.04, y, oeilMarche(y) + 0.02]);
  await regie.aller({ par: marche, vers: [[px, 3.0, -0.2], [px, 1.2, 1.3], [px, 0, 1.6], [px, -1, 1.6]], duree: 5 }, 40);
  await regie.fondu(1, 0.4);
  await dehors();
}
async function dehors(mot = ''): Promise<void> {
  regie.grosPlan = false; regie.recule = false; document.querySelector('main')!.classList.remove('assis'); poserObjets([]); chat.montrer(false); aTable = false; presents = []; lieu.assis = false;
  son.claquer(); ambiance(1, 0);
  lieu.teleAllumee = 0; lieu.presents = []; lieu.guetteurVisible = true;
  const [p, c] = lieu.plan.vues['rue'];
  regie.poser(p, c); regie.champ = 34;
  await regie.attendre(0.5);
  objetsRue(); if (mot) dire(mot, 6000);
  await regie.fondu(0, 1);
}

// ---------- les jeux, un par porte, de gauche à droite
interface Jeu { page: string; titre: string; ensemble?: boolean }
const JEUX: Jeu[] = [
  { page: 'cafards.html', titre: 'Les Cafards' },
  { page: 'doigts.html', titre: 'Cinq Doigts' },
  { page: 'chevrotine.html', titre: 'Chevrotine' },
  { page: 'menteur.html', titre: 'Le Menteur' },
];
let ouvert: Jeu | null = null;

async function jouer(i: number): Promise<void> {
  if (autres().some(j => j.present && j.libre)) {            // on n'est pas seul : la room décide, et tout le monde se lève
    room?.envoyer({ t: 'lancer', jeu: JEUX[i].page.replace('.html', '') as NomJeu });
    return;
  }
  room?.envoyer({ t: 'occupe', oui: true });
  await approcher(i);
  await asseoir(JEUX[i]);
}

async function asseoir(jeu: Jeu): Promise<void> {
  cesserLAvance(); ouvert = jeu; cadre.title = jeu.titre;
  table.hidden = false;
  await new Promise<void>(ok => { cadre.onload = () => ok(); cadre.src = jeu.page; });
  tourne = false; pause(true); cadre.focus();
  $('#table button').onclick = () => void scene(quitterTable);
}

/** On se lève, on fait le tour de la table, et on passe la porte. */
async function approcher(i: number): Promise<void> {
  const { portes, table: [tx, ty], cave: { yf, zc } } = lieu.plan, x = portes[i], cote = i < 2 ? -1 : 1, z = zc + 1.6;
  poserObjets([]); dire(''); chat.montrer(false); regie.recule = false;
  let ouverture: Promise<void> | null = null;
  const ouvrir = (): void => { son.grincer(); ouverture = regie.animer(1.9, k => { lieu.portesJeu[i].rotation.y = 1.45 * battant(k); }); };
  await regie.aller({
    par: [[tx + cote * 0.8, ty - 1.2, z], [tx + cote * 1.6, ty - 0.2, z], [tx + cote * 1.65, ty + 1.2, z], [x + cote * 0.2, yf - 1.7, z], [x + 0.06, yf - 1.35, z]],
    vers: [[x + cote * 0.6, yf, z - 0.3], [x, yf, z - 0.1], [x, yf, z], [x, yf + 1, z - 0.25]], duree: 5.6,
  }, 44, k => { if (k > 0.8 && !ouverture) ouvrir(); });     // la porte s'ouvre pendant qu'on arrive
  await ouverture;
  await Promise.all([regie.aller({ par: [[x, yf + 0.5, z]], vers: [[x + 0.05, yf + 2, z - 0.1]], duree: 2.1 }, 44), regie.attendre(1).then(() => regie.fondu(1, 1))]);
}

async function quitterTable(): Promise<void> {
  room?.envoyer(ouvert?.ensemble ? { t: 'cave' } : { t: 'occupe', oui: false });
  aMoi = false; appeler();
  cadre.onload = null; cadre.src = 'about:blank'; table.hidden = true; ouvert = null; pret = false; derniers = []; preparer();
  pause(false); relancer();
  for (const p of lieu.portesJeu) p.rotation.y = 0;
  son.claquer();
  const [p, c] = lieu.plan.vues['cave'];
  regie.poser(p, c); regie.champ = champTable(); asseoirJoueur();
  if (room) lieu.tele.room(room.code, presents, maPlace);
  lieu.presents = enFace(); memoire(); chat.montrer(true);
  const f = finale; finale = null;
  if (!f) objetsCave();
  await regie.fondu(0, 0.9);
  if (f && room) await finirSoiree(f);
}

// ---------- la silhouette à la fenêtre s'en va dès qu'on la regarde
const fen = new THREE.Vector3();
let surveillee = 0, revient = 0;
function surveillerFenetre(dt: number): void {
  if (regie.position.z < 4) return;
  const [x, z] = lieu.plan.fenetre;
  fen.copy(v(x, 0, z)).project(regie.camera);
  const pres = Math.hypot(fen.x - regie.pointeur.x, (fen.y - regie.pointeur.y) / regie.camera.aspect) < 0.13;
  surveillee = pres ? surveillee + dt : 0;
  if (surveillee > 0.35 && lieu.guetteurVisible) { lieu.guetteurVisible = false; revient = 16; }
  if (!lieu.guetteurVisible && !pres && (revient -= dt) < 0) lieu.guetteurVisible = true;
}

// ---------- à table, il arrive des choses : la lumière baisse, quelqu'un est là, un écran te regarde…
let absence = 35;
/** Une porte s'entrebâille sur le noir, puis se referme d'un coup sec si on la regarde. */
async function entrouvrir(): Promise<void> {
  const i = Math.floor(Math.random() * 4), p = lieu.portesJeu[i], libre = (): boolean => aTable && !ouvert && !ui.occupe, x = new THREE.Vector3();
  await regie.animer(5, k => { if (libre()) p.rotation.y = 0.42 * k * k * (3 - 2 * k); });
  let surprise = false;
  for (let t = 0; t < 14 && libre() && !surprise; t += 0.1) {
    x.copy(v(lieu.plan.portes[i], lieu.plan.cave.yf, lieu.plan.cave.zc + 1)).project(regie.camera);
    surprise = t > 0.6 && Math.abs(x.x - regie.pointeur.x) < 0.14 && Math.abs(x.y - regie.pointeur.y) < 0.5;
    await regie.attendre(0.1);
  }
  if (!libre() && ouvert) return;
  const de = p.rotation.y; await regie.animer(0.16, k => { if (!ouvert) p.rotation.y = de * (1 - k * k); }); if (surprise && libre()) { son.claquer(); regie.trembler(0.004); }
}
/** Les quatre écrans deviennent des yeux, et suivent la souris. */
async function surveiller(): Promise<void> { lieu.yeux = true; await regie.animer(3.6, () => lieu.regardPortes.copy(regie.pointeur)); lieu.yeux = false; }
/** La télé compte quelqu'un de plus. */
async function compterEnTrop(): Promise<void> {
  const ecrire = (oui: boolean): void => { if (room && aTable && !auMiroir) lieu.tele.room(room.code, presents, maPlace, oui); };
  for (const [oui, t] of [[true, 0.12], [false, 0.25], [true, 1.7], [false, 0]] as const) { ecrire(oui); lieu.teleAllumee = 0.55; await regie.attendre(0.07); lieu.teleAllumee = 1; await regie.attendre(t); }
}
function roder(dt: number): void {
  if (!aTable || ouvert || ui.occupe || (absence -= dt) > 0) return;
  absence = 28 + Math.random() * 40;
  const autres = Math.random();
  if (autres < 0.25) { void entrouvrir(); return; }
  if (autres < 0.50) { void surveiller(); return; }
  if (autres < 0.65 && room) { void compterEnTrop(); return; }
  const { table: [tx, ty], cave: { zc, yf } } = lieu.plan, cote = Math.random() < 0.5 ? -1 : 1, { malaise } = regie, c = lieu.courant;
  void (async () => {
    regie.malaise = 1;
    for (const f of [0.6, 0.15, 0.5, 0]) { c.cave = f; await regie.attendre(0.09); }
    await regie.attendre(0.5); lieu.devant = 1;              // tout le monde s'est tourné vers toi
    lieu.invite.position.copy(v(tx + cote * 1.95, Math.min(ty + 1.7, yf - 0.6), zc)); lieu.invite.rotation.y = -cote * 0.55; lieu.invite.visible = Math.random() < 0.7;
    c.cave = 0.32; await regie.attendre(1.5); c.cave = 0.05; await regie.attendre(0.16); c.cave = 0.36; await regie.attendre(0.9);
    c.cave = 0; await regie.attendre(0.35); lieu.invite.visible = false; lieu.devant = 0; regie.malaise = malaise;
    for (const f of [0.5, 0.1, 0.8, 1]) { c.cave = f; await regie.attendre(0.08); }
  })();
}

// ---------- boucle et démarrage
let tourne = false, avant = 0, temps = 0;
const JUDAS = new THREE.Vector3();
function avancer(dt: number): void {
  temps += dt;
  JUDAS.copy(v(lieu.plan.porte[0], 0, lieu.plan.porte[3])).project(regie.camera);
  lieu.regarder(regie.pointeur.x - JUDAS.x, regie.pointeur.y - JUDAS.y);
  lieu.animer(temps, dt, -regie.position.z); roder(dt); levee?.animer(dt, regie.camera);
  COMMANDES.forEach(({ cle }, i) => { const p = lieu.leviers[i].position; p.y += (hauteurLevier(cle) - p.y) * (1 - Math.exp(-dt * 22)); });   // les leviers suivent les réglages, d'où qu'ils changent
  regie.image(lieu.scene, temps, dt);
  if (!ui.occupe) ui.placer();
  surveillerFenetre(dt);
}
function boucle(ms: number): void {
  if (!tourne) return;
  requestAnimationFrame(boucle);                         // d'abord : une image ratée ne doit pas figer le jeu
  const dt = Math.min(0.1, Math.max(0, ms - avant) / 1000); avant = ms;
  avancer(dt);
  if (regie.surveiller(dt)) regie.tailler(innerWidth, innerHeight);
}
function relancer(): void { tourne = true; avant = performance.now(); requestAnimationFrame(boucle); }

async function demarrer(): Promise<void> {
  const charge = $('#charge'), entrer = $<HTMLButtonElement>('#entrer');
  try {
    regie = new Regie(new THREE.WebGLRenderer({ canvas: $<HTMLCanvasElement>('#vue'), antialias: false, powerPreference: 'high-performance' }));
  } catch {
    charge.textContent = 'Ton navigateur n’arrive pas à afficher la 3D. Essaie avec Chrome, Firefox ou Safari à jour.';
    return;
  }
  ui = new Interface(regie); chat = new Chat($('#jeu'), texte => room?.envoyer({ t: 'chat', texte }));
  const petit = Math.min(screen.width, screen.height) < 600;
  try {
    await Promise.all([lieu.charger(petit, k => { charge.lastElementChild!.textContent = `${Math.round(k * 100)} %`; }), document.fonts.load('40px "Special Elite"').catch(() => [])]);
  } catch (e) {
    console.error(e);
    charge.textContent = 'La ruelle n’a pas pu se charger. Vérifie ta connexion et recharge la page.';
    return;
  }
  COMMANDES.forEach(({ cle }, i) => { lieu.leviers[i].position.y = hauteurLevier(cle); });
  lieu.afficheur.chiffres('');
  // on commence sous l'enseigne, tout le reste est éteint
  const [px] = lieu.plan.porte; regie.poser([px + 0.25, -2.5, 1.72], [px, 0, innerWidth < innerHeight ? 2.85 : 2.98]); regie.champ = innerWidth < innerHeight ? 46 : 52;
  lieu.courant.rue = 0; lieu.nuit = 0.06;
  regie.tailler(innerWidth, innerHeight);
  addEventListener('resize', () => { regie.tailler(innerWidth, innerHeight); ui.placer(); });
  const viser = (e: PointerEvent) => regie.pointeur.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2);
  addEventListener('pointermove', viser); addEventListener('pointerdown', viser);
  addEventListener('keydown', e => { if (e.key === 'Escape') ui.echap(); else clavier?.(e); });

  relancer();
  entree.classList.add('allume'); charge.hidden = true; entrer.hidden = false;
  const code = /^#(\d{4})$/.exec(location.hash)?.[1] ?? null; if (code) { entrer.textContent = 'On t’attend. Entrer'; history.replaceState(null, '', location.pathname + location.search); }
  entrer.onclick = () => {
    entrer.onclick = null;
    reveiller(); ambiance(1, 0);
    entree.classList.add('partie'); window.setTimeout(() => { entree.hidden = true; }, 1300);
    void scene(async () => {
      await regie.attendre(0.5);
      for (const f of [0.7, 0, 0.9, 0.2, 1]) { lieu.courant.rue = f; await regie.attendre(0.08); }
      void regie.animer(2.4, k => { lieu.nuit = 0.06 + 0.94 * k; });
      const place = await retrouver({ nouvelle: entendre, lien: coupure });
      if (place) { room = place; await reprendre(); return; }
      if (code) { regie.grosPlan = true; await regie.aller({ ...vue('porte'), duree: 2.6 }, 40); await frapper(code); return; }
      await regie.aller({ ...vue('rue'), duree: 4.2 }, 34); objetsRue();
    });
  };
  if (import.meta.env.MODE !== 'production') Object.assign(window, { essai: { lieu, regie, avancer, entendre, entrouvrir, surveiller, compterEnTrop, arreter: () => { tourne = false; } } });
}

void demarrer();
