import { $, type Interface } from '../interface';
import { demander, demarrer, record } from '../partie';
import type { Regie } from '../regie';
import { nomGarde } from '../reglages';
import { ambiance, son } from '../son';
import { avancer, nouvelleRuelle, type Etat, type Evenement } from './regles';
import { Ruelle } from './table';

const alea = Math.random, rouge = $('#rouge'), moi = nomGarde();
let regie: Regie, ui: Interface, table: Ruelle, e: Etat;
let marche = false, fini: (() => void) | null = null, sang = 0, pasLui = 0, dernierPas = 0, palier = 3;
const dire = (t: string, duree?: number) => ui.dire(t, duree), attendre = (s: number) => regie.attendre(s);

const ENTREES = ['', 'Avance quand la porte dort. Ne bouge plus quand l’œil s’ouvre.', 'La même ruelle. Le volet racle parfois pour rien.', 'La même ruelle. Il manque quelque chose.', 'La même ruelle. Quelqu’un attend déjà.', 'Toujours la même. Il apprend tes pas.'];
const PRES = ['Il est juste derrière. Tu sens son souffle.', 'Il est à deux pas.', 'Des pas, derrière toi.'];

const SUITES: Partial<Record<Evenement, () => void>> = {
  alerte: () => { son.volet(); table.volet = 0.35; },
  ouvre: () => { table.volet = 1; son.touche(); },
  ferme: () => { son.poser(); table.volet = 0; },
  vu: () => { sang = 1; son.refus(); regie.trembler(0.02); dire(e.ecart > 0 ? 'Il t’a vu bouger. L’autre se rapproche.' : '', 2400); palier = 3; },
};

function passer(dt: number): void {
  if (!fini) return;
  for (const x of avancer(e, dt, marche, alea)) SUITES[x]?.();
  table.avancer(e.pos);
  const pas = Math.floor(e.pos / 0.62); if (pas > dernierPas) { dernierPas = pas; son.pas(); }
  // on l'entend marcher dès que l'œil est fermé, de plus en plus fort
  if (e.judas !== 'ouvert' && (pasLui -= dt) < 0) { pasLui = 0.62; if (e.ecart < 2.4) son.poser(); }
  const p = e.ecart < 0.9 ? 0 : e.ecart < 1.7 ? 1 : e.ecart < 2.5 ? 2 : 3;
  if (p < palier && sang < 0.5) dire(PRES[p], 2200);
  if (sang < 0.5) palier = p;
  sang = Math.max(0, sang - dt * 1.1);
  rouge.style.opacity = String(Math.max(0.75 * sang, 0.5 * Math.max(0, 1 - e.ecart / 1.8)));
  if (e.fin) { marche = false; fini(); }
}

async function traverser(n: number): Promise<boolean> {
  e = nouvelleRuelle(n); sang = 0; pasLui = 0.6; dernierPas = 0; palier = 3; table.porte = 0; table.changer(n); table.avancer(0); rouge.style.opacity = '0';
  dire(ENTREES[Math.min(n, ENTREES.length - 1)], 4200);
  await regie.fondu(0, 0.8);
  await new Promise<void>(ok => { fini = ok; }); fini = null; table.volet = 0;
  return e.fin === 'porte';
}

/** La porte s'ouvre sur du noir. De l'autre côté, il y a la même ruelle. */
async function entrer(): Promise<void> {
  rouge.style.opacity = '0'; dire('', 0); son.verrou(); await attendre(0.6); son.grincer();
  await regie.animer(1.3, k => { table.porte = 1 - (1 - k) ** 2; });
  void regie.aller({ par: [[0.26, 0.5, 1.6]], vers: [[0.26, 3, 1.3]], duree: 1.4 }, 40);
  await attendre(0.6); await regie.fondu(1, 0.7); son.claquer(); await attendre(0.5);
}

async function pris(): Promise<void> {
  dire('', 0); son.gresiller(); table.lampe = 0.1; await attendre(0.9); dire('Une main sur ton épaule.', 2200); await attendre(1.3);
  rouge.style.opacity = '0'; table.montrer(0.55); const { x, y, z } = regie.position;
  await regie.aller({ par: [[x, -z, y]], vers: [[x + 2, -z, y], [x, -z - 1.5, y]], duree: 0.9, marche: false }, 50);
  await regie.animer(0.5, k => { table.montrer(0.55 + 0.45 * k); });
  son.claquer(); regie.trembler(0.05); rouge.style.opacity = '.9'; await attendre(0.3); regie.noir = 1; dire('', 0); son.rire(); await attendre(1.4);
}

async function partie(): Promise<void> {
  for (let n = 1; ; n++) {
    if (await traverser(n)) { await entrer(); continue; }
    await pris();
    const faites = n - 1, mieux = record('hub.ruelle', faites);
    await demander(`${faites ? `${faites} ruelle${faites > 1 ? 's' : ''} traversée${faites > 1 ? 's' : ''}.` : 'Tu n’as pas atteint la porte.'}${mieux ? '\nC’est ton record.' : ''}`, 'Recommencer');
    rouge.style.opacity = '0'; return;
  }
}

const TOUCHES = [' ', 'ArrowUp', 'z', 'w'];
addEventListener('pointerdown', ev => { if (fini && !(ev.target instanceof HTMLButtonElement)) marche = true; });
for (const x of ['pointerup', 'pointercancel', 'blur']) addEventListener(x, () => { marche = false; });
addEventListener('contextmenu', ev => ev.preventDefault());
addEventListener('keydown', ev => { if (fini && TOUCHES.includes(ev.key)) { ev.preventDefault(); marche = true; } });
addEventListener('keyup', ev => { if (TOUCHES.includes(ev.key)) marche = false; });

void demarrer({
  table: r => new Ruelle(r), vue: 'depart', champ: 30,
  pret: s => { ({ regie, ui, table } = s); regie.recule = false; e = nouvelleRuelle(1); table.changer(1); table.suivre = passer; },
  accueil: () => { ambiance(1, 0); dire(`« ${moi ? `${moi}, ne` : 'Ne'} te retourne pas. »`, 2600); },
  jouer: async () => { await attendre(1.6); for (;;) await partie(); },
  essai: () => e,
});
