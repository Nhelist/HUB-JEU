import { $, type Interface } from '../interface';
import { crier, preparerCri } from '../cri';
import { demander, demarrer, record } from '../partie';
import type { Regie } from '../regie';
import { nomGarde } from '../reglages';
import { son } from '../son';
import { annoncer, choisir, contester, enJeu, lancer, monte, nouvellePartie, refusAnnonce, DOIGTS, type Annonce, type Camp, type Choix, type Etat, type Evenement } from './regles';
import type { Touche } from './pieces';
import { Table } from './table';

const alea = Math.random;
const rouge = $('#rouge');
const moi = nomGarde();
const NOMBRES = ['', 'Un', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept', 'Huit', 'Neuf', 'Dix'];
const enMots = ({ nombre, face }: Annonce) => `${NOMBRES[nombre]} dé${nombre > 1 ? 's' : ''} de ${face}`;
const doigts = (n: number) => `${n} doigt${n > 1 ? 's' : ''}`;

let regie: Regie, ui: Interface, table: Table, e: Etat;
const dire = (t: string, duree?: number) => ui.dire(t, duree);
const attendre = (s: number) => regie.attendre(s);

function afficher(): void {
  const a = e.annonce;
  table.compteur.annonce(a ? (a.de === 'joueur' ? 'Tu dis' : 'Il dit') : 'Personne n’a parlé', a?.nombre ?? null, a?.face ?? 2, `${enJeu(e)} dés sur la table`);
  table.ardoise.ecrire(null, a ? enMots(a) : '', [], false);
}

async function cadrer(vue: 'jeu' | 'ardoise'): Promise<void> {
  const [p, c] = vue === 'jeu' ? table.plan.vues.jeu : table.ardoise.vue();
  regie.grosPlan = vue === 'ardoise';
  await regie.aller({ par: [p], vers: [c], duree: 0.55, marche: false }, CHAMP[vue]);
}
const CHAMP = { jeu: 60, ardoise: 58 };

// ---------- mise en scène
async function jouerAnnonce(ev: Extract<Evenement, { quoi: 'annonce' }>): Promise<void> {
  son.craie(); afficher();
  if (ev.de === 'joueur') { dire(`« ${enMots(ev.annonce)}. »`, 2200); await attendre(0.8); return; }
  table.cible = regie.position.clone();
  dire(`« ${enMots(ev.annonce)}. »`, 0); await attendre(0.7);
  if (alea() < (ev.bluff ? 0.8 : 0.1)) await table.trahir();
  await attendre(0.4); table.cible = null;
}

async function jouerVerdict(ev: Extract<Evenement, { quoi: 'verdict' }>, mortel: boolean): Promise<void> {
  const lui = ev.de === 'croupier', { nombre, face } = ev.annonce;
  if (ev.exact) { son.sonnette(); dire(lui ? 'Il tape sur la sonnette. « Exactement. »' : '« Exactement. »', 2600); } else dire('« Menteur. »', 2200);
  await attendre(1.1);
  await table.decouvrir('croupier'); await attendre(0.4);
  dire(`Il en faut ${ev.exact ? 'pile ' : ''}${nombre}.`, 0);
  table.compteur.annonce('On compte', 0, face, `il en faut ${nombre}`);
  await table.compter(face, n => table.compteur.annonce('On compte', n, face, `il en faut ${nombre}`));
  await attendre(0.5);
  const total = ev.compte ? `Il y en a ${ev.compte}.` : 'Il n’y en a aucun.';
  if (!ev.perdant) {
    dire(`${total} ${ev.regagne ? (lui ? 'Il se recoud un doigt.' : 'Il te recoud un doigt.') : lui ? 'Il a déjà tous ses doigts.' : 'Tu as déjà tous tes doigts.'}`, 3400);
    if (ev.regagne) await table.recoudre(ev.regagne);
    await attendre(1.4); return;
  }
  const perd = ev.perdant === 'joueur';
  dire(`${total} ${perd ? 'Tu as tort. Ne bouge pas.' : 'Il a tort. Il tend la main.'}`, 3400); await attendre(1.1);
  await table.couper(ev.perdant, () => {
    regie.trembler(perd ? 0.04 : 0.012);
    if (!perd) return;
    rouge.style.opacity = '.9'; if (mortel) son.acouphene();
    if (!mortel) void regie.animer(1.5, k => { rouge.style.opacity = String(0.9 * (1 - k)); });
  });
  if (!mortel) dire(perd ? `Il t’en reste ${e.doigts.joueur}.` : `Il lui en reste ${e.doigts.croupier}.`, 2600);
}

async function derouler(evs: Evenement[]): Promise<Camp | null> {
  for (const ev of evs) switch (ev.quoi) {
    case 'lance':
      afficher(); await table.lancer(e.des); await table.decouvrir('joueur');
      dire(ev.premier === 'joueur' ? 'Tu parles en premier.' : 'Il parle en premier.', 2200); await attendre(0.7); break;
    case 'annonce': await jouerAnnonce(ev); break;
    case 'verdict': await jouerVerdict(ev, evs.some(x => x.quoi === 'fin')); break;
    case 'fin': return ev.gagnant;
  }
  return null;
}

// ---------- le tour du joueur
/** La plus petite annonce permise, ou null si on ne peut plus monter. */
function plusBasse(): Annonce | null {
  const a = e.annonce;
  if (!a) return { nombre: 1, face: 2 };
  if (a.face < 6) return { nombre: a.nombre, face: a.face + 1 };
  return a.nombre < enJeu(e) ? { nombre: a.nombre + 1, face: 2 } : null;
}

function monTour(): Promise<Choix> {
  return new Promise(ok => {
    const finir = (c: Choix) => { ui.poser([]); ok(c); };
    const base = plusBasse(), [gx, gy] = [table.positionGobelet().x, -table.positionGobelet().z], [, , rg, hg] = table.plan.gobelet, [sx, sy] = table.plan.sonnette;
    const principal = (): void => {
      const [, c] = table.ardoise.vue();
      ui.poser([
        ...(base ? [{ nom: e.annonce ? 'Monter' : 'Annoncer', centre: c, taille: [0.42, 0.27, 0.08] as [number, number, number], style: 'dedans' as const, action: () => void ui.scene(async () => { ui.poser([]); dire(''); await cadrer('ardoise'); composer(); }) }] : []),
        ...(e.annonce ? [
          { nom: 'Menteur', centre: [gx, gy, hg / 2] as [number, number, number], taille: [rg * 2.4, rg * 2, hg] as [number, number, number], style: 'dessus' as const, action: () => finir({ faire: 'contester', exact: false }) },
          { nom: 'Exact', centre: [sx, sy, 0.025] as [number, number, number], taille: [0.12, 0.12, 0.07] as [number, number, number], action: () => finir({ faire: 'contester', exact: true }), survol: (k: number) => { if (k) dire('Exact : si le compte tombe juste, tu regagnes un doigt. Sinon, tu en perds un.', 0); else dire(''); } },
        ] : []),
      ]);
    };
    const choix: Annonce = { ...(base ?? { nombre: 1, face: 2 }) };
    const composer = (): void => {
      const avant = e.annonce ? `Il dit : ${enMots(e.annonce).toLowerCase()}` : 'À toi de parler';
      const ecrire = () => table.ardoise.ecrire(choix, avant, e.des.joueur, !refusAnnonce(e, choix));
      const taper = (t: Touche): void => {
        if (t === 'annoncer') {
          const non = refusAnnonce(e, choix);
          if (non) { son.refus(); dire(non); return; }
          void ui.scene(async () => { ui.poser([]); dire(''); await cadrer('jeu'); }).then(() => finir({ faire: 'annoncer', annonce: { ...choix } }));
          return;
        }
        if (t === 'plus') choix.nombre = Math.min(enJeu(e), choix.nombre + 1);
        else if (t === 'moins') choix.nombre = Math.max(1, choix.nombre - 1);
        else choix.face = t === 'apres' ? (choix.face === 6 ? 2 : choix.face + 1) : choix.face === 2 ? 6 : choix.face - 1;
        son.craie(); dire(monte(choix, e.annonce) ? '' : 'Il faut monter : plus de dés, ou une face plus haute.', 0); ecrire();
      };
      ecrire();
      const zone = (t: Touche, nom: string, l = 0.075, h = 0.075) => ({ nom, centre: table.ardoise.placeTouche(t), taille: [l, h, 0.004] as [number, number, number], style: 'muet' as const, action: () => taper(t) });
      ui.poser([zone('moins', 'Un dé de moins'), zone('plus', 'Un dé de plus'), zone('avant', 'Face précédente'), zone('apres', 'Face suivante'), zone('annoncer', 'Annoncer', 0.24, 0.05)],
        { texte: 'Poser la craie', action: () => void ui.scene(async () => { ui.poser([]); dire(''); await cadrer('jeu'); afficher(); principal(); }) });
    };
    principal();
  });
}

// ---------- la partie
async function duel(mesDoigts: number): Promise<Camp> {
  e = nouvellePartie(alea, mesDoigts); table.poserDoigts(e.doigts);
  for (;;) {
    let gagnant = await derouler(lancer(e, alea));
    for (let evs: Evenement[] = []; evs[0]?.quoi !== 'verdict';) {
      let c: Choix;
      if (e.tour === 'joueur') { c = await monTour(); dire(''); }
      else { table.cible = table.positionGobelet().clone(); await attendre(1.1 + alea() * 0.9); c = choisir(e, alea); }
      evs = c.faire === 'annoncer' ? annoncer(e, c.annonce) : contester(e, c.exact);
      gagnant = await derouler(evs);
    }
    if (gagnant) return gagnant;
    await attendre(0.5);
  }
}

async function serie(): Promise<void> {
  preparerCri();
  for (let victoires = 0, reste = DOIGTS; ;) {
    if (await duel(reste) === 'joueur') {
      victoires++; reste = Math.min(DOIGTS, e.doigts.joueur + 1);
      dire('Il n’a plus rien pour tenir ses dés.', 2600); await table.toucher(true); await attendre(0.6);
      const mieux = record('hub.doigts', victoires);
      const r = await demander(`Tu repars avec ${doigts(e.doigts.joueur)}.\n${victoires > 1 ? `${victoires} victoires de suite.` : 'Première victoire.'}${mieux ? ' C’est ton record.' : ''}`, 'Encore', 'S’arrêter là');
      await table.revenir();
      if (r === 1) return;
      dire(reste > e.doigts.joueur ? 'Il t’en recoud un. Les siens ont repoussé.' : 'Les siens ont repoussé.', 3600); await attendre(1.4);
    } else {
      dire('', 0); await regie.fondu(1, 1.2); rouge.style.opacity = '0'; await crier();
      await demander(victoires ? `Tu ne peux plus rien tenir.\nTu l’avais battu ${victoires} fois.` : 'Tu ne peux plus rien tenir.\nIl balaie le billot.', 'Recommencer');
      await regie.fondu(0, 1);
      return;
    }
  }
}

void demarrer({
  regles: { jeu: 'doigts', joueurs: 1, entrer: 'Poser les mains' },
  table: r => new Table(r), vue: 'jeu', champ: CHAMP.jeu,
  pret: s => { ({ regie, ui, table } = s); e = nouvellePartie(alea); e.annonce = null; afficher(); table.poserDoigts(e.doigts); },
  accueil: () => dire(`« Les mains sur le billot${moi ? `, ${moi}` : ''}. »`, 2600),
  jouer: async () => { dire('Quand il ment, son œil le trahit. Pas toujours.', 4200); await attendre(2.2); for (;;) await serie(); },
  essai: () => e,
});
