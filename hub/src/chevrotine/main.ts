import type { P3 } from '../cuisson';
import { $, type Interface, type Objet as Zone } from '../interface';
import { crier, preparerCri } from '../cri';
import { demander, demarrer, record } from '../partie';
import type { Regie } from '../regie';
import { nomGarde, reglages } from '../reglages';
import { son } from '../son';
import { autre, choisir, nouvelleManche, peutVoler, recharger, refus, tirer, utiliser, type Camp, type Cartouche, type Choix, type Etat, type Evenement, type Objet } from './regles';
import { Table } from './table';

const NOMS: Record<Objet, [string, string]> = {
  loupe: ['Loupe', 'montre la cartouche engagée.'],
  cigarettes: ['Cigarettes', 'te rendent une dent.'],
  biere: ['Bière', 'éjecte la cartouche engagée.'],
  scie: ['Scie', 'le prochain tir arrache deux dents.'],
  menottes: ['Menottes', 'il passe son prochain tour.'],
  telephone: ['Téléphone', 'une voix te dit une cartouche à venir.'],
  inverseur: ['Inverseur', 'la cartouche engagée change de type.'],
  adrenaline: ['Adrénaline', 'vole-lui un objet et sers-t’en aussitôt.'],
  pilules: ['Pilules périmées', 'deux dents gagnées, ou une perdue.'],
};
const GAIN = 100;
const alea = Math.random;
const rouge = $('#rouge');
const moi = nomGarde() || 'Toi';
const accord = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const tactile = matchMedia('(pointer: coarse)').matches;

let regie: Regie, ui: Interface, table: Table, e: Etat;
let coups = 0;

const dire = (t: string, duree?: number) => ui.dire(t, duree);
const attendre = (s: number) => regie.attendre(s);

type Vue = 'assis' | 'table' | 'face';
let vueCourante: Vue = 'assis';
async function cadrer(vue: Vue, duree = 0.7): Promise<void> {
  if (vue === vueCourante || !reglages.secousses) return;
  vueCourante = vue;
  const [p, c] = table.plan.vues[vue];
  await regie.aller({ par: [p], vers: [c], duree, marche: false }, CHAMP[vue]);
}
const CHAMP: Record<Vue, number> = { assis: 60, table: 58, face: 40 };

function compter(): void {
  table.compteur.vies([{ nom: 'Lui', vies: e.vies.croupier, max: e.viesMax }, { nom: moi, vies: e.vies.joueur, max: e.viesMax }]);
}
async function dents(c: Camp): Promise<void> { compter(); await table.changerDents(c, e.vies[c], e.viesMax); }

// ---------- mise en scène des événements
async function jouerRecharge(ev: Extract<Evenement, { quoi: 'recharge' }>): Promise<void> {
  table.scier(false); table.liberer('joueur'); table.liberer('croupier'); table.cible = null;
  const n = Math.max(ev.recus.joueur.length, ev.recus.croupier.length);
  if (n) {
    dire('Il ouvre la boîte. Chacun sa part.', 2600);
    for (let i = 0; i < n; i++) await Promise.all((['joueur', 'croupier'] as const).map(c => { const r = ev.recus[c][i]; return r ? table.donner(c, r.objet, r.place) : Promise.resolve(); }));
    await attendre(0.3);
  }
  await cadrer('table');
  await table.montrer(ev.vives, ev.blanches);
  dire(`${accord(ev.vives, 'vive')}. ${accord(ev.blanches, 'blanche')}.`, 3400);
  await attendre(2);
  await table.charger1(); son.pompe();
  dire('L’ordre, il le garde pour lui.', 2400);
  await cadrer('assis');
}

async function jouerTir(ev: Extract<Evenement, { quoi: 'tir' }>, suite: Evenement[]): Promise<void> {
  const mortel = suite.some(x => x.quoi === 'fin'), vive = ev.type === 'vive';
  coups++;
  if (ev.de === 'joueur') { await table.bouger(ev.sur === 'joueur' ? 'viseMoi' : 'viseLui', 0.45); await attendre(ev.sur === 'joueur' ? 1.0 : 0.6); }
  else {
    table.cible = ev.sur === 'joueur' ? regie.position.clone() : table.positionArme;
    await table.bouger(ev.sur === 'joueur' ? 'luiVersMoi' : 'luiVersLui', 0.7);
    dire(ev.sur === 'joueur' ? 'Il te vise.' : 'Il retourne le canon vers son écran.', 1800); await attendre(1.3);
  }
  if (!vive) {
    son.clic(); dire('Clic.', 1100); await attendre(0.7);
  } else {
    table.feu(); regie.trembler(0.035);
    if (ev.sur === 'croupier') { await table.toucher(mortel); }
    else {
      rouge.style.opacity = '1'; regie.noir = 1; son.acouphene();
      await attendre(mortel ? 1.6 : 1.1);
      if (!mortel) { rouge.style.opacity = '.75'; await regie.fondu(0, 0.9); }
    }
  }
  await dents(ev.sur);
  if (mortel) return;
  await Promise.all([table.bouger('repos', 0.55), regie.animer(0.9, k => { rouge.style.opacity = String(Number(rouge.style.opacity) * (1 - k)); })]);
  await table.ejecter(ev.type); table.scier(false); table.cible = null;
}

async function jouerObjet(ev: Extract<Evenement, { quoi: 'objet' }>): Promise<void> {
  const lui = ev.de === 'croupier', proprietaire = ev.vole ? autre(ev.de) : ev.de, [nom] = NOMS[ev.objet], type = (c?: Cartouche) => (c === 'vive' ? 'vive' : 'blanche');
  if (lui) { table.cible = table.positionArme; dire(ev.vole ? `Il te prend : ${nom.toLowerCase()}.` : `Il prend : ${nom.toLowerCase()}.`, 2400); }
  else dire('');
  await table.utiliser(proprietaire, ev.de, ev.objet, ev.place, async () => {
    switch (ev.objet) {
      case 'loupe':
        if (lui) { await attendre(0.8); dire('Il regarde dans la chambre. Il ne dit rien.', 2400); await attendre(1.2); }
        else { son.pompe(); dire(`Elle est ${type(ev.vu)}.`, 2600); await table.reveler(ev.vu!); }
        break;
      case 'biere': son.boire(); await attendre(1); await table.ejecter(ev.vu!); dire(`Une ${type(ev.vu)} roule sur le tapis.`, 2200); await attendre(0.6); break;
      case 'scie': await table.couperCanon(); if (lui) dire('Le canon est plus court. Pas la douleur.', 2200); break;
      case 'menottes': dire(lui ? 'Clac. Tu passeras ton prochain tour.' : 'Clac. Il passera son prochain tour.', 2400); await attendre(0.7); break;
      case 'telephone': {
        son.sonnerie(); await attendre(1);
        const texte = ev.rang === undefined ? '« Pas de chance… »' : `« La ${ev.rang}ᵉ… ${type(ev.vu)}. »`;
        dire(lui ? 'Une voix lui parle. Il hoche l’écran.' : texte, 3400); await attendre(lui ? 1 : 1.8); break;
      }
      case 'inverseur': son.levier(); await attendre(0.3); son.accord(); if (!lui) dire('Ce qui était vif ne l’est plus. Et l’inverse.', 2400); await attendre(0.8); break;
      case 'adrenaline': son.piqure(); regie.trembler(0.01); await attendre(0.7); break;
      case 'cigarettes': son.briquet(); await attendre(1.1); if (!ev.soin) dire('Rien ne repousse. Il ne manquait pas de dent.', 2200); await dents(ev.de); break;
      case 'pilules':
        son.dent(); await attendre(0.9);
        if (ev.soin === -1) { son.refus(); if (!lui) { rouge.style.opacity = '.7'; void regie.animer(1.4, k => { rouge.style.opacity = String(0.7 * (1 - k)); }); } dire(lui ? 'Son écran saute. Mauvais lot.' : 'Ta bouche a un goût de cuivre. Mauvais lot.', 2600); }
        else dire(lui ? 'Ses dents repoussent.' : ev.soin ? 'Ça repousse. Ça démange.' : 'Rien ne se passe.', 2400);
        await dents(ev.de); await attendre(0.5); break;
    }
  });
  if (lui) table.cible = null;
}

async function derouler(evs: Evenement[]): Promise<Camp | null> {
  for (const ev of evs) {
    if (ev.quoi === 'recharge') await jouerRecharge(ev);
    else if (ev.quoi === 'tir') await jouerTir(ev, evs);
    else if (ev.quoi === 'objet') await jouerObjet(ev);
    else if (ev.quoi === 'fin') return ev.gagnant;
    else if (ev.saute) { table.liberer(ev.saute); son.verrou(); dire(ev.saute === 'croupier' ? 'Il tire sur ses chaînes. Encore à toi.' : 'Tu tires sur tes chaînes. Encore à lui.', 2400); await attendre(1.2); }
  }
  return null;
}

// ---------- le tour du joueur
const CASE: P3 = [0.17, 0.17, 0.06];
let dernierTouche = '';

function monTour(): Promise<Choix> {
  return new Promise(ok => {
    const finir = (c: Choix) => { ui.poser([]); ok(c); };
    /** Au doigt, un premier appui explique, le second utilise. */
    const confirmer = (cle: string, texte: string, f: () => void) => () => {
      if (tactile && dernierTouche !== cle) { dernierTouche = cle; dire(`${texte} Touche encore pour t’en servir.`, 5000); return; }
      dernierTouche = ''; f();
    };
    const zonesObjets = (c: Camp, utilisable: (i: number) => boolean, f: (i: number) => void): Zone[] => e.objets[c].flatMap((o, i): Zone[] => {
      if (!o || (c === 'croupier' && !utilisable(i))) return [];
      const [nom, effet] = NOMS[o], [x, y] = table.plan.slots[c][i], non = c === 'joueur' ? refus(e, o) : null, texte = `${nom} : ${effet}`;
      return [{ nom: texte, centre: [x, y, 0.03], taille: CASE, style: 'muet', survol: k => { table.souleverObjet(c, i, k); if (k && !tactile) dire(texte, 0); else if (!tactile) dire(''); },
        action: non ? () => { son.refus(); dire(non); } : confirmer(`${c}${i}`, texte, () => f(i)) }];
    });
    const principal = (): void => {
      const [x, y] = table.plan.fusil;
      ui.poser([
        ...zonesObjets('joueur', () => true, i => { if (e.objets.joueur[i] === 'adrenaline') voler(i); else finir({ faire: 'utiliser', place: i }); }),
        { nom: 'Prendre le fusil', centre: [x + 0.06, y, 0.03], taille: [0.80, 0.13, 0.08], action: () => void ui.scene(async () => { ui.poser([]); dire(''); await table.bouger('tenu', 0.5); viser(); }) },
      ]);
    };
    const viser = (): void => {
      const o = table.plan.oeil;
      dire('Sur qui ?', 0);
      ui.poser([
        { nom: 'Lui', centre: [o[0] + 0.045, o[1], o[2]], taille: [0.66, 0.1, 0.50], action: () => finir({ faire: 'tirer', sur: 'croupier' }), style: 'dedans', survol: k => { if (k) void table.bouger('viseLui', 0.3); } },
        { nom: 'Toi', centre: [0, -0.33, 0.02], taille: [0.62, 0.16, 0.04], action: () => finir({ faire: 'tirer', sur: 'joueur' }), style: 'dessus', survol: k => { if (k) void table.bouger('viseMoi', 0.3); } },
      ], { texte: 'Reposer le fusil', action: () => void ui.scene(async () => { ui.poser([]); dire(''); await table.bouger('repos', 0.4); principal(); }) });
    };
    const voler = (seringue: number): void => {
      dire('Prends-lui quelque chose.', 0);
      ui.poser(zonesObjets('croupier', i => peutVoler(e, i), vol => finir({ faire: 'utiliser', place: seringue, vol })), { texte: 'Annuler', action: () => { dire(''); principal(); } });
    };
    principal();
  });
}

// ---------- la partie
async function manche(n: 1 | 2 | 3, double: boolean): Promise<Camp> {
  e = nouvelleManche(n, double, alea);
  table.vider(); table.poserDents(e.viesMax); compter();
  void table.bouger('repos', 0.3);
  dire(double ? `Manche ${n}. ${accord(e.viesMax, 'dent')} chacun.` : ['Manche 1. Deux dents chacun.', 'Manche 2. Il ouvre la boîte à objets.', 'Dernière manche. Cette fois, il ne te recoudra pas.'][n - 1], 3600);
  await attendre(2.4);
  for (;;) {
    let evs: Evenement[];
    if (!e.chargeur.length) evs = recharger(e, alea);
    else {
      let c: Choix;
      if (e.tour === 'joueur') { table.cible = null; c = await monTour(); dire(''); }
      else { table.cible = table.positionArme; await attendre(0.9); c = choisir(e, alea); if (c.faire === 'tirer') await table.bouger('tenuLui', 0.6); }
      evs = c.faire === 'tirer' ? tirer(e, c.sur) : utiliser(e, c.place, alea, c.vol);
    }
    const gagnant = await derouler(evs);
    if (gagnant) return gagnant;
  }
}

async function partie(): Promise<void> {
  let magot = 0, double = false, mort = false; preparerCri();
  for (;;) {
    coups = 0;
    for (const n of [1, 2, 3] as const) {
      for (;;) {
        const gagnant = await manche(n, double);
        rouge.style.opacity = '0';
        if (gagnant === 'joueur') { dire(n < 3 ? 'Il ne bouge plus. Il va se relever.' : 'Il ne bouge plus.', 2600); await attendre(1.8); await table.bouger('repos', 0.5); if (n < 3) await table.revenir(); break; }
        if (double || n === 3) {
          regie.noir = 1; await crier();
          await demander(magot ? `Tu es mort. Les ${magot} dents en or restent sur la table.` : 'Tu es mort. Il range déjà la chaise.', 'Se rasseoir');
          await table.bouger('repos', 0.1); await regie.fondu(0, 1);
          magot = 0; double = false;
          return;
        }
        if (!mort) { mort = true; regie.noir = 1; await crier(); }      // la première mort de la partie, puis la défaite
        dire('Il t’a recousu. « On reprend. »', 3200); await table.bouger('repos', 0.1); await regie.fondu(0, 1.4); await attendre(0.6);
      }
    }
    const gain = magot ? magot * 2 : Math.max(40, GAIN - coups);
    magot = gain;
    const r = await demander(`${gain} dents en or.\nPars avec, ou remets tout en jeu.`, 'Double ou rien', 'Partir avec');
    await table.revenir();
    if (r === 1) {
      const mieux = record('hub.chevrotine', gain);
      await demander(`Tu repars avec ${gain} dents en or.${mieux ? '\nC’est ton record.' : ''}`, 'Rejouer');
      return;
    }
    double = true;
    dire('Il sort une deuxième boîte. Les nouveaux objets sentent la pharmacie.', 4000); await attendre(2.5);
  }
}

void demarrer({
  regles: { jeu: 'chevrotine', joueurs: 1, entrer: 'S’asseoir' },
  table: r => new Table(r), vue: 'assis', champ: CHAMP.assis,
  pret: s => { ({ regie, ui, table } = s); e = nouvelleManche(1, false, alea); compter(); table.poserDents(e.viesMax); },
  accueil: () => dire(`« Assieds-toi, ${moi === 'Toi' ? 'inconnu' : moi}. »`, 2600),
  jouer: async () => { for (;;) await partie(); },
  essai: () => e,
});
