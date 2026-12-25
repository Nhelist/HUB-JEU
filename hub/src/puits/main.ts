import { $, type Interface } from '../interface';
import { demander, demarrer, record } from '../partie';
import type { Regie } from '../regie';
import { nomGarde } from '../reglages';
import { son } from '../son';
import { danger, descendre, DESCENTES, ilLache, lacher, nouvellePartie, partieFinie, tirer, type Camp, type Etat, type Horreur } from './regles';
import { Table } from './table';

const alea = Math.random, rouge = $('#rouge'), moi = nomGarde(), CHAMP = 60;
let regie: Regie, ui: Interface, table: Table, e: Etat, prevenu = false;
const dire = (t: string, duree?: number) => ui.dire(t, duree), attendre = (s: number) => regie.attendre(s);
const dents = (n: number) => `${n} dent${n > 1 ? 's' : ''}`;

const PREMIERE: Record<Horreur, string> = {
  main: 'Une main. Elle est encore tiède.', globe: 'Un œil. Il s’est tourné vers toi.', poupee: 'Une poupée. Elle porte ton prénom, cousu.', cheveux: 'Des cheveux. La chaîne en est pleine.', crane: 'Un crâne. Il lui manque des dents.',
};
const DEUXIEME: Record<Horreur, string> = {
  main: 'L’autre main. Elle attrape tout.', globe: 'Le deuxième œil. Il t’a vu.', poupee: 'Une autre poupée. Elle rit.', cheveux: 'Encore des cheveux. Il y a quelqu’un au bout.', crane: 'Un autre crâne. Celui-là mord.',
};

function afficher(): void {
  table.compteur.puits(e.descente ? `Descente ${e.descente} sur ${DESCENTES}` : 'Au fond, il y a de l’or', [
    { nom: 'Lui', sac: e.sac.croupier, main: e.tient.croupier ? e.main.croupier : null }, { nom: 'Toi', sac: e.sac.joueur, main: e.tient.joueur ? e.main.joueur : null },
  ]);
}

/** Un tour de manivelle, et ce qu'il ramène. */
async function remonter(): Promise<void> {
  const qui = (['joueur', 'croupier'] as Camp[]).filter(c => e.tient[c]), risque = danger(e), ev = tirer(e), seul = !e.tient.joueur && ev.quoi !== 'prise';
  table.cible = null; dire('', 0);
  const pencher = risque > 0.12 && qui.includes('joueur'), [p, c] = table.plan.vues.jeu, [fp, fc] = table.plan.vues.fond;
  const charge = ev.quoi === 'or' ? { or: ev.valeur } : ev.quoi === 'avertissement' || ev.quoi === 'prise' ? { horreur: ev.horreur } : null;
  if (pencher) { void regie.aller({ par: [fp], vers: [fc], duree: 0.7, marche: false }, CHAMP).then(() => regie.attendre(0.35)).then(() => regie.aller({ par: [p], vers: [c], duree: 0.6, marche: false }, CHAMP)); }
  await table.remonter(charge, pencher ? 1.9 : seul ? 0.8 : 1.2);
  if (ev.quoi === 'or') {
    dire(ev.part ? `${dents(ev.valeur)} en or.${qui.length > 1 ? ` ${ev.part} chacun${ev.reste ? `, ${ev.reste} au bord` : ''}.` : ''}` : 'Une seule dent. Elle reste au bord.', 2600);
    await table.partager(qui, ev.part, ev.reste);
  } else if (ev.quoi === 'avertissement') {
    son.refus(); regie.trembler(0.006); dire(`${PREMIERE[ev.horreur]}${prevenu ? '' : ' Si la même remonte, tu perds ce que tu tiens.'}`, prevenu ? 2600 : 4800); await attendre(prevenu ? 0.5 : 2.4); prevenu = true; await table.poserHorreur(ev.horreur);
  } else if (ev.quoi === 'prise') {
    dire(DEUXIEME[ev.horreur], 3600);
    await table.emporter(ev.horreur, () => { if (!qui.includes('joueur')) return; regie.trembler(0.04); rouge.style.opacity = '.8'; void regie.animer(1.6, k => { rouge.style.opacity = String(0.8 * (1 - k)); }); });
    afficher(); await attendre(0.8);
    const { joueur, croupier } = ev.perdu;
    dire(qui.length > 1 ? `Vous perdez tout ce que vous teniez : ${joueur} pour toi, ${croupier} pour lui.` : qui[0] === 'joueur' ? `Tu perds ${dents(joueur)}.` : `Il perd ${dents(croupier)}. Tu avais lâché à temps.`, 3400); await attendre(2.2);
  } else { dire('Le crochet remonte vide. Il n’y a plus rien au fond.', 2600); await attendre(1); }
  afficher();
  if (ev.quoi !== 'prise') await table.redescendre();
}

function choisir(): Promise<'tourner' | 'lacher'> {
  const bilan = `Tu tiens ${dents(e.main.joueur)}. À l’abri :\u00a0${e.sac.joueur}.`;
  dire(bilan, 0);
  return new Promise(ok => {
    const { manivelle: [mx, my, mz], sacs: { joueur: [sx, sy] } } = table.plan, finir = (c: 'tourner' | 'lacher') => { ui.poser([]); ok(c); };
    ui.poser([
      { nom: 'Tourner', centre: [mx - 0.06, my, mz - 0.10], taille: [0.30, 0.22, 0.42], style: 'dessus', action: () => finir('tourner'), survol: k => { if (k) dire('Tourner : remonter encore quelque chose.', 0); else dire(bilan, 0); } },
      { nom: 'Lâcher', centre: [sx, sy, 0.07], taille: [0.24, 0.22, 0.20], style: 'dedans', action: () => finir('lacher'), survol: k => { if (k) dire('Lâcher : mettre ton or à l’abri, et attendre la prochaine descente.', 0); else dire(bilan, 0); } },
    ]);
  });
}

async function descente(): Promise<void> {
  descendre(e, alea); afficher(); dire(e.descente === DESCENTES ? 'Dernière descente.' : `Descente ${e.descente}.`, 1800); await attendre(0.8);
  while (!e.finie) {
    await remonter();
    if (e.finie) break;
    const vide = !e.fond.length, lui = e.tient.croupier && (vide || ilLache(e, alea)), qui: Camp[] = [];
    if (e.tient.joueur) {
      if (e.tient.croupier) table.loucher(lui ? alea() < 0.75 : alea() < 0.12); else table.cible = regie.position.clone();
      if (vide || await choisir() === 'lacher') qui.push('joueur');
    } else await attendre(0.35);
    if (lui) qui.push('croupier');
    if (!qui.length) continue;
    const ev = lacher(e, qui); if (ev.quoi !== 'lache') continue;
    son.dent(); dire(qui.length > 1 ? 'Vous lâchez la chaîne en même temps.' : qui[0] === 'joueur' ? `Tu lâches.${ev.gagne ? ` Tu ramasses aussi les ${ev.gagne} au bord.` : ''}${e.finie ? '' : ' Lui, il continue.'}` : `Il lâche.${ev.gagne ? ` Il ramasse les ${ev.gagne} au bord.` : ''} Te voilà seul au bord.`, 3200);
    await table.ranger(qui, ev.gagne); afficher(); await attendre(0.7);
  }
  table.cible = null; await table.nettoyer(); await attendre(0.4);
}

async function partie(): Promise<void> {
  e = nouvellePartie(); afficher();
  while (!partieFinie(e)) await descente();
  const { joueur: a, croupier: b } = e.sac, mieux = record('hub.puits', a);
  if (a > b) {
    dire('Il compte deux fois. Il n’aime pas le résultat.', 2600); await table.toucher(true); await attendre(0.5);
    await demander(`${dents(a)} contre ${b}.\nTu repars avec l’or.${mieux ? '\nC’est ton record.' : ''}`, 'Redescendre'); await table.revenir();
  } else {
    dire(a === b ? 'Autant l’un que l’autre. Il n’aime pas partager.' : `Il t’en manque ${b - a + 1}. Il sait où les trouver.`, 3000); table.cible = regie.position.clone(); await attendre(2.4);
    son.rire(); await regie.fondu(1, 1.1); son.dent();
    await demander(`${dents(a)} contre ${b}.\n${a === b ? 'Personne ne gagne.' : 'Il a pris le reste dans ta bouche.'}${mieux ? '\nC’est quand même ton record.' : ''}`, 'Redescendre'); table.cible = null; await regie.fondu(0, 1);
  }
}

void demarrer({
  regles: { jeu: 'puits', joueurs: 1, entrer: 'S’approcher' },
  table: r => new Table(r), vue: 'jeu', champ: CHAMP,
  pret: s => { ({ regie, ui, table } = s); e = nouvellePartie(); afficher(); },
  accueil: () => dire(`« Ne te penche pas trop${moi ? `, ${moi}` : ''}. »`, 2600),
  jouer: async () => { dire('Ce que tu tiens n’est à toi que quand tu lâches la chaîne.', 4200); await attendre(2.6); for (;;) await partie(); },
  essai: () => e,
});
