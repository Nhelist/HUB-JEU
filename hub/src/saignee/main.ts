import type { P3 } from '../cuisson';
import { $, type Interface, type Objet as Zone } from '../interface';
import { crier, preparerCri } from '../cri';
import { demander, demarrer, record } from '../partie';
import type { Regie } from '../regie';
import { nomGarde } from '../reglages';
import { son } from '../son';
import { autre, choisir, donner, employer, nouvellePartie, refusInstrument, refusTirer, rester, tirerCarte, total, type Camp, type Choix, type Etat, type Evenement, type Instrument } from './regles';
import { Table } from './table';

const NOMS: Record<Instrument, [string, string]> = {
  pince: ['Pince', 'ta dernière carte retourne dans le paquet.'],
  crochet: ['Crochet', 'sa dernière carte retourne dans le paquet.'],
  garrot: ['Garrot', 'si tu perds, tu verses un verre de moins.'],
  entaille: ['Scalpel', 's’il perd, il verse un verre de plus.'],
  miroir: ['Miroir', 'montre sa carte cachée.'],
  aiguille: ['Seringue', 'tire pour toi la meilleure carte du paquet.'],
  petitPoids: ['Poids de 17', 'la cible devient 17.'],
  grosPoids: ['Poids de 24', 'la cible devient 24.'],
};
const alea = Math.random;
const rouge = $('#rouge');
const moi = nomGarde();
const verres = (n: number) => `${n} verre${n > 1 ? 's' : ''}`;
const tactile = matchMedia('(pointer: coarse)').matches;

let regie: Regie, ui: Interface, table: Table, e: Etat;
/** Ce que le moniteur affiche pendant que les cartes tombent : seulement ce qui est déjà posé. */
let vues: Record<Camp, number[]> = { joueur: [], croupier: [] };

const dire = (t: string, duree?: number) => ui.dire(t, duree);
const attendre = (s: number) => regie.attendre(s);

function compter(decouvert = false): void {
  const [cachee, ...autres] = vues.croupier, sait = decouvert || e.voit.joueur, risque = (c: Camp) => Math.max(0, e.enjeu + e.poids[c]);
  table.compteur.balance(e.cible, { lui: risque('croupier'), moi: risque('joueur') }, {
    lui: cachee === undefined ? '' : sait ? String(total(vues.croupier)) : `? + ${total(autres)}`, moi: vues.joueur.length ? String(total(vues.joueur)) : '',
  });
}

const PAQUET: P3 = [0.30, -0.02, 0.05];

async function poserCarte(c: Camp, carte: number): Promise<void> {
  const lui = c === 'croupier', cachee = lui && !vues[c].length;
  await table.distribuer(c, carte, cachee);
  vues[c].push(carte); compter();
}

// ---------- mise en scène des événements
async function jouerDonne(ev: Extract<Evenement, { quoi: 'donne' }>): Promise<void> {
  table.cible = null; vues = { joueur: [], croupier: [] }; compter();
  dire(ev.enjeu > 1 ? `Donne ${e.donne}. Le perdant verse ${verres(ev.enjeu)}.` : `Donne ${e.donne}. Un verre pour le perdant.`, 3400);
  for (let i = 0; i < Math.max(ev.recus.joueur.length, ev.recus.croupier.length); i++) await Promise.all((['joueur', 'croupier'] as const).map(c => (ev.recus[c][i] ? table.donner(c, ev.recus[c][i]) : Promise.resolve())));
  for (const i of [0, 1]) for (const c of ['joueur', 'croupier'] as const) await poserCarte(c, e.mains[c][i]);
  if (e.donne === 1) { await attendre(0.4); dire('Ta carte de gauche, lui ne la voit pas. La sienne non plus.', 4600); await attendre(1.8); }
}

async function jouerInstrument(ev: Extract<Evenement, { quoi: 'instrument' }>): Promise<void> {
  const lui = ev.de === 'croupier', [nom] = NOMS[ev.instrument], signe = lui ? 1 : -1;
  if (lui) { dire(`Il prend : ${nom.toLowerCase()}.`, 2400); table.tendre([-0.40, 0.18, 0.10]); await attendre(0.5); table.tendre(null); } else dire('');
  const adverse: P3 = [0, lui ? -0.40 : 0.17, 0.09], sien: P3 = [0, lui ? 0.17 : -0.40, 0.09], bras: P3 = [0.05, signe * 0.55, 0.22], balance: P3 = [-0.62, -0.02, 0.10];
  const vers = { pince: sien, crochet: adverse, garrot: bras, entaille: adverse, miroir: adverse, aiguille: PAQUET, petitPoids: balance, grosPoids: balance }[ev.instrument];
  await table.employer(ev.de, ev.rang, vers, async () => {
    switch (ev.instrument) {
      case 'pince': case 'crochet': {
        const c = ev.instrument === 'pince' ? ev.de : autre(ev.de);
        vues[c].pop(); await table.reprendre(c); compter();
        dire(`Le ${ev.carte} retourne dans le paquet.`, 2400); break;
      }
      case 'garrot': compter(); dire(lui ? 'Il serre son garrot. Il versera un verre de moins.' : 'Ton bras devient froid. Un verre de moins si tu perds.', 2800); await attendre(0.8); break;
      case 'entaille': compter(); son.piqure(); dire(lui ? 'Il pose la lame sur ton poignet. Un verre de plus si tu perds.' : 'La lame est prête. Un verre de plus s’il perd.', 2800); await attendre(0.8); break;
      case 'miroir':
        if (lui) { dire('Il regarde ta carte cachée dans son miroir.', 2800); await attendre(1.2); }
        else { await table.devoiler(); compter(); dire(`Il cachait un ${ev.carte}.`, 2800); await attendre(0.6); }
        break;
      case 'aiguille': son.piqure(); dire(lui ? 'Il pique dans le paquet.' : 'L’aiguille trouve ce qu’il te faut.', 2400); await attendre(0.6); break;
      case 'petitPoids': case 'grosPoids': son.levier(); compter(); regie.trembler(0.006); dire(`La balance bouge. Il faut viser ${e.cible}.`, 3000); await attendre(0.9); break;
    }
  });
}

async function jouerVerdict(ev: Extract<Evenement, { quoi: 'verdict' }>, mortel: boolean): Promise<void> {
  dire('On retourne.', 1400); await attendre(0.6);
  await table.devoiler(); compter(true); await attendre(0.5);
  const { joueur, croupier } = ev.totaux, trop = (n: number) => (n > e.cible ? `${n}, trop` : `${n}`);
  if (!ev.perdant) { dire(`${joueur} partout. Personne ne saigne.`, 3000); await attendre(2); return; }
  dire(`Toi ${trop(joueur)}. Lui ${trop(croupier)}. ${ev.perdant === 'joueur' ? 'Tu perds.' : 'Il perd.'}`, 4200); await attendre(1.6);
  if (!ev.verres) { dire(ev.perdant === 'joueur' ? 'Le garrot tient. Tu ne verses rien.' : 'Son garrot tient. Il ne verse rien.', 2800); await attendre(1.6); return; }
  const niveau = e.sang[ev.perdant] / e.sangMax[ev.perdant];
  if (ev.perdant === 'joueur') { rouge.style.opacity = mortel ? '1' : '.7'; regie.trembler(0.014); if (mortel) son.acouphene(); } else son.gresiller();
  await table.saigner(ev.perdant, niveau);
  if (mortel) return;
  dire(ev.perdant === 'joueur' ? `Tu verses ${verres(ev.verres)}. Il t’en reste ${e.sang.joueur}.` : `Il verse ${verres(ev.verres)}. Il lui en reste ${e.sang.croupier}.`, 3000);
  const o = Number(rouge.style.opacity);
  await regie.animer(1.2, k => { rouge.style.opacity = String(o * (1 - k)); });
}

async function derouler(evs: Evenement[]): Promise<Camp | null> {
  for (const ev of evs) switch (ev.quoi) {
    case 'donne': await jouerDonne(ev); break;
    case 'carte':
      if (ev.a === 'croupier') { table.tendre(PAQUET); if (!ev.choisie) dire('Il tire.', 1600); await attendre(0.55); table.tendre(null); }
      await poserCarte(ev.a, ev.carte);
      if (ev.a === 'joueur' && total(vues.joueur) > e.cible) dire('C’est trop. Lui ne le sait peut-être pas.', 3000);
      break;
    case 'trouve': await table.donner(ev.a, ev.instrument); dire(ev.a === 'joueur' ? `Sous la carte : ${NOMS[ev.instrument][0].toLowerCase()}.` : 'Il trouve quelque chose sous la carte.', 2400); await attendre(0.5); break;
    case 'reste': if (ev.de === 'croupier') { son.poser(); dire('Il reste.', 1800); await attendre(0.8); } break;
    case 'instrument': await jouerInstrument(ev); break;
    case 'verdict': await jouerVerdict(ev, evs.some(x => x.quoi === 'fin')); break;
    case 'fin': return ev.gagnant;
    case 'tour': break;
  }
  return null;
}

// ---------- le tour du joueur
let dernierTouche = '';
function monTour(): Promise<Choix> {
  return new Promise(ok => {
    const finir = (c: Choix) => { dernierTouche = ''; ui.poser([]); ok(c); };
    const instruments = e.instruments.joueur.map((x, i): Zone => {
      const [nom, effet] = NOMS[x], [a, b] = table.plan.slots.joueur[i], texte = `${nom} : ${effet}`, non = refusInstrument(e, x);
      return {
        nom: texte, centre: [a, b, 0.03], taille: [0.17, 0.17, 0.06], style: 'muet',
        survol: k => { table.soulever(i, k); if (!tactile) dire(k ? texte : '', 0); },
        action: () => {
          if (tactile && dernierTouche !== String(i)) { dernierTouche = String(i); dire(`${texte} Touche encore pour t’en servir.`, 5000); return; }
          if (non) { son.refus(); dire(non); return; }
          finir({ faire: 'employer', rang: i });
        },
      };
    });
    const non = refusTirer(e), [px, py] = table.plan.paquet;
    ui.poser([
      ...instruments,
      { nom: verres(e.sang.joueur), centre: [...table.plan.bocaux.joueur, 0.1], taille: [0.13, 0.13, 0.2], style: 'dedans', action: () => dire('Ton sang. Quand le bocal est vide, c’est fini.', 3200) },
      { nom: 'Tirer', centre: [px, py, 0.01], taille: [0.15, 0.19, 0.03], action: () => { if (non) { son.refus(); dire(non); } else finir({ faire: 'tirer' }); } },
      { nom: `Rester à ${total(e.mains.joueur)}`, centre: [-0.05, -0.40, 0.01], taille: [0.66, 0.17, 0.02], style: 'dessus', action: () => { son.poser(); finir({ faire: 'rester' }); } },
    ]);
  });
}

// ---------- la partie
async function duel(victoires: number): Promise<Camp> {
  e = nouvellePartie(victoires); table.vider(); vues = { joueur: [], croupier: [] }; compter();
  await Promise.all([table.saigner('joueur', 1), table.saigner('croupier', 1)]);
  for (;;) {
    let gagnant = await derouler(donner(e, alea));
    for (let evs: Evenement[] = []; !evs.some(x => x.quoi === 'verdict');) {
      let c: Choix;
      if (e.tour === 'joueur') { table.cible = null; c = await monTour(); dire(''); }
      else { table.cible = table.oeilMonde().setY(0).setZ(0); await attendre(0.9); c = choisir(e, alea); }
      evs = c.faire === 'tirer' ? tirerCarte(e, alea) : c.faire === 'rester' ? rester(e) : employer(e, c.rang, alea);
      gagnant = await derouler(evs);
    }
    if (gagnant) return gagnant;
    await attendre(0.4); await table.ramasser();
  }
}

async function serie(): Promise<void> {
  preparerCri();
  for (let victoires = 0; ;) {
    const gagnant = await duel(victoires);
    if (gagnant === 'joueur') {
      victoires++;
      dire('Son bocal est vide.', 2600); await table.toucher(true); await attendre(0.6);
      const mieux = record('hub.saignee', victoires);
      const r = await demander(`Il est à sec.\n${victoires > 1 ? `${victoires} patients de suite.` : 'Premier patient.'}${mieux ? ' C’est ton record.' : ''}`, 'Au suivant', 'S’arrêter là');
      await table.revenir();
      if (r === 1) return;
      dire('Le suivant a plus de sang que le précédent.', 3600);
    } else {
      dire('', 0); await regie.fondu(1, 1.2); rouge.style.opacity = '0'; await crier();
      await demander(victoires ? `Ton bocal est vide.\nTu en avais vidé ${victoires}.` : 'Ton bocal est vide.\nIl note l’heure.', 'Se rallonger');
      await regie.fondu(0, 1);
      return;
    }
  }
}

void demarrer({
  regles: { jeu: 'saignee', joueurs: 1, entrer: 'S’allonger' },
  table: r => new Table(r), vue: 'jeu', champ: 60,
  pret: s => { ({ regie, ui, table } = s); e = nouvellePartie(0); compter(); },
  accueil: () => dire(`« Allonge-toi${moi ? `, ${moi}` : ''}. Ça ne prendra qu’une nuit. »`, 3000),
  jouer: async () => { for (;;) await serie(); },
  essai: () => e,
});
