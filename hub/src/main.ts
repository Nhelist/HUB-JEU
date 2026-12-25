import * as THREE from 'three';
import { v, type P3 } from './cuisson';
import { $, Interface, type Objet } from './interface';
import { Lieu } from './lieu';
import { Regie } from './regie';
import { basculer, garderNom, nomGarde, reglages, type Cle } from './reglages';
import { creerRoom, rejoindreRoom, type Room } from './room';
import { ambiance, pause, reveiller, son, volume } from './son';

const question = $<HTMLFormElement>('#question'), champNom = $<HTMLInputElement>('#nom'), table = $('#table'), cadre = $<HTMLIFrameElement>('#table iframe'), entree = $('#entree');

const lieu = new Lieu();
let regie: Regie;
let ui: Interface;
let room: Room | null = null;
let moi = nomGarde();

const dire = (texte: string, duree?: number) => ui.dire(texte, duree);
const poserObjets = (liste: Objet[], quitter?: { texte: string; action: () => void }) => ui.poser(liste, quitter);
const scene = (f: () => Promise<void>) => ui.scene(f);
const briller = (nom: string) => (x: number) => { lieu.survol[nom] = x; };

// ---------- la ruelle
const vue = (nom: string): { par: P3[]; vers: P3[] } => { const [p, c] = lieu.plan.vues[nom]; return { par: [p], vers: [c] }; };

function objetsRue(): void {
  const [px, pl, ph] = lieu.plan.porte, [dx, dz] = lieu.plan.digicode, [ax, az] = lieu.plan.armoire, [fx, fz] = lieu.plan.fenetre;
  poserObjets([
    { nom: 'Réglages', centre: [ax, -0.1, az], taille: [0.62, 0.2, 0.66], action: () => void scene(allerReglages), survol: briller('armoire'), style: 'dessus' },
    { nom: 'Ouvrir une room', centre: [px, 0, ph / 2], taille: [pl, 0.05, ph], action: () => void scene(allerPorte), survol: briller('porte'), style: 'dedans' },
    { nom: ALLEE.titre, centre: [fx, -0.05, fz], taille: [0.72, 0.1, 0.98], action: () => void scene(jouerAllee), style: 'dessus' },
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
  await regie.animer(0.28, k => { lieu.volet = k; });
  await regie.attendre(0.5);
  question.hidden = false; champNom.value = moi;
  if (matchMedia('(pointer: fine)').matches) champNom.focus();
  poserObjets([], { texte: 'Reculer', action: () => void scene(async () => { await fermerJudas(); await reculer(); }) });
  question.onsubmit = e => {
    e.preventDefault();
    const nom = champNom.value.trim();
    if (!nom) { dire('« Plus fort. »'); return; }
    moi = nom; garderNom(nom); champNom.blur();
    void scene(() => descendre(code));
  };
}

async function fermerJudas(): Promise<void> {
  question.hidden = true;
  son.volet();
  await regie.animer(0.2, k => { lieu.volet = 1 - k; });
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
    if (t === 'C') { code = ''; son.touche(); }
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
    } else if (code.length < 4) { code += t; son.touche(); }
    lieu.afficheur.chiffres(code);
  };
  poserObjets(['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK'].map((t, i) => ({
    nom: t === 'C' ? 'Effacer' : t === 'OK' ? 'Valider' : t, centre: [touches[i][0], -0.122, touches[i][1]], taille: [0.084, 0.002, 0.071], action: () => taper(t), style: 'muet' as const,
  })), { texte: 'Reculer', action: () => { clavier = null; void scene(reculer); } });
  clavier = e => { if (/^\d$/.test(e.key)) taper(e.key); else if (e.key === 'Backspace') taper('C'); else if (e.key === 'Enter' && !(document.activeElement instanceof HTMLButtonElement)) taper('OK'); };
  dire(`Tape le code de ton ami. Pour l’instant, n’importe quel code ouvre.`, 6000);
}
let clavier: ((e: KeyboardEvent) => void) | null = null;

const NOMS: [Cle, string][] = [['son', 'le son'], ['filtre', 'le filtre vieille vidéo'], ['secousses', 'les mouvements de caméra']];
const hauteurLevier = (cle: Cle) => (reglages[cle] ? 0.045 : -0.045);

async function allerReglages(): Promise<void> {
  const { leviers } = lieu.plan;
  dire('');
  regie.grosPlan = true;
  await regie.aller({ ...vue('armoire'), duree: 3.4 }, 36);
  poserObjets(NOMS.map(([cle, nom], i) => ({
    nom: `Activer ${nom}`, centre: [leviers[i][0], -0.1, leviers[i][1] - 0.04], taille: [0.15, 0.14, 0.32], style: 'muet' as const, etat: () => reglages[cle],
    action: () => {
      const oui = basculer(cle);
      if (cle === 'son') volume(oui);
      son.levier();
      const l = lieu.leviers[i], de = l.position.y;
      void regie.animer(0.12, k => { l.position.y = de + (hauteurLevier(cle) - de) * k; });
      dire(`${nom[0].toUpperCase()}${nom.slice(1)} : ${oui ? 'oui' : 'non'}.`, 2200);
    },
  })), { texte: 'Reculer', action: () => void scene(reculer) });
  dire('Clique sur un levier.');
}

// ---------- la descente
const oeilMarche = (y: number): number => {
  const { y1, yb, n, h } = lieu.plan.escalier;
  return 1.62 - n * h * Math.min(1, Math.max(0, (y - y1) / (yb - y1)));
};

async function descendre(code: string | null): Promise<void> {
  const { porte: [px], cave } = lieu.plan;
  question.hidden = true; poserObjets([]); regie.grosPlan = false;
  dire(code ? '« On t’attend. »' : `« Entre, ${moi}. Ne touche à rien. »`, 3200);
  await regie.attendre(1.1);
  await fermerJudas();
  await regie.attendre(0.3);
  son.verrou(); regie.trembler(0.003);
  await regie.attendre(0.9);
  son.grincer();
  const ouvrir = regie.animer(1.8, k => { lieu.porte.rotation.y = 1.5 * (1 - (1 - k) ** 2); });
  await regie.attendre(0.9);
  room = code ? rejoindreRoom(code, moi) : creerRoom(moi);
  lieu.tele.eteindre(); lieu.inviteVisible = room.joueurs.length > 1;
  ambiance(0.35, 1);
  let claque = false;
  const marche: P3[] = [-0.6, 0.3, 1.2, 2.4, 3.6, 4.9].map(y => [px + 0.04, y, oeilMarche(y)]);
  marche.push(lieu.plan.vues['cave'][0]);
  await regie.aller({ par: marche, vers: [[px, 2, 1.2], [px, 3.2, -0.2], [px, 4.6, -1.4], [px, 6.2, cave.zc + 1.0], lieu.plan.vues['cave'][1]], duree: 9 }, 50, k => {
    if (k < 0.5 || claque) return;
    claque = true;                                          // la porte se referme toute seule derrière nous
    lieu.porte.rotation.y = 0; son.claquer(); ambiance(0.04, 1); regie.trembler(0.012);
    void panne('escalier');
  });
  await ouvrir;
  lieu.porte.rotation.y = 0;
  await arriver();
}

/** Coupure de courant : noir, puis la lampe revient en grésillant. */
async function panne(q: 'rue' | 'escalier' | 'cave', pendant?: () => void): Promise<void> {
  son.gresiller();
  lieu.courant[q] = 0.05; await regie.attendre(0.12); lieu.courant[q] = 0.8; await regie.attendre(0.08); lieu.courant[q] = 0;
  await regie.attendre(0.55); pendant?.();
  for (const f of [0.6, 0.1, 0.9, 0.3, 1]) { lieu.courant[q] = f; await regie.attendre(0.07); }
}

async function arriver(): Promise<void> {
  son.tele();
  if (room) lieu.tele.room(room, moi);
  await regie.animer(0.5, k => { lieu.teleAllumee = Math.random() * 0.4 + 0.6 * k; });
  lieu.teleAllumee = 1;
  if (!room) return;
  const { joueurs, code } = room;
  dire(joueurs.length > 1 ? `${joueurs[0].nom} est déjà là. Il manque une carte.` : `Room ouverte. Donne le ${code} à tes amis.`, 6500);
  room.surArrivee = j => {
    void panne('cave', () => { if (room) lieu.tele.room(room, moi); lieu.inviteVisible = true; });
    dire(`${j.nom} est là. Tu ne l’as pas entendu descendre.`, 5000);
  };
  objetsCave();
}

function objetsCave(): void {
  regie.grosPlan = true;                                    // les trois portes restent visibles, même sur téléphone
  const { table: t, portes, trappe, loge, standard, seau, cave } = lieu.plan, porteDe = (i: number): Pick<Objet, 'centre' | 'taille'> => ({ centre: [portes[i], cave.yf - 0.05, cave.zc + 1.2], taille: [0.98, 0.1, 2.4] });
  poserObjets([
    ...JEUX.map((j, i): Objet => ({
      nom: j.titre, ...(i < TRAPPE ? { ...porteDe(i), style: 'milieu' } : i === TRAPPE
        ? { centre: [trappe[0], cave.yf - 0.05, cave.zc + trappe[1]], taille: [trappe[2] * 2.3, 0.1, trappe[2] * 2.3] }
        : i === LOGE ? { centre: [loge[0], cave.yf - 0.2, cave.zc + loge[1] - 0.05], taille: [0.52, 0.1, 0.56], style: 'dessus' }
          : i === TELEPHONE ? { centre: [standard[0], cave.yf - 0.12, cave.zc + standard[1] - 0.04], taille: [0.46, 0.1, 0.78], style: 'dessus' }
            : { centre: [seau[0], seau[1], t[2] + seau[3] / 2], taille: [seau[2] * 2.4, seau[2] * 2, seau[3] * 1.2], style: 'dessus' }),
      survol: briller(i < TRAPPE ? `porteJeu${i}` : i === TRAPPE ? 'trappe' : i === LOGE ? 'loge' : i === TELEPHONE ? 'standard' : 'seau'), action: () => j.ferme ? (son.touche(), dire('Verrouillé. Quelqu’un prépare la table, derrière.')) : void scene(() => jouer(i)),
    })),
    { nom: 'Copier le code', centre: [t[0] - 0.03, t[1] - 0.1, t[2] + 0.26], taille: [0.62, 0.2, 0.5], style: 'dessus', action: copier, survol: briller('tele') },
  ], { texte: 'Remonter dans la ruelle', action: () => void scene(remonter) });
}

function copier(): void {
  if (!room) return;
  const { code } = room;
  son.touche();
  navigator.clipboard?.writeText(code).then(() => dire(`Code ${code} copié. Envoie-le à tes amis.`), () => dire(`Le code est ${code}.`));
}

async function remonter(): Promise<void> {
  regie.grosPlan = false;
  const { porte: [px] } = lieu.plan;
  poserObjets([]); dire('« Déjà ? »', 2500);
  room?.quitter(); room = null;
  const marche: P3[] = [4.8, 3.6, 2.4, 1.2, 0.85].map(y => [px + 0.04, y, oeilMarche(y) + 0.02]);
  await regie.aller({ par: marche, vers: [[px + 1.9, 5.6, -1.2], [px + 0.5, 3.4, 0.3], [px, 1.2, 1.4], [px, 0, 1.6], [px, -1, 1.6]], duree: 6 }, 40);
  await regie.fondu(1, 0.4);
  son.claquer(); ambiance(1, 0);
  lieu.teleAllumee = 0; lieu.inviteVisible = false; lieu.guetteurVisible = true;
  const [p, c] = lieu.plan.vues['rue'];
  regie.poser(p, c); regie.champ = 34;
  await regie.attendre(0.5);
  objetsRue();
  await regie.fondu(0, 1);
}

// ---------- les jeux, un par porte, de gauche à droite
interface Jeu { /** Lumière pas encore prête : la porte reste close. */ ferme?: boolean; page: string; titre: string; /** Dessiné en 1280 × 800 : à agrandir d'un bloc. */ fixe?: boolean }
const JEUX: Jeu[] = [
  { page: 'saignee.html', titre: 'La Saignée' },
  { page: 'roulette/index.html', titre: 'La roulette', fixe: true },
  { page: 'chevrotine.html', titre: 'Chevrotine' },
  { page: 'doigts.html', titre: 'Cinq Doigts' },
  { page: 'veille.html', titre: 'Ronde de nuit' },
  { page: 'standard.html', titre: 'Le Standard' },
  { page: 'puits.html', titre: 'Le Puits' },
];
/** Quatre jeux n'ont pas de porte : on y entre par la trappe de la chaudière, le moniteur accroché au mur, le vieux téléphone et le seau posé sur la table. */
const TRAPPE = 3, LOGE = 4, TELEPHONE = 5;
let ouvert: Jeu | null = null;

/** Celui-là se joue dans la ruelle même : on y entre par la fenêtre éclairée. */
const ALLEE: Jeu = { page: 'ruelle.html', titre: 'Ne bouge plus' };

async function jouer(i: number): Promise<void> {
  if (i > TELEPHONE) await tomber(); else await approcher(i);
  await asseoir(JEUX[i]);
}

/** On lève les yeux vers la fenêtre : la silhouette s'en va, la lumière aussi. */
async function jouerAllee(): Promise<void> {
  const [x, z] = lieu.plan.fenetre;
  poserObjets([]); dire(''); regie.grosPlan = true;
  await regie.aller({ par: [[0.1, -4.4, 1.65]], vers: [[x, 0, z]], duree: 2.6 }, 30);
  lieu.guetteurVisible = false; revient = 60; await regie.attendre(0.7);
  dire('Il est descendu.', 2400); await regie.attendre(1.2);
  void panne('rue'); await regie.fondu(1, 0.9);
  await asseoir(ALLEE);
}

async function asseoir(jeu: Jeu): Promise<void> {
  $('#table button').textContent = jeu === ALLEE ? 'Faire demi-tour' : 'Quitter la table';
  ouvert = jeu; cadre.title = ouvert.titre;
  table.hidden = false; cadrer();
  await new Promise<void>(ok => { cadre.onload = () => ok(); cadre.src = ouvert!.page; });
  tourne = false; pause(true); cadre.focus();
  $('#table button').onclick = () => void scene(quitterTable);
}

/** On se penche sur le seau, et il n'a pas de fond. */
async function tomber(): Promise<void> {
  const { seau: [x, y, , h], table: [, , z] } = lieu.plan;
  poserObjets([]); dire('');
  await regie.aller({ par: [[x + 0.1, y - 1.3, z + 0.9], [x, y - 0.22, z + h + 0.42]], vers: [[x, y, z + 0.1], [x, y + 0.02, z]], duree: 2.2 }, 44);
  son.metal(); void regie.aller({ par: [[x, y - 0.01, z + h - 0.06]], vers: [[x, y, z - 1]], duree: 1.3, marche: false }, 44);
  await regie.attendre(0.5); await regie.fondu(1, 0.7);
}

async function approcher(i: number): Promise<void> {
  const { portes, trappe, loge, standard, cave: { yf, yc, zc } } = lieu.plan, bas = i === TRAPPE, mur = i === LOGE, tel = i > LOGE;
  const x = tel ? standard[0] : mur ? loge[0] : bas ? trappe[0] : portes[i], z = zc + (tel ? standard[1] + 0.2 : mur ? loge[1] + 0.28 : bas ? 1.0 : 1.6), milieu = portes[1], cote = i === 0 || mur ? -1 : 1;
  poserObjets([]); dire('');
  await regie.aller({
    par: [[milieu + cote * 1.35, yc + 1.0, zc + 1.6], [milieu + cote * 1.95, yc + 2.5, zc + (bas ? 1.35 : 1.6)], [x + (i === 1 ? 1.2 : 0), yf - 1.8, z], [x + 0.08, yf - 1.35, z]],
    vers: [[x + (i === 1 ? 1.2 : 0), yf, z - 0.4], [x, yf, z - 0.3], [x, yf, z - 0.3], [x, yf + 1, z - 0.25]], duree: 5.4,
  }, 44);
  if (mur) {                                                  // on colle l'œil au moniteur, et la neige prend tout l'écran
    son.gresiller();
    void regie.aller({ par: [[x, yf - 0.36, z - 0.28]], vers: [[x, yf + 1, z - 0.28]], duree: 1.9, marche: false }, 44);
    await regie.attendre(1.2); await regie.fondu(1, 0.8);
  } else if (tel) {                                           // il sonne, on décroche, et tout devient noir
    son.sonnerie(); await regie.attendre(1.3);
    void regie.aller({ par: [[x - 0.12, yf - 0.62, z - 0.14]], vers: [[x - 0.05, yf + 1, z - 0.24]], duree: 1.6, marche: false }, 44);
    await regie.attendre(0.7); son.clic(); await regie.fondu(1, 0.8); son.voix(0.5, 20); await regie.attendre(0.8);
  } else await franchir(i, x, z);
}

/** Ouvre la porte ou la trappe du jeu, et passe de l'autre côté. */
async function franchir(i: number, x: number, z: number): Promise<void> {
  const { yf } = lieu.plan.cave, bas = i === TRAPPE;
  son.grincer();
  await regie.animer(1.7, k => { lieu.portesJeu[i].rotation.y = (bas ? -2.1 : 1.45) * (1 - (1 - k) ** 2); });
  void regie.aller({ par: [[x, yf + 0.5, z]], vers: [[x + 0.05, yf + 2, z - 0.1]], duree: 2.2 }, 44);
  await regie.attendre(1);
  await regie.fondu(1, 1);
}

async function quitterTable(): Promise<void> {
  const dehors = ouvert === ALLEE;
  cadre.onload = null; cadre.src = 'about:blank'; table.hidden = true; ouvert = null;
  pause(false); volume(reglages.son); relancer();
  for (const p of lieu.portesJeu) p.rotation.y = 0;
  son.claquer();
  const [p, c] = lieu.plan.vues[dehors ? 'rue' : 'cave'];
  regie.poser(p, c); regie.champ = dehors ? 34 : 50;
  if (dehors) { regie.grosPlan = false; lieu.courant.rue = 1; lieu.guetteurVisible = true; objetsRue(); } else objetsCave();
  await regie.fondu(0, 0.9);
}

function cadrer(): void {
  cadre.classList.toggle('fixe', ouvert?.fixe ?? false);
  cadre.style.transform = ouvert?.fixe ? `scale(${Math.min(innerWidth / 1280, innerHeight / 800)}) translate(-50%, -50%)` : '';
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

// ---------- boucle et démarrage
let tourne = false, avant = 0, temps = 0;
const JUDAS = new THREE.Vector3();
function avancer(dt: number): void {
  temps += dt;
  JUDAS.copy(v(lieu.plan.porte[0], 0, lieu.plan.porte[3])).project(regie.camera);
  lieu.regarder(regie.pointeur.x - JUDAS.x, regie.pointeur.y - JUDAS.y);
  lieu.animer(temps, dt, -regie.position.z);
  regie.image(lieu.scene, temps, dt);
  if (!ui.occupe) ui.placer();
  surveillerFenetre(dt);
}
function boucle(ms: number): void {
  if (!tourne) return;
  const dt = Math.min(0.1, (ms - avant) / 1000); avant = ms;
  avancer(dt);
  if (regie.surveiller(dt)) regie.tailler(innerWidth, innerHeight);
  requestAnimationFrame(boucle);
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
  ui = new Interface(regie);
  const petit = Math.min(screen.width, screen.height) < 600;
  try {
    await Promise.all([lieu.charger(petit, k => { charge.lastElementChild!.textContent = `${Math.round(k * 100)} %`; }), document.fonts.load('40px "Special Elite"').catch(() => [])]);
  } catch (e) {
    console.error(e);
    charge.textContent = 'La ruelle n’a pas pu se charger. Vérifie ta connexion et recharge la page.';
    return;
  }
  NOMS.forEach(([cle], i) => { lieu.leviers[i].position.y = hauteurLevier(cle); });
  lieu.afficheur.chiffres('');
  regie.poser([0.05, -8.7, 1.62], [0.12, 0, 1.7]); regie.champ = 34;
  regie.tailler(innerWidth, innerHeight);
  addEventListener('resize', () => { regie.tailler(innerWidth, innerHeight); cadrer(); ui.placer(); });
  const viser = (e: PointerEvent) => regie.pointeur.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2);
  addEventListener('pointermove', viser); addEventListener('pointerdown', viser);
  addEventListener('keydown', e => { if (e.key === 'Escape') ui.echap(); else clavier?.(e); });

  regie.image(lieu.scene, 0, 0);
  charge.hidden = true; entrer.hidden = false; $('#entree .petit').hidden = false;
  entrer.onclick = () => {
    entrer.onclick = null;
    reveiller(); ambiance(1, 0);
    entree.classList.add('partie'); window.setTimeout(() => { entree.hidden = true; }, 1300);
    relancer();
    void scene(async () => { await regie.aller({ ...vue('rue'), duree: 3.4 }, 34); objetsRue(); });
  };
  if (import.meta.env.MODE !== 'production') Object.assign(window, { essai: { lieu, regie, avancer, arreter: () => { tourne = false; } } });
}

void demarrer();
