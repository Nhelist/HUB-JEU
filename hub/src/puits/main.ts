import { $, type Interface } from '../interface';
import { crier, preparerCri } from '../cri';
import { demander, demarrer, record } from '../partie';
import type { P3 } from '../cuisson';
import type { Regie } from '../regie';
import { nomGarde } from '../reglages';
import { son } from '../son';
import { danger, descendre, descenteFinie, descentes, ilLache, lacher, nouvellePartie, partieFinie, tirer, type Etat, type Horreur } from './regles';
import { Table } from './table';

const alea = Math.random, rouge = $('#rouge'), moi = nomGarde(), CHAMP = 60, DESCENTES = descentes(2);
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

/** Un tour de manivelle, et ce qu'il ramène à celui qui le donne. */
async function remonter(): Promise<void> {
  const qui = e.tour, moi_ = qui === 'joueur', risque = danger(e), ev = tirer(e), [p, c] = table.plan.vues.jeu, [fp, fc] = table.plan.vues.fond;
  table.cible = null; dire(moi_ ? '' : 'Il tourne.', 1200);
  const pencher = risque > 0.12 && moi_;
  if (pencher) { void regie.aller({ par: [fp], vers: [fc], duree: 0.7, marche: false }, CHAMP).then(() => regie.attendre(0.35)).then(() => regie.aller({ par: [p], vers: [c], duree: 0.6, marche: false }, CHAMP)); }
  await table.remonter(ev.quoi === 'or' ? { or: ev.valeur } : { horreur: ev.horreur }, pencher ? 1.9 : 1.1);
  if (ev.quoi === 'or') { dire(moi_ ? `${dents(ev.valeur)} en or, pour toi.` : `${dents(ev.valeur)} en or, pour lui.`, 2400); await table.ramasser(qui, ev.valeur); }
  else if (ev.quoi === 'avertissement') {
    son.refus(); regie.trembler(0.006); dire(`${PREMIERE[ev.horreur]}${prevenu ? '' : ' La prochaine pareille mordra celui qui la remonte.'}`, prevenu ? 2600 : 4800); await attendre(prevenu ? 0.5 : 2.4); prevenu = true; await table.poserHorreur(ev.horreur);
  } else {
    dire(DEUXIEME[ev.horreur], 3000);
    await table.emporter(ev.horreur, qui, () => { if (!moi_) return; regie.trembler(0.04); rouge.style.opacity = '.8'; void regie.animer(1.6, k => { rouge.style.opacity = String(0.8 * (1 - k)); }); });
    afficher(); await attendre(0.5);
    dire(moi_ ? (ev.perdu ? `Mordu. Tu perds ${dents(ev.perdu)}.` : 'Mordu. Tu n’avais rien à perdre.') : ev.perdu ? `Mordu. Il perd ${dents(ev.perdu)}.` : 'Mordu. Il n’avait rien à perdre.', 3000); await attendre(1.7);
  }
  afficher();
  if (ev.quoi !== 'prise') await table.redescendre();
}
/** Celui dont c'est le tour lâche la chaîne. */
async function abandonner(vide: boolean): Promise<void> {
  const qui = e.tour, n = lacher(e); son.dent();
  dire(vide ? 'Il n’y a plus rien au fond.' : qui === 'joueur' ? `Tu lâches. ${dents(n)} à l’abri.${descenteFinie(e) ? '' : ' Lui, il continue.'}` : `Il lâche, avec ${dents(n)}.${descenteFinie(e) ? '' : ' Te voilà seul au bord.'}`, 3000);
  await table.ranger(qui); afficher(); await attendre(0.6);
}

function choisir(): Promise<'tourner' | 'lacher'> {
  const tiens = e.main.joueur, bilan = tiens ? `À toi. Tu tiens ${dents(tiens)}, pas encore à l’abri.` : 'À toi. Tourne la manivelle.';
  dire(bilan, 0);
  return new Promise(ok => {
    const { manivelle: [mx, my, mz], sacs: { joueur: [sx, sy] } } = table.plan, finir = (c: 'tourner' | 'lacher') => { ui.poser([]); ok(c); };
    ui.poser([
      { nom: 'Tourner', centre: [mx - 0.06, my, mz - 0.10], taille: [0.30, 0.22, 0.42], style: 'dessus', action: () => finir('tourner'), survol: k => { if (k) dire('Tourner : remonter quelque chose, rien que pour toi.', 0); else dire(bilan, 0); } },
      ...(tiens ? [{ nom: 'Lâcher', centre: [sx, sy, 0.07] as P3, taille: [0.24, 0.22, 0.20] as P3, style: 'dedans' as const, action: () => finir('lacher'), survol: (k: number) => { if (k) dire('Lâcher : mettre ton or à l’abri, et attendre la prochaine descente.', 0); else dire(bilan, 0); } }] : []),
    ]);
  });
}

async function descente(): Promise<void> {
  descendre(e, alea); afficher(); dire(e.descente === DESCENTES ? 'Dernière descente.' : `Descente ${e.descente}.`, 1800); await attendre(0.8);
  while (!descenteFinie(e)) {
    if (!e.fond.length) { await abandonner(true); continue; }
    if (e.tour === 'joueur') { table.cible = regie.position.clone(); if (await choisir() === 'lacher') await abandonner(false); else await remonter(); continue; }
    // son regard le trahit : il fixe son sac quand il pense à lâcher
    const lui = ilLache(e, alea); table.loucher(lui || alea() < 0.12); await attendre(e.tient.joueur ? 0.8 : 0.45);
    if (lui) await abandonner(false); else await remonter();
  }
  table.cible = null; await table.nettoyer(); await attendre(0.4);
}

async function partie(): Promise<void> {
  e = nouvellePartie(); afficher(); preparerCri();
  while (!partieFinie(e)) await descente();
  const { joueur: a, croupier: b } = e.sac, mieux = record('hub.puits', a);
  if (a > b) {
    dire('Il compte deux fois. Il n’aime pas le résultat.', 2600); await table.toucher(true); await attendre(0.5);
    await demander(`${dents(a)} contre ${b}.\nTu repars avec l’or.${mieux ? '\nC’est ton record.' : ''}`, 'Redescendre'); await table.revenir();
  } else {
    dire(a === b ? 'Autant l’un que l’autre. Il n’aime pas partager.' : `Il t’en manque ${b - a + 1}. Il sait où les trouver.`, 3000); table.cible = regie.position.clone(); await attendre(2.4);
    await regie.fondu(1, 1.1); if (a < b) await crier(); else son.rire();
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
