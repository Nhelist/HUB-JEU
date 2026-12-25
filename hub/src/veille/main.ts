import { $, type Interface, type Objet } from '../interface';
import { demander, demarrer, record } from '../partie';
import type { Regie } from '../regie';
import { nomGarde } from '../reglages';
import { son } from '../son';
import { avancer, CAMERAS, GENRES, heure, LIMITE, nouvelleNuit, signaler, type Etat, type Genre } from './regles';
import { LIGNES, Loge } from './table';

const alea = Math.random, rouge = $('#rouge'), moi = nomGarde();
const RECORD = 'hub.ronde';
let regie: Regie, ui: Interface, loge: Loge, e: Etat;
let auTelephone = false, fini: (() => void) | null = null;
const dire = (t: string, duree?: number) => ui.dire(t, duree);
const attendre = (s: number) => regie.attendre(s);

/** Ce que l'on entend, ou voit à la porte, selon ce qu'on a laissé passer. */
const SIGNES = ['', 'Une porte claque, loin.', 'Des pas dans le couloir.', 'Il est derrière la porte.'];

function passer(dt: number): void {
  if (!fini || e.fin) return;
  const x = avancer(e, dt, auTelephone ? null : loge.camera, alea);
  loge.heure = heure(e);
  if (x) {
    if (e.fin !== 'pris') loge.films.changer(x.id, true);
    const n = e.actives.length; loge.menace = Math.min(1, n / (LIMITE - 1));
    if (n === 2) son.pas(); if (n >= 3) { son.frapper(); regie.trembler(0.006); }
    if (n >= 2 && n < LIMITE && !auTelephone) dire(SIGNES[n], 3200);
  }
  if (e.fin) { ui.poser([]); fini(); }
}

async function appeler(genre: Genre): Promise<void> {
  if (auTelephone || e.fin) return;
  auTelephone = true; const cam = loge.camera;
  loge.cocher(genre); son.craie(); dire('« … »', 0); loge.brouiller(true);
  await loge.decrocher(true); await attendre(1.5);
  if (!e.fin) {
    const x = signaler(e, cam, genre);
    if (x) {
      loge.films.changer(x.id, false); loge.menace = Math.min(1, e.actives.length / (LIMITE - 1));
      loge.cocher(genre, 'juste'); son.accord(); dire('« C’est noté. On s’en occupe. »', 2600);
    } else { loge.cocher(genre, 'faux'); son.refus(); dire('« Il n’y a rien de tel. Tu lui fais gagner du temps. »', 3200); }
  }
  loge.brouiller(false); await loge.decrocher(false);
  auTelephone = false;
}

function commandes(): void {
  ui.poser([
    ...CAMERAS.map((c, i): Objet => ({ nom: `Caméra ${i + 1}`, centre: loge.placeTouche(i), taille: [0.108, 0.10, 0.03], style: 'muet', action: () => { if (!auTelephone && !e.fin) loge.choisir(c); } })),
    ...GENRES.map((g): Objet => ({ nom: LIGNES[g], ...loge.placeLigne(g), style: 'muet', action: () => void appeler(g), survol: k => { if (!auTelephone) loge.ecrire(k ? g : null); } })),
  ]);
}

async function cadrer(vue: 'jeu' | 'assis' | 'porte', duree = 0.8): Promise<void> {
  const [p, c] = loge.plan.vues[vue]; await regie.aller({ par: [p], vers: [c], duree, marche: false }, CHAMP[vue]);
}
/** Sur un écran en hauteur, on se penche : la fiche doit rester facile à toucher. */
const CHAMP = { jeu: innerWidth < innerHeight ? 36 : 84, assis: 50, porte: 34 };

async function nuit(n: number): Promise<boolean> {
  loge.films.toutRanger(); loge.menace = 0; loge.courant = 1; auTelephone = false;
  e = nouvelleNuit(n); loge.heure = heure(e); rouge.style.opacity = '0';
  dire(n === 1 ? 'Minuit. Fais le tour des pièces et retiens tout.' : `Nuit ${n}. Il a pris l’habitude.`, 4600);
  loge.choisir('rue'); commandes();
  await new Promise<void>(ok => { fini = ok; }); fini = null;
  ui.poser([]);
  while (auTelephone) await attendre(0.1);
  return e.fin === 'aube';
}

async function pris(): Promise<void> {
  dire('', 0); loge.eteindre(); son.gresiller(); await attendre(0.9);
  loge.menace = 0; son.verrou(); await attendre(1.0);
  await cadrer('porte', 1.1); dire('Il n’est plus derrière la porte.', 2400); await attendre(1.6); son.grincer(); await attendre(1.0);
  dire('', 0); await cadrer('jeu', 0.9); loge.montrerLoge(); son.tele(); await attendre(3.2);
  loge.courant = 0; son.claquer(); loge.brouiller(true); regie.trembler(0.05); rouge.style.opacity = '.9'; await attendre(0.35);
  regie.noir = 1; son.rire(); await attendre(1.4);
}

async function garde(): Promise<void> {
  for (let n = 1; ; n++) {
    if (await nuit(n)) {
      loge.eteindre(); son.sonnette(); dire('Six heures.', 2400); await attendre(1.8);
      const mieux = record(RECORD, n);
      const r = await demander(`Nuit ${n} terminée.\n${e.signales} incident${e.signales > 1 ? 's' : ''} signalé${e.signales > 1 ? 's' : ''}${e.erreurs ? `, ${e.erreurs} fausse${e.erreurs > 1 ? 's' : ''} alerte${e.erreurs > 1 ? 's' : ''}` : ''}.${mieux ? '\nC’est ton record.' : ''}`, 'Nuit suivante', 'Rendre les clés');
      if (r === 1) return;
    } else {
      await pris();
      await demander(`Il t’a trouvé à ${heure(e)}${n > 1 ? `, la nuit ${n}` : ''}.`, 'Reprendre le poste');
      loge.brouiller(false); loge.eteindre(); rouge.style.opacity = '0'; await regie.fondu(0, 1);
      return;
    }
  }
}

addEventListener('keydown', ev => { const i = Number(ev.key) - 1; if (fini && !auTelephone && !e.fin && CAMERAS[i]) loge.choisir(CAMERAS[i]); });

void demarrer({
  table: r => new Loge(r), vue: 'jeu', champ: CHAMP.jeu,
  pret: s => { ({ regie, ui, table: loge } = s); e = nouvelleNuit(1); loge.films.toutRanger(); loge.suivre = passer; regie.grosPlan = true; },
  accueil: () => dire(`« Tu es en retard${moi ? `, ${moi}` : ''}. Assieds-toi. »`, 2600),
  jouer: async () => { await attendre(1.4); for (;;) await garde(); },
  essai: () => e,
});
