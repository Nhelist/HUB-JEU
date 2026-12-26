// La vieille télé qui explique les règles avant chaque jeu : des pages courtes, un dessin animé, et le bouton pour s'asseoir.
import { barillet, bete } from './dessins';
import { dessinerDe } from './ecrans';
import type { NomJeu } from './multi/jeu';
import { MOTS_INSTRUMENTS, MOTS_OBJETS, type Mot } from './noms';
import { FondFiltre } from './fond';
import { son } from './son';
import { descentes } from './puits/regles';

const L = 480, H = 176, VIF = '#d6f0b4', MOYEN = '#a9d68a', SOMBRE = '#4c6e3a', NUIT = '#071007', SANG = '#e2573a';
type Dessin = (c: CanvasRenderingContext2D, t: number) => void;
interface Page { titre: string; texte: string; dessin?: Dessin; liste?: [string, string][] }

// ---------- de quoi dessiner
const mot = (c: CanvasRenderingContext2D, s: string, x: number, y: number, h: number, coul = VIF): void => { c.fillStyle = coul; c.font = `${h}px "Special Elite", monospace`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, x, y); };
const cartouche = (c: CanvasRenderingContext2D, x: number, y: number, vive: boolean): void => {
  c.strokeStyle = c.fillStyle = vive ? SANG : MOYEN; c.lineWidth = 4;
  c.beginPath(); c.roundRect(x - 13, y - 44, 26, 56, 4); if (vive) c.fill(); else c.stroke();
  c.fillStyle = MOYEN; c.fillRect(x - 15, y + 16, 30, 16); c.fillRect(x - 18, y + 34, 36, 6);
};
const dent = (c: CanvasRenderingContext2D, x: number, y: number, t: number, coul = VIF): void => {
  c.fillStyle = coul; c.beginPath(); c.moveTo(x - t * 0.42, y - t * 0.4); c.quadraticCurveTo(x - t * 0.2, y - t * 0.62, x, y - t * 0.42); c.quadraticCurveTo(x + t * 0.2, y - t * 0.62, x + t * 0.42, y - t * 0.4);
  c.quadraticCurveTo(x + t * 0.52, y, x + t * 0.28, y + t * 0.6); c.quadraticCurveTo(x + t * 0.12, y + t * 0.62, x, y + t * 0.12); c.quadraticCurveTo(x - t * 0.12, y + t * 0.62, x - t * 0.28, y + t * 0.6); c.quadraticCurveTo(x - t * 0.52, y, x - t * 0.42, y - t * 0.4); c.fill();
};
const carte = (c: CanvasRenderingContext2D, x: number, y: number, n: number | null, plat = 1): void => {
  c.save(); c.translate(x, y); c.scale(Math.max(0.04, plat), 1);
  c.fillStyle = n === null ? '#1c2e17' : VIF; c.strokeStyle = MOYEN; c.lineWidth = 3; c.beginPath(); c.roundRect(-30, -43, 60, 86, 6); c.fill(); c.stroke();
  mot(c, n === null ? '?' : `${n}`, 0, 4, 44, n === null ? MOYEN : NUIT); c.restore();
};
const tireur = (c: CanvasRenderingContext2D, x: number, nom: string, coul = MOYEN): void => { c.fillStyle = coul; c.beginPath(); c.arc(x, 62, 21, 0, 7); c.fill(); c.beginPath(); c.roundRect(x - 34, 88, 68, 44, [20, 20, 0, 0]); c.fill(); mot(c, nom, x, 156, 22, coul); };
const bocal = (c: CanvasRenderingContext2D, x: number, plein: number, nom: string): void => {
  c.fillStyle = SANG; const h = 92 * plein; c.fillRect(x - 27, 128 - h, 54, h); c.strokeStyle = MOYEN; c.lineWidth = 4; c.beginPath(); c.roundRect(x - 31, 30, 62, 102, 8); c.stroke(); c.fillStyle = MOYEN; c.fillRect(x - 34, 22, 68, 10); mot(c, nom, x, 156, 22, MOYEN);
};
const doigtsDe = (c: CanvasRenderingContext2D, x: number, n: number): void => {
  c.strokeStyle = c.fillStyle = MOYEN; c.lineCap = 'round'; c.lineWidth = 13; c.beginPath(); c.roundRect(x - 30, 84, 60, 60, 18); c.fill();
  ([[-24, 92, -28, 42], [-8, 90, -9, 28], [9, 90, 10, 32], [24, 94, 29, 48], [-24, 122, -52, 94]] as const).forEach(([a, b, u, v], i) => { const la = i < n; c.beginPath(); c.moveTo(x + a, b); c.lineTo(x + (la ? u : a), la ? v : b - 10); c.stroke(); });
  c.lineCap = 'butt';
};
const crane = (c: CanvasRenderingContext2D, x: number, y: number, coul = VIF): void => { c.fillStyle = coul; c.beginPath(); c.arc(x, y, 27, 0, 7); c.fill(); c.fillRect(x - 15, y + 16, 30, 22); c.fillStyle = NUIT; for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * 10, y + 2, 7, 0, 7); c.fill(); } for (const i of [-1, 0, 1]) c.fillRect(x + i * 9 - 1.5, y + 27, 3, 11); };
const fusil = (c: CanvasRenderingContext2D, x: number, y: number, a: number, coup: boolean): void => {
  c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = VIF; c.fillRect(-10, -7, 92, 6); c.fillRect(0, 1, 52, 8); c.beginPath(); c.moveTo(-10, -8); c.lineTo(-62, 4); c.lineTo(-62, 24); c.lineTo(-6, 9); c.fill();
  if (coup) { c.fillStyle = SANG; c.beginPath(); c.arc(98, -4, 15, 0, 7); c.fill(); } c.restore();
};
const carteDe = (c: CanvasRenderingContext2D, x: number, y: number, quoi: number | string | null, plat = 1, coul = NUIT): void => {
  c.save(); c.translate(x, y); c.scale(Math.max(0.04, plat), 1); c.fillStyle = quoi === null ? '#1c2e17' : VIF; c.strokeStyle = MOYEN; c.lineWidth = 3; c.beginPath(); c.roundRect(-30, -43, 60, 86, 6); c.fill(); c.stroke(); c.shadowBlur = 0;
  if (quoi === null) mot(c, '?', 0, 4, 44, MOYEN); else if (typeof quoi === 'number') bete(c, 0, 2, 26, quoi, coul); else mot(c, quoi, 0, 5, 46, coul); c.restore();
};
const pas = (t: number, n: number, duree = 1.4): number => Math.floor(t / duree) % n;

// ---------- les règles. `n` : combien on est autour de la table ; seul, on joue contre le croupier.
const mots = (l: Record<string, Mot>): [string, string][] => Object.values(l).map(m => [m.nom, m.effet]);
type Regle = (n: number) => Page[];
const REGLES: Record<NomJeu, Regle> = {
  cafards: n => [
    { titre: 'Six sortes de bêtes', texte: 'Cafard, rat, mouche, araignée, scorpion, chauve-souris : neuf cartes de chaque. Tu en as cinq en main, et tu repioches à chaque carte donnée. Personne ne veut les garder.', dessin: (c, t) => { for (let i = 0; i < 6; i++) bete(c, 55 + i * 74, 88 + Math.sin(t * 2.4 + i) * 6, 46, i, i === pas(t, 6, 0.7) ? SANG : VIF); } },
    { titre: 'Donne une carte, dis ce que c’est', texte: `Pousse une carte cachée vers ${n > 2 ? 'quelqu’un' : n === 2 ? 'l’autre' : 'le croupier'}, et annonce une bête : « C’est un rat. » C’est peut-être vrai. C’est peut-être un mensonge.`, dessin: (c, t) => { const k = Math.min(1, (t % 3.6) / 1.1); tireur(c, 80, 'toi'); tireur(c, 400, n > 1 ? 'l’autre' : 'croupier'); carteDe(c, 150 + 175 * k, 100, null); if (k === 1) mot(c, '« C’est un rat. »', 240, 26, 26); } },
    { titre: 'Vrai, ou faux ?', texte: `Celui qui reçoit la carte répond, et on la retourne. S’il a raison, celui qui l’a donnée la garde. S’il se trompe, elle est pour lui. Les cartes gardées restent visibles.${n > 1 ? '' : ' Surveille son œil : il cligne souvent quand il ment.'}`, dessin: (c, t) => { const k = pas(t, 3, 1.3); mot(c, '« un rat »', 110, 90, 28, MOYEN); carteDe(c, 240, 88, k ? 0 : null); mot(c, k === 0 ? 'faux ?' : k === 1 ? 'un cafard' : 'il garde la carte', 370, 90, k === 2 ? 22 : 28, k === 2 ? SANG : VIF); } },
    ...(n > 2 ? [{ titre: 'Ou regarde, et refile', texte: 'Au lieu de répondre, tu peux regarder la carte en secret, puis la passer à quelqu’un qui ne l’a pas encore vue. Tu répètes la même bête, ou tu en annonces une autre.', dessin: (c: CanvasRenderingContext2D, t: number) => { const k = pas(t, 3, 1.2); ['toi', 'lui', 'l’autre'].forEach((x, i) => mot(c, x, 90 + i * 150, 156, 22, i === k ? VIF : SOMBRE)); carteDe(c, 90 + k * 150, 84, k === 1 ? 3 : null); } }] : []),
    { titre: n > 2 ? 'Trois pareilles, et c’est fini' : 'Quatre pareilles, et c’est fini', texte: `Le perdant de la carte donne la suivante. ${n > 2 ? 'Trois' : 'Quatre'} bêtes de la même sorte devant toi, ou plus de carte à donner : elles viennent te chercher. ${n > 1 ? 'Le dernier en vie gagne.' : 'Fais en sorte que ce soit lui.'}`, dessin: (c, t) => { const m = n > 2 ? 3 : 4, k = pas(t, m + 2, 0.8); for (let i = 0; i < m; i++) if (i <= k) carteDe(c, 240 + (i - (m - 1) / 2) * 78, 88, 0, 1, k >= m - 1 ? '#8c1c0c' : NUIT); } },
  ],
  menteur: n => [
    { titre: 'Une seule figure compte', texte: 'À chaque manche, on demande des rois, des dames ou des as. Tu reçois cinq cartes. Le joker vaut toujours la figure demandée. Il y a six cartes de chaque figure, et deux jokers.', dessin: (c, t) => { const k = pas(t, 3, 1.1); ['R', 'D', 'A'].forEach((x, i) => carteDe(c, 120 + i * 80, 88, x, 1, i === k ? '#8c1c0c' : '#6f8a58')); carteDe(c, 380, 88, '*'); } },
    { titre: 'Pose des cartes cachées', texte: 'À ton tour, pose une, deux ou trois cartes face cachée. Elles comptent toutes comme la figure demandée. Si tu ne l’as pas, mens.', dessin: (c, t) => { const k = pas(t, 4, 0.8), l = Math.min(3, k + 1); for (let i = 0; i < l; i++) carteDe(c, 130 + i * 48, 88, null); mot(c, l === 1 ? '« Un roi. »' : `« ${l === 2 ? 'Deux' : 'Trois'} rois. »`, 370, 90, 30); } },
    { titre: 'Menteur !', texte: `Le suivant pose, ou accuse. On retourne alors les dernières cartes posées. Une seule fausse, et le menteur perd. Si tout est vrai, l’accusateur perd. Quand ${n > 2 ? 'tous les autres n’ont' : 'l’autre n’a'} plus de cartes, tu es obligé d’accuser.${n > 1 ? '' : ' Surveille son œil.'}`, dessin: (c, t) => { const k = pas(t, 3, 1.2); carteDe(c, 150, 88, k ? 'R' : null); carteDe(c, 220, 88, k ? 'D' : null, 1, '#8c1c0c'); mot(c, k === 0 ? '« Deux rois. »' : k === 1 ? 'une dame…' : 'menteur', 370, 90, 28, k === 2 ? SANG : VIF); } },
    { titre: 'Le perdant prend son revolver', texte: 'Chacun a le sien : six chambres, une seule balle, et le barillet n’est jamais relancé. Plus tu as tiré, plus tu risques gros. Un clic, tu continues, et tu commences la manche suivante.', dessin: (c, t) => { const k = pas(t, 7, 0.9); barillet(c, 150, 88, 62, Math.min(6, k), k >= 5); mot(c, k >= 5 ? 'pan' : k ? 'clic' : '. . .', 340, 74, 46, k >= 5 ? SANG : VIF); mot(c, k < 5 ? `1 chance sur ${6 - k}` : '', 340, 130, 24, MOYEN); } },
    { titre: 'Une balle, et c’est fini', texte: n > 1 ? 'Celui qui prend sa balle ne joue plus, mais il reste à table pour regarder. Le dernier en vie gagne.' : 'Il joue avec les mêmes règles que toi, et sa balle est quelque part, elle aussi. Le premier qui la trouve a perdu.', dessin: (c, t) => { for (let i = 0; i < Math.max(2, n); i++) crane(c, 240 + (i - (Math.max(2, n) - 1) / 2) * 84, 82, i < pas(t, Math.max(2, n), 1.1) ? SANG : VIF); } },
  ],
  chevrotine: n => [
    { titre: 'Un fusil, deux sortes de cartouches', texte: 'Les rouges sont vives : chacune arrache une dent. Les autres sont à blanc : rien ne sort. On te montre combien il y en a, puis on les mélange. À toi de compter.', dessin: (c, t) => { const k = pas(t, 7, 0.45); [true, false, false, true, false].forEach((v, i) => { if (i <= k) cartouche(c, 120 + i * 60, 90, v); }); } },
    { titre: 'À ton tour, choisis ta cible', texte: `Prends le fusil et tire sur ${n > 2 ? 'un autre joueur' : n === 2 ? 'l’autre joueur' : 'le croupier'}, ou sur toi. Si tu te tires dessus et que c’est à blanc, tu gardes la main. Dans tous les autres cas, le tour passe.`, dessin: (c, t) => { const k = pas(t, 4, 1.2), sur = k < 2; tireur(c, 80, 'toi'); tireur(c, 400, n > 1 ? 'lui' : 'croupier'); fusil(c, 240, 76, sur ? 0 : Math.PI, k % 2 === 1 && sur); mot(c, k % 2 ? (sur ? 'vive : une dent' : 'à blanc : rejoue') : '. . .', 240, 146, 24, k === 1 ? SANG : VIF); } },
    { titre: 'Les objets', texte: `${n > 1 ? 'À chaque recharge, chacun en reçoit de nouveaux.' : 'Ils arrivent à la deuxième manche.'} Sers-toi d’autant d’objets que tu veux avant de tirer.`, liste: mots(MOTS_OBJETS).slice(0, 5) },
    { titre: 'Les objets, suite', texte: `${n > 1 ? '' : 'Ceux-là n’arrivent qu’en double ou rien. '}Pendant la partie, passe sur un objet pour revoir à quoi il sert, même hors de ton tour.`, liste: mots(MOTS_OBJETS).slice(5) },
    { titre: 'Chaque dent est une vie', texte: n > 1 ? `Vous commencez avec ${n === 2 ? 'quatre' : 'trois'} dents. Sans dents, tu es mort, mais tu restes à table pour regarder. Le dernier en vie gagne.` : 'Trois manches, de plus en plus dures. Perds une des deux premières et il te recoud. À la troisième, il ne recoud plus.', dessin: (c, t) => { const v = 3 - pas(t, 4, 1); for (let i = 0; i < 4; i++) dent(c, 135 + i * 70, 88, 52, i <= v ? (v === 0 ? SANG : VIF) : '#1d2f18'); } },
  ],
  saignee: n => [
    { titre: `Approche-toi de 21`, texte: `Additionne tes cartes. Il faut finir plus près de 21 que ${n > 2 ? 'les autres' : n === 2 ? 'l’autre' : 'le croupier'}, sans dépasser. Les cartes vont de 1 à 11, ${n > 2 ? 'deux' : 'une seule'} de chaque : celles que tu vois ne ${n > 2 ? 'reviendront pas toutes' : 'peuvent plus sortir'}.`, dessin: (c, t) => { const k = pas(t, 5, 0.9), l = [8, 4, 7, 2]; let s = 0; l.forEach((x, i) => { if (i <= k) { carte(c, 70 + i * 70, 84, x); s += x; } }); mot(c, `${s}`, 400, 88, 76, s === 21 ? VIF : MOYEN); } },
    { titre: 'Une carte reste cachée', texte: `La première carte de chacun est face contre table. Toi seul connais la tienne. À ton tour : touche le paquet pour tirer, tes cartes pour rester, ou un instrument. Quand ${n > 1 ? 'tout le monde reste' : 'vous restez tous les deux'}, on retourne tout.`, dessin: (c, t) => { const k = (t % 3) / 3, ouvert = k > 0.55, a = Math.abs(Math.cos(Math.min(1, Math.max(0, (k - 0.45) / 0.2)) * Math.PI)); carte(c, 150, 86, ouvert ? 9 : null, a); carte(c, 225, 86, 6); carte(c, 300, 86, 5); } },
    { titre: 'Les instruments', texte: 'Tu peux en utiliser plusieurs dans le même tour. Les autres pourront répondre.', liste: mots(MOTS_INSTRUMENTS).slice(0, 4) },
    { titre: 'Les instruments, suite', texte: 'Pendant la partie, passe sur un instrument pour revoir à quoi il sert, même hors de ton tour.', liste: mots(MOTS_INSTRUMENTS).slice(4) },
    { titre: 'Le perdant donne son sang', texte: `${n > 2 ? 'Le plus loin de la cible verse des verres' : 'Le perdant verse des verres'}, de plus en plus à chaque donne. Bocal vide, c’est fini.${n > 1 ? ' Le dernier qui a du sang gagne.' : ' Bats-le, et un autre plus résistant prend sa place.'}`, dessin: (c, t) => { const k = Math.min(1, (t % 4) / 2.6); bocal(c, 160, 0.9, 'gagnant'); bocal(c, 320, 0.85 - 0.75 * k, 'perdant'); } },
  ],
  doigts: n => [
    { titre: 'Autant de dés que de doigts', texte: `Chacun cache ses dés sous son gobelet. Tu ne vois que les tiens.${n > 2 ? ` Vous commencez avec ${n === 3 ? 'quatre' : 'trois'} doigts chacun.` : ''} L’œil est un joker : il compte pour toutes les faces.`, dessin: (c, t) => { [1, 3, 5, 5, 2].forEach((f, i) => { const y = 90 - Math.max(0, Math.sin(t * 3 - i * 0.6)) * 14; dessinerDe(c, 90 + i * 75, y, 56, f, f === 1 ? SANG : VIF, NUIT); }); } },
    { titre: 'Annonce, puis monte', texte: 'Dis combien de dés d’une même face il y a en tout, sous tous les gobelets. Le suivant doit monter : plus de dés, de n’importe quelle face, ou autant de dés d’une face plus haute. On a le droit de mentir.', dessin: (c, t) => { const [m, f] = ([[2, 4], [3, 2], [3, 5], [4, 3]] as const)[pas(t, 4, 1.3)]; mot(c, `${m} ×`, 180, 94, 88); dessinerDe(c, 310, 86, 92, f, VIF, NUIT); } },
    { titre: 'Menteur !', texte: `Tu n’y crois pas ? Dis Menteur : on soulève tout et on compte, jokers compris. S’il y a au moins le nombre annoncé, c’est toi qui as tort. S’il en manque, c’est ${n > 1 ? 'celui qui l’a dit' : 'lui'}.${n > 1 ? '' : ' Surveille son œil : il cligne souvent quand il ment.'}`, dessin: (c, t) => { const k = pas(t, 3, 1.3); mot(c, 'annoncé  4 ×', 130, 50, 26, MOYEN); dessinerDe(c, 250, 46, 44, 3, VIF, NUIT); [3, 1, 3, 6, 2].forEach((f, i) => dessinerDe(c, 90 + i * 56, 116, 44, f, k && (f === 3 || f === 1) ? VIF : SOMBRE, NUIT)); if (k > 1) mot(c, 'menteur', 410, 96, 32, SANG); } },
    { titre: 'Exact !', texte: `Tu penses que le compte tombe pile ? Tape sur la sonnette. Si c’est juste, tu regagnes un doigt, sans jamais dépasser ${n === 3 ? 'quatre' : n === 4 ? 'trois' : 'cinq'}. Si c’est faux, d’un seul dé même, c’est toi qui en perds un.`, dessin: (c, t) => { const k = pas(t, 3, 1.3); mot(c, 'annoncé  3 ×', 130, 50, 26, MOYEN); dessinerDe(c, 250, 46, 44, 5, VIF, NUIT); [5, 2, 1, 5, 4].forEach((f, i) => dessinerDe(c, 90 + i * 56, 116, 44, f, k && (f === 5 || f === 1) ? VIF : SOMBRE, NUIT)); if (k > 1) mot(c, 'exact', 410, 96, 36); } },
    { titre: 'Celui qui a tort perd un doigt', texte: `Un doigt de moins, c’est un dé de moins. Celui qui l’a perdu parle en premier ensuite. ${n > 1 ? 'Sans doigt, tu ne joues plus. Le dernier qui tient ses dés gagne.' : 'Prends-lui les cinq avant qu’il prenne les tiens.'}`, dessin: (c, t) => { const k = pas(t, 6, 0.9); doigtsDe(c, 150, 5 - Math.min(4, k)); for (let i = 0; i < 5 - Math.min(4, k); i++) dessinerDe(c, 262 + i * 42, 92, 34, [2, 5, 1, 4, 6][i], VIF, NUIT); } },
  ],
  puits: n => [
    { titre: 'Il y a de l’or au fond', texte: `Chacun son tour, on donne un tour de manivelle, et la chaîne remonte quelque chose. L’or est à celui qui l’a remonté. Il le garde devant lui, mais il n’est pas encore à l’abri.`, dessin: (c, t) => { const k = (t % 3) / 3, y = 150 - 90 * Math.min(1, k * 1.6); c.fillStyle = MOYEN; for (let m = 0; m < y - 24; m += 13) c.fillRect(238, m, 4, 8); for (let i = 0; i < 4; i++) dent(c, 212 + i * 19, y + (i % 2) * 8, 24, '#e2a53a'); c.fillStyle = SOMBRE; c.fillRect(130, 158, 75, 8); c.fillRect(275, 158, 75, 8); } },
    { titre: 'La première horreur prévient', texte: 'Une main, un œil, une poupée… La première est un avertissement pour tout le monde, et elle reste sur la table. Celui qui en remonte une pareille se fait mordre : il perd l’or posé devant lui et sort de cette descente.', dessin: (c, t) => { const k = pas(t, 3, 1.3); crane(c, 170, 80, k < 2 ? VIF : SANG); if (k) crane(c, 310, 80, k < 2 ? VIF : SANG); mot(c, k === 0 ? 'un avertissement' : k === 1 ? 'encore lui…' : 'tu perds ton or', 240, 154, 26, k < 2 ? MOYEN : SANG); } },
    { titre: 'Tourner, ou lâcher', texte: `Quand vient ton tour, tu choisis. Tourner : tu remontes encore quelque chose. Lâcher : ton or est à l’abri, et tu attends la descente suivante. Plus il y a d’horreurs sur la table, plus c’est dangereux.`, dessin: (c, t) => { const s = pas(t, 2, 1.5); mot(c, 'TOURNER', 130, 40, 28, s ? SOMBRE : VIF); mot(c, 'LÂCHER', 350, 40, 28, s ? VIF : SOMBRE); c.strokeStyle = s ? SOMBRE : VIF; c.lineWidth = 7; const a = s ? 0 : t * 5; c.beginPath(); c.arc(130, 108, 34, 0, 7); c.stroke(); c.beginPath(); c.moveTo(130, 108); c.lineTo(130 + 46 * Math.cos(a), 108 + 46 * Math.sin(a)); c.stroke(); c.fillStyle = s ? VIF : SOMBRE; c.beginPath(); c.moveTo(302, 96); c.lineTo(398, 96); c.lineTo(378, 146); c.lineTo(322, 146); c.fill(); if (s) for (let i = 0; i < 3; i++) dent(c, 328 + i * 22, 84, 24, '#e2a53a'); } },
    { titre: descentes(n) === 5 ? 'Cinq descentes' : 'Quatre descentes', texte: `Le plus pauvre commence chaque descente. Seul l’or mis à l’abri compte. À la fin, le plus riche gagne${n > 1 ? '.' : '. S’il t’en manque, il sait où trouver le reste.'}`, dessin: (c, t) => { const k = pas(t, 7, 0.7), d = descentes(n); for (let i = 0; i < d; i++) { c.strokeStyle = i < k ? VIF : SOMBRE; c.lineWidth = 5; c.beginPath(); c.arc(240 + (i - (d - 1) / 2) * 70, 88, 24, 0, 7); c.stroke(); if (i < k) dent(c, 240 + (i - (d - 1) / 2) * 70, 88, 24, '#e2a53a'); } } },
  ],
};

const TITRES: Record<NomJeu, string> = { cafards: 'Les Cafards', menteur: 'Le Menteur', saignee: 'La Saignée', doigts: 'Cinq Doigts', chevrotine: 'Chevrotine', puits: 'Le Puits' };
const el = <K extends keyof HTMLElementTagNameMap>(nom: K, classe = '', texte = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(nom); e.className = classe; e.textContent = texte; return e; };

export class Poste {
  private readonly racine = document.querySelector<HTMLElement>('#entree')!;
  private readonly corps = el('div', 'corps');
  private readonly pied = el('div', 'pied');
  private readonly toile = document.createElement('canvas');
  private readonly bouton = el('button', 'entrer', '');
  private readonly etat = el('p', 'etat');
  private readonly avancee = el('p', 'chargement', 'La télé chauffe…');
  private readonly pages: Page[];
  private page = 0;
  private minuteur = 0;
  private debut = 0;
  private readonly fond: FondFiltre;

  constructor(jeu: NomJeu, joueurs: number) {
    this.pages = REGLES[jeu](joueurs);
    const poste = el('div', 'poste'), ecran = el('div', 'ecran');
    this.toile.width = L; this.toile.height = H; this.toile.setAttribute('aria-hidden', 'true');
    ecran.append(el('h2', '', TITRES[jeu]), this.corps, this.pied);
    poste.append(ecran); this.racine.replaceChildren(poste); this.racine.className = 'regles';
    this.fond = new FondFiltre(this.racine, poste);
    this.bouton.type = 'button';
    this.montrer(0);
    this.minuteur = window.setInterval(() => this.dessiner(), 125);            // huit images par seconde, comme les écrans de la cave
    addEventListener('keydown', this.touche);
  }
  private readonly touche = (e: KeyboardEvent): void => { if (e.key === 'ArrowRight') this.tourner(1); else if (e.key === 'ArrowLeft') this.tourner(-1); };
  private tourner(d: number): void { const p = this.page + d; if (p >= 0 && p < this.pages.length) { son.tele(); this.montrer(p); } }

  private montrer(i: number): void {
    this.page = i; this.debut = performance.now();
    const { titre, texte, dessin, liste } = this.pages[i], derniere = i === this.pages.length - 1;
    this.corps.replaceChildren(el('h3', '', titre));
    if (dessin) this.corps.append(this.toile);
    if (liste) { const dl = el('dl'); for (const [a, b] of liste) { const d = el('div'); d.append(el('dt', '', a), el('dd', '', b)); dl.append(d); } this.corps.append(dl); }
    this.corps.append(el('p', '', texte));
    const fleche = (nom: string, d: number, mort: boolean): HTMLButtonElement => { const b = el('button', 'fleche', nom); b.type = 'button'; b.disabled = mort; b.onclick = () => this.tourner(d); return b; };
    const nav = el('div', 'nav'); nav.append(fleche('Avant', -1, i === 0), el('span', '', `${i + 1} / ${this.pages.length}`), fleche('Suite', 1, derniere));
    this.pied.replaceChildren(nav, this.avancee, this.bouton, this.etat);
    this.corps.classList.remove('allume'); void this.corps.offsetWidth; this.corps.classList.add('allume');
    this.dessiner();
  }
  private dessiner(): void {
    const d = this.pages[this.page].dessin;
    if (!d || this.racine.hidden) return;
    const c = this.toile.getContext('2d')!; c.shadowBlur = 0; c.clearRect(0, 0, L, H); c.shadowColor = '#3f7a2c'; c.shadowBlur = 10;
    d(c, Math.floor((performance.now() - this.debut) / 125) / 8);
  }

  charger(k: number): void { this.avancee.textContent = `La télé chauffe… ${Math.round(k * 100)} %`; }
  erreur(texte: string): void { this.avancee.textContent = texte; this.bouton.hidden = true; }
  /** Tout est chargé : on attend que le joueur s'assoie. */
  attendre(texte: string): Promise<void> {
    this.avancee.hidden = true; this.bouton.textContent = texte; this.bouton.classList.add('pret');
    return new Promise(ok => { this.bouton.onclick = () => { this.bouton.onclick = null; ok(); }; });
  }
  /** Ce qu'on affiche quand on attend les autres. */
  patienter(texte: string): void { this.bouton.hidden = true; this.etat.textContent = texte; }
  fermer(): void {
    clearInterval(this.minuteur); removeEventListener('keydown', this.touche);
    this.racine.classList.add('partie'); window.setTimeout(() => { this.racine.hidden = true; this.fond.arreter(); }, 1300);
  }
}
