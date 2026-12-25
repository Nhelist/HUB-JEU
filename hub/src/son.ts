// Les bruitages sont fabriqués par le navigateur ; seule la musique est un fichier (composée par outils/musique.py).
import { reglages } from './reglages';

let ctx: AudioContext | null = null;
let sortie: GainNode, echo: ConvolverNode, bruitBlanc: AudioBuffer;
let pluie: GainNode, cave: GainNode;
let musique: GainNode, mur: BiquadFilterNode;
/** Une nappe désaccordée, presque inaudible, et ce qui passe avant les haut-parleurs. */
let nappe: GainNode, generale: GainNode;
/** Durée de la boucle, et ce que le fichier contient avant elle. */
const BOUCLE = 76.8, AVANT = 1;

function bruit(duree: number, boucle = false): AudioBufferSourceNode {
  const s = ctx!.createBufferSource();
  s.buffer = bruitBlanc;
  s.loop = boucle;
  s.start(0, Math.random() * 1.5);
  if (!boucle) s.stop(ctx!.currentTime + duree);
  return s;
}
function filtre(type: BiquadFilterType, f: number, q = 0.7): BiquadFilterNode {
  const n = ctx!.createBiquadFilter();
  n.type = type; n.frequency.value = f; n.Q.value = q;
  return n;
}
/** Enveloppe : attaque rapide puis chute. `mouille` est la part envoyée dans l'écho. */
function enveloppe(volume: number, attaque: number, chute: number, mouille = 0.35, retard = 0): GainNode {
  const g = ctx!.createGain(), t = ctx!.currentTime + retard, e = ctx!.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(volume, t + attaque);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attaque + chute);
  e.gain.value = mouille;
  g.connect(sortie); g.connect(e).connect(echo);
  return g;
}
function note(type: OscillatorType, f0: number, f1: number, duree: number, vers: AudioNode, retard = 0): void {
  const o = ctx!.createOscillator(), t = ctx!.currentTime + retard;
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + duree);
  o.connect(vers); o.start(t); o.stop(t + duree + 0.05);
}

/** À appeler depuis un clic : les navigateurs refusent le son avant. */
export function reveiller(): void {
  if (ctx) { void ctx.resume(); return; }
  try { ctx = new AudioContext(); } catch { return; }
  const n = ctx.sampleRate;
  bruitBlanc = ctx.createBuffer(1, n * 3, n);
  const d = bruitBlanc.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const ir = ctx.createBuffer(2, n * 1.8, n);
  for (let c = 0; c < 2; c++) {
    const v = ir.getChannelData(c);
    for (let i = 0; i < v.length; i++) v[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / v.length, 3.2);
  }
  sortie = ctx.createGain(); sortie.gain.value = force();
  const limite = ctx.createDynamicsCompressor();
  generale = ctx.createGain(); sortie.connect(generale).connect(limite).connect(ctx.destination);
  echo = ctx.createConvolver(); echo.buffer = ir;
  const eg = ctx.createGain(); eg.gain.value = 0.5; echo.connect(eg).connect(sortie);

  pluie = ctx.createGain(); pluie.gain.value = 0;
  bruit(0, true).connect(filtre('highpass', 900)).connect(filtre('lowpass', 5200)).connect(pluie);
  const sourd = ctx.createGain(); sourd.gain.value = 1.4;
  bruit(0, true).connect(filtre('lowpass', 210)).connect(sourd).connect(pluie);
  pluie.connect(sortie);

  cave = ctx.createGain(); cave.gain.value = 0;
  for (const [f, v] of [[43, 0.5], [43.6, 0.5], [86.4, 0.16], [100, 0.05], [200, 0.022]] as const) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = f > 99 ? 'sawtooth' : 'sine'; o.frequency.value = f; g.gain.value = v;
    o.connect(g).connect(cave); o.start();
  }
  const souffle = ctx.createGain(); souffle.gain.value = 0.25;
  bruit(0, true).connect(filtre('bandpass', 260, 1.2)).connect(souffle).connect(cave);
  cave.connect(sortie);

  // la nappe : des notes trop proches, qui battent entre elles et montent et descendent très lentement
  nappe = ctx.createGain(); nappe.gain.value = 0;
  for (const [f, lent] of [[73.4, 0.031], [77.9, 0.043], [110.4, 0.023], [155.9, 0.037]] as const) {
    const o = ctx.createOscillator(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = f; g.gain.value = 0.10; l.frequency.value = lent; lg.gain.value = 0.10; l.connect(lg).connect(g.gain);
    o.connect(filtre('lowpass', 330, 2)).connect(g).connect(nappe); o.start(); l.start();
  }
  const ne = ctx.createGain(); ne.gain.value = 0.5; nappe.connect(sortie); nappe.connect(ne).connect(echo);

  musique = ctx.createGain(); musique.gain.value = 0; mur = filtre('lowpass', 190);
  mur.connect(musique).connect(sortie); void lancerMusique();
}
/** Le menu et les jeux sont des pages différentes : la musique se cale sur l'heure, et reprend donc là où elle en était. */
async function lancerMusique(): Promise<void> {
  const c = ctx!;
  try {
    const rep = await fetch('musique/sous-sol.mp3'); if (!rep.ok) return;
    const s = c.createBufferSource(); s.buffer = await c.decodeAudioData(await rep.arrayBuffer());
    s.loop = true; s.loopStart = AVANT; s.loopEnd = AVANT + BOUCLE; s.connect(mur); s.start(0, AVANT + (Date.now() / 1000) % BOUCLE);
    musique.gain.setTargetAtTime(fond(), c.currentTime, 1.2);
  } catch { /* sans musique, le reste marche quand même */ }
}

/** Volume voulu ; au carré, pour que le curseur paraisse régulier à l'oreille. */
const force = (): number => (reglages.son ? 0.8 * reglages.volume ** 2 : 0);
const fond = (): number => 1.6 * reglages.musique ** 2;
/** Applique le volume choisi dans les réglages. */
export function volume(): void {
  if (!ctx) return;
  sortie.gain.setTargetAtTime(force(), ctx.currentTime, 0.05); musique.gain.setTargetAtTime(fond(), ctx.currentTime, 0.05);
}
/** Où l'on est : choisit les bruits qu'on entend au loin. */
export type Endroit = 'rue' | 'cave' | 'jeu';
export function ambiance(dehors: number, dedans: number, ou: Endroit = dehors > 0.5 ? 'rue' : 'cave'): void {
  if (!ctx) return;
  endroit = ou; if (!veilleur) veilleur = window.setTimeout(roder, 3500);
  nappe.gain.setTargetAtTime(0.10 + 0.10 * dedans, ctx.currentTime, 2.5);
  pluie.gain.setTargetAtTime(0.11 * dehors, ctx.currentTime, 0.7);
  cave.gain.setTargetAtTime(0.06 * dedans, ctx.currentTime, 0.9);
  // depuis la rue, on ne l'entend qu'à travers la porte
  mur.frequency.setTargetAtTime(190 * 74 ** dedans, ctx.currentTime, 1.1);
}
/** Coupe tout pendant qu'on est assis à une table. */
export function pause(oui: boolean): void {
  if (ctx) void (oui ? ctx.suspend() : ctx.resume());
}

// ---------- les bruits qui rôdent
let endroit: Endroit = 'rue', veilleur = 0, dernier = '';
/** Un point quelque part autour de nous : `cote` de -1 à 1, `loin` de 0 (contre l'oreille) à 1 (derrière plusieurs murs). */
function place(cote: number, loin: number): AudioNode {
  const p = ctx!.createStereoPanner(), f = filtre('lowpass', 9000 * 0.045 ** loin), g = ctx!.createGain(), e = ctx!.createGain();
  p.pan.value = cote; g.gain.value = 1 - 0.55 * loin; e.gain.value = 0.25 + 1.1 * loin;
  f.connect(p).connect(g).connect(sortie); g.connect(e).connect(echo);
  return f;
}
/** Comme `enveloppe`, mais envoyée vers un point de l'espace. */
function forme(vers: AudioNode, volume: number, attaque: number, chute: number, retard = 0): GainNode {
  const g = ctx!.createGain(), t = ctx!.currentTime + retard;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(volume, t + attaque); g.gain.exponentialRampToValueAtTime(0.0001, t + attaque + chute); g.connect(vers);
  return g;
}
const entre = (a: number, b: number): number => a + Math.random() * (b - a);
const RODEURS: Record<string, () => void> = {
  goutte: () => { const p = place(entre(-0.9, 0.9), 0.15); for (let i = 0, r = 0; i < 1 + Math.random() * 4; i++, r += entre(0.5, 1.3)) { const f = entre(700, 1500); note('sine', f, f * 1.7, 0.05, forme(p, 0.16, 0.002, 0.09, r), r); } },
  tuyau: () => { const p = place(entre(-0.9, 0.9), 0.45), f = entre(150, 260); for (const r of [0, 0.42, entre(0.7, 1.1), entre(1.5, 2.2)]) { note('triangle', f, f * 0.97, 0.5, forme(p, 0.55, 0.002, 0.6, r), r); note('triangle', f * 2.76, f * 2.7, 0.3, forme(p, 0.25, 0.002, 0.35, r), r); } },
  plafond: () => { const de = entre(-0.8, 0.8), vers = -de; for (let i = 0; i < 7; i++) { const r = i * 0.62 + Math.random() * 0.06; if (i === 5 && Math.random() < 0.5) continue; note('sine', 82, 40, 0.12, forme(place(de + (vers - de) * i / 6, 0.7), 1.3, 0.004, 0.16, r), r); } },
  chaine: () => { const c = entre(-0.9, 0.9), p = place(c, 0.4); for (let i = 0; i < 22; i++) { const r = i * 0.085 + Math.random() * 0.05; note('triangle', entre(1900, 3400), entre(1700, 2400), 0.03, forme(p, 0.16, 0.001, 0.05, r), r); } bruit(2.2).connect(filtre('bandpass', 1500, 1.5)).connect(forme(p, 0.22, 0.5, 1.5)); },
  rat: () => { const p = place(entre(-1, 1), 0.2); for (let i = 0; i < 14; i++) { const r = i * 0.055 + Math.random() * 0.05 + (i > 7 ? 0.5 : 0); bruit(2).connect(filtre('highpass', 2600)).connect(forme(p, 0.09, 0.002, 0.025, r)); } if (Math.random() < 0.5) note('sine', 3400, 4300, 0.09, forme(p, 0.035, 0.01, 0.09, 1.3), 1.3); },
  souffle: () => { const c = Math.random() < 0.5 ? -1 : 1, p = place(c, 0.05); for (const [r, f, v] of [[0, 900, 0.10], [1.5, 560, 0.14]] as const) bruit(4).connect(filtre('bandpass', f, 1.1)).connect(forme(p, v, 0.65, 0.75, r)); },
  murmure: () => { const p = place(entre(-1, 1), 0.3); for (let i = 0, r = 0; i < 11; i++) { const d = entre(0.05, 0.16); bruit(4).connect(filtre('bandpass', entre(900, 3200), 5)).connect(forme(p, 0.30, 0.03, d, r)); r += d + entre(0.02, 0.10) + (Math.random() < 0.2 ? 0.25 : 0); } },
  voisin: () => { const p = place(entre(-0.9, 0.9), 0.85); for (let i = 0, r = 0; i < 9; i++) { const d = entre(0.12, 0.35), f = entre(95, 150); note('sawtooth', f, f * entre(0.75, 1.1), d, forme(p, 0.9, 0.04, d, r), r); r += d + entre(0.03, 0.2); } },
  plainte: () => { const p = place(entre(-0.8, 0.8), 0.7), f = entre(260, 340); note('sawtooth', f, f * 0.62, 2.4, forme(p, 0.34, 0.7, 1.8)); note('sawtooth', f * 1.02, f * 0.60, 2.4, forme(p, 0.30, 0.9, 1.7)); },
  porte: () => { const p = place(entre(-0.9, 0.9), 0.6); for (let i = 0; i < 16; i++) { const r = i * 0.09 + Math.random() * 0.05, f = 210 + i * 9 + Math.random() * 60; note('sawtooth', f, f * 0.9, 0.05, forme(p, 0.22, 0.004, 0.06, r), r); } note('sine', 74, 36, 0.4, forme(p, 1.5, 0.003, 0.5, 2.3), 2.3); },
  frottement: () => { const p = place(entre(-1, 1), 0.35); for (let i = 0; i < 4; i++) bruit(6).connect(filtre('bandpass', 420 + 90 * i, 2.5)).connect(forme(p, 0.50, 0.35, 0.45, i * 1.05)); },
  chien: () => { const p = place(entre(-0.9, 0.9), 0.75); for (const r of [0, 0.45, 1.5, 1.9, 2.3]) { note('sawtooth', 430, 210, 0.13, forme(p, 0.9, 0.01, 0.16, r), r); bruit(4).connect(filtre('bandpass', 800, 1)).connect(forme(p, 0.6, 0.01, 0.10, r)); } },
  sirene: () => { const p = place(entre(-1, 1), 0.8), o = ctx!.createOscillator(), t = ctx!.currentTime; o.type = 'triangle'; for (let i = 0; i <= 8; i++) o.frequency.linearRampToValueAtTime(i % 2 ? 720 : 470, t + i * 1.1); o.connect(forme(p, 0.30, 3.5, 5)); o.start(); o.stop(t + 9); },
  tole: () => { const p = place(entre(-1, 1), 0.55); bruit(1).connect(filtre('bandpass', 620, 1.2)).connect(forme(p, 1.4, 0.003, 0.5)); note('triangle', 188, 176, 1, forme(p, 0.6, 0.002, 1.3)); note('triangle', 431, 420, 0.8, forme(p, 0.30, 0.002, 0.9)); },
  /** Des pas derrière nous, qui s'arrêtent. */
  suiveur: () => { const c = entre(-0.5, 0.5); for (let i = 0; i < 6; i++) { const p = place(c, 0.45 - i * 0.05), r = i * 0.56; bruit(5).connect(filtre('bandpass', 520, 0.9)).connect(forme(p, 0.42, 0.004, 0.12, r)); bruit(5).connect(filtre('highpass', 1900)).connect(forme(p, 0.10, 0.01, 0.10, r + 0.05)); } },
  train: () => { const p = place(0, 0.95); bruit(9).connect(filtre('lowpass', 95)).connect(forme(p, 5, 3, 5)); },
};
const CHEZ: Record<Endroit, string[]> = {
  rue: ['chien', 'sirene', 'tole', 'tole', 'suiveur', 'train', 'goutte', 'plainte', 'rat', 'frottement'],
  cave: ['goutte', 'goutte', 'tuyau', 'plafond', 'chaine', 'rat', 'souffle', 'murmure', 'voisin', 'plainte', 'porte', 'frottement'],
  jeu: ['goutte', 'tuyau', 'plafond', 'chaine', 'souffle', 'murmure', 'voisin', 'porte', 'frottement'],
};
/** Silence entre deux bruits, en millisecondes. */
const PAUSES: Record<Endroit, [number, number]> = { rue: [4500, 11000], cave: [4000, 10500], jeu: [8000, 19000] };
/** De temps en temps, quelque chose bouge quelque part. Jamais deux fois de suite la même chose. */
function roder(): void {
  veilleur = window.setTimeout(roder, entre(...PAUSES[endroit]));
  if (!ctx || ctx.state !== 'running' || document.hidden) return;
  const l = CHEZ[endroit].filter(x => x !== dernier); dernier = l[Math.floor(Math.random() * l.length)]; RODEURS[dernier]();
}

const jouer = (f: () => void) => () => { if (ctx && ctx.state === 'running') f(); };

export const son = {
  pas: jouer(() => {
    bruit(0.2).connect(filtre('lowpass', 420 + Math.random() * 260)).connect(enveloppe(0.5, 0.004, 0.13, 0.5));
    note('sine', 95, 48, 0.09, enveloppe(0.4, 0.003, 0.1, 0.3));
  }),
  frapper: jouer(() => {
    for (let i = 0; i < 3; i++) {
      note('sine', 150, 70, 0.2, enveloppe(0.8, 0.002, 0.24, 0.6, i * 0.26), i * 0.26);
      note('triangle', 417, 390, 0.3, enveloppe(0.13, 0.002, 0.42, 0.7, i * 0.26), i * 0.26);
      note('triangle', 733, 720, 0.2, enveloppe(0.07, 0.002, 0.3, 0.7, i * 0.26), i * 0.26);
    }
  }),
  volet: jouer(() => {
    bruit(0.4).connect(filtre('bandpass', 2300, 3)).connect(enveloppe(0.7, 0.05, 0.17, 0.4));
    note('triangle', 610, 560, 0.2, enveloppe(0.3, 0.002, 0.2, 0.5, 0.17), 0.17);
  }),
  verrou: jouer(() => {
    for (const [r, f] of [[0, 240], [0.22, 190], [0.5, 120]] as const) {
      note('square', f, f * 0.6, 0.05, enveloppe(0.2, 0.001, 0.09, 0.6, r), r);
      note('triangle', f * 5.3, f * 5, 0.2, enveloppe(0.16, 0.001, 0.22, 0.7, r), r);
    }
  }),
  grincer: jouer(() => {
    const o = ctx!.createOscillator(), m = ctx!.createOscillator(), mg = ctx!.createGain(), t = ctx!.currentTime;
    o.type = 'sawtooth'; o.frequency.setValueAtTime(92, t);
    for (let i = 1; i < 12; i++) o.frequency.linearRampToValueAtTime(78 + Math.random() * 90 + i * 4, t + i * 0.15);
    m.frequency.value = 23; mg.gain.value = 26; m.connect(mg).connect(o.frequency);
    o.connect(filtre('bandpass', 1150, 5)).connect(enveloppe(0.5, 0.3, 1.5, 0.8));
    o.start(); m.start(); o.stop(t + 1.9); m.stop(t + 1.9);
  }),
  claquer: jouer(() => {
    bruit(0.6).connect(filtre('lowpass', 520)).connect(enveloppe(1.1, 0.002, 0.4, 1));
    note('sine', 88, 34, 0.5, enveloppe(1, 0.002, 0.6, 1));
    note('triangle', 283, 270, 0.9, enveloppe(0.16, 0.002, 1.2, 1));
  }),
  touche: jouer(() => { note('square', 1180, 1180, 0.05, enveloppe(0.05, 0.002, 0.07, 0.2)); }),
  refus: jouer(() => { note('sawtooth', 112, 104, 0.4, enveloppe(0.22, 0.01, 0.4, 0.4)); }),
  accord: jouer(() => { note('square', 880, 880, 0.08, enveloppe(0.05, 0.002, 0.1, 0.3)); note('square', 1320, 1320, 0.12, enveloppe(0.05, 0.002, 0.18, 0.3, 0.11), 0.11); }),
  levier: jouer(() => { note('triangle', 320, 150, 0.06, enveloppe(0.45, 0.001, 0.1, 0.4)); bruit(0.1).connect(filtre('highpass', 2200)).connect(enveloppe(0.25, 0.001, 0.05, 0.3)); }),
  gresiller: jouer(() => {
    for (let i = 0; i < 5; i++) bruit(0.6).connect(filtre('bandpass', 3400, 1.5)).connect(enveloppe(0.35, 0.002, 0.03 + Math.random() * 0.05, 0.3, i * 0.07 + Math.random() * 0.05));
  }),
  tir: jouer(() => {
    bruit(1.2).connect(filtre('lowpass', 3800)).connect(enveloppe(2.2, 0.001, 0.32, 1.4));
    bruit(1.6).connect(filtre('lowpass', 340)).connect(enveloppe(2.4, 0.002, 0.9, 1.6));
    note('sine', 120, 26, 0.5, enveloppe(1.8, 0.001, 0.7, 1));
  }),
  clic: jouer(() => { note('triangle', 1450, 820, 0.03, enveloppe(0.5, 0.001, 0.05, 0.5)); note('square', 260, 140, 0.03, enveloppe(0.16, 0.001, 0.05, 0.4)); }),
  pompe: jouer(() => {
    for (const r of [0, 0.2]) { note('triangle', 520 - r * 700, 260, 0.05, enveloppe(0.35, 0.001, 0.09, 0.5, r), r); }
    bruit(0.3).connect(filtre('bandpass', 1900, 1.4)).connect(enveloppe(0.6, 0.05, 0.12, 0.5));
    bruit(0.6).connect(filtre('bandpass', 1300, 1.4)).connect(enveloppe(0.6, 0.02, 0.1, 0.5, 0.2));
  }),
  cartouche: jouer(() => { note('triangle', 2100 + Math.random() * 300, 1700, 0.05, enveloppe(0.12, 0.001, 0.12, 0.5)); note('sine', 330, 200, 0.05, enveloppe(0.25, 0.001, 0.06, 0.3)); }),
  douille: jouer(() => { for (const [r, f] of [[0.25, 3100], [0.4, 3300], [0.5, 3000]] as const) note('triangle', f, f * 0.97, 0.08, enveloppe(0.07, 0.001, 0.14, 0.6, r), r); }),
  poser: jouer(() => { note('sine', 170, 80, 0.07, enveloppe(0.45, 0.002, 0.09, 0.3)); bruit(0.1).connect(filtre('lowpass', 900)).connect(enveloppe(0.25, 0.002, 0.05, 0.3)); }),
  scier: jouer(() => { for (let i = 0; i < 6; i++) bruit(1.4).connect(filtre('bandpass', i % 2 ? 2700 : 3300, 4)).connect(enveloppe(1.1, 0.06, 0.09, 0.3, i * 0.17)); }),
  briquet: jouer(() => { bruit(0.1).connect(filtre('highpass', 3500)).connect(enveloppe(0.5, 0.001, 0.05, 0.2)); bruit(1.5).connect(filtre('bandpass', 800, 0.6)).connect(enveloppe(0.35, 0.35, 0.8, 0.3, 0.3)); }),
  boire: jouer(() => { bruit(0.3).connect(filtre('highpass', 2500)).connect(enveloppe(0.5, 0.002, 0.18, 0.3)); for (let i = 0; i < 3; i++) note('sine', 190, 330, 0.09, enveloppe(0.3, 0.02, 0.08, 0.2, 0.35 + i * 0.2), 0.35 + i * 0.2); }),
  sonnerie: jouer(() => { for (let i = 0; i < 2; i++) note('square', 1046, 1046, 0.09, enveloppe(0.045, 0.002, 0.1, 0.4, i * 0.14), i * 0.14); bruit(1).connect(filtre('bandpass', 1500, 2)).connect(enveloppe(0.12, 0.1, 0.7, 0.3, 0.4)); }),
  piqure: jouer(() => { bruit(0.3).connect(filtre('highpass', 4200)).connect(enveloppe(0.5, 0.002, 0.16, 0.2)); note('sine', 60, 58, 0.12, enveloppe(0.9, 0.01, 0.14, 0.2, 0.35), 0.35); note('sine', 60, 58, 0.12, enveloppe(0.7, 0.01, 0.14, 0.2, 0.55), 0.55); }),
  dent: jouer(() => { for (const r of [0, 0.13, 0.21]) note('triangle', 1700, 1500, 0.02, enveloppe(0.14, 0.001, 0.04, 0.5, r), r); }),
  acouphene: jouer(() => { note('sine', 3900, 3850, 3, enveloppe(0.05, 0.02, 3, 0)); }),
  rire: jouer(() => { for (let i = 0; i < 5; i++) note('sawtooth', 74 - i * 3, 52, 0.12, enveloppe(0.35, 0.02, 0.13, 0.9, i * 0.17), i * 0.17); }),
  carte: jouer(() => { bruit(0.2).connect(filtre('bandpass', 2600 + Math.random() * 500, 0.8)).connect(enveloppe(0.4, 0.03, 0.07, 0.25)); bruit(0.1).connect(filtre('lowpass', 1100)).connect(enveloppe(0.35, 0.002, 0.04, 0.25, 0.12)); }),
  gobelet: jouer(() => { for (let i = 0; i < 16; i++) { const r = i * 0.058 + Math.random() * 0.03; note('triangle', 900 + Math.random() * 900, 700, 0.03, enveloppe(0.16, 0.001, 0.04, 0.25, r), r); } bruit(1).connect(filtre('lowpass', 700)).connect(enveloppe(0.3, 0.1, 0.8, 0.2)); }),
  de: jouer(() => { note('triangle', 1300 + Math.random() * 500, 900, 0.03, enveloppe(0.22, 0.001, 0.06, 0.4)); note('sine', 260, 150, 0.04, enveloppe(0.2, 0.001, 0.05, 0.3)); }),
  craie: jouer(() => { for (let i = 0; i < 3; i++) bruit(0.3).connect(filtre('bandpass', 3000 + i * 500, 3)).connect(enveloppe(0.35, 0.01, 0.06, 0.15, i * 0.09)); }),
  sonnette: jouer(() => { for (const [f, g] of [[2093, 0.16], [4186, 0.05], [5590, 0.03]] as const) note('sine', f, f * 0.998, 1.4, enveloppe(g, 0.001, 1.4, 0.6)); }),
  hacher: jouer(() => { bruit(0.3).connect(filtre('lowpass', 1500)).connect(enveloppe(1.6, 0.001, 0.10, 0.8)); note('sine', 140, 42, 0.25, enveloppe(1.6, 0.001, 0.3, 0.8)); note('triangle', 2900, 2850, 0.3, enveloppe(0.10, 0.001, 0.4, 0.8)); bruit(0.5).connect(filtre('bandpass', 900, 2)).connect(enveloppe(0.4, 0.01, 0.12, 0.4, 0.09)); }),
  metal: jouer(() => { for (const [f, g] of [[2380, 0.12], [3710, 0.07], [5240, 0.04]] as const) note('triangle', f, f * 0.995, 0.4, enveloppe(g, 0.001, 0.5, 0.8)); bruit(0.1).connect(filtre('highpass', 3000)).connect(enveloppe(0.2, 0.001, 0.03, 0.4)); }),
  couler: jouer(() => {
    bruit(1.6).connect(filtre('bandpass', 620, 2)).connect(enveloppe(0.4, 0.25, 1, 0.4));
    for (let i = 0; i < 7; i++) { const r = i * 0.17 + Math.random() * 0.06, f = 240 + Math.random() * 160; note('sine', f, f * 1.9, 0.07, enveloppe(0.22, 0.01, 0.07, 0.4, r), r); }
  }),
  /** Une voix dans le combiné : on entend le ton, jamais les mots. */
  voix: (hauteur: number, lettres: number) => jouer(() => {
    for (let i = 0, r = 0; i < Math.min(22, lettres / 2.4); i++) {
      const f = 118 * hauteur * (0.88 + Math.random() * 0.3), d = 0.05 + Math.random() * 0.07;
      const o = ctx!.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, ctx!.currentTime + r); o.frequency.linearRampToValueAtTime(f * 0.9, ctx!.currentTime + r + d);
      o.connect(filtre('bandpass', 420 + Math.random() * 1300, 4)).connect(filtre('highpass', 380)).connect(enveloppe(0.34, 0.012, d, 0.12, r)); o.start(ctx!.currentTime + r); o.stop(ctx!.currentTime + r + d + 0.1);
      r += d + 0.02 + (Math.random() < 0.18 ? 0.13 : 0);
    }
  })(),
  neon: jouer(() => { if (endroit !== 'rue') return; const p = place(0, 0.12); for (let i = 0; i < 4; i++) { const r = i * 0.05 + Math.random() * 0.04; bruit(1).connect(filtre('bandpass', 4200, 2)).connect(forme(p, 0.22, 0.001, 0.03, r)); note('square', 100, 100, 0.05, forme(p, 0.05, 0.002, 0.06, r), r); } }),
  /** Un murmure tout près, à commander quand il se passe quelque chose. */
  murmure: jouer(() => RODEURS['murmure']()),
  /** Tout se tait d'un coup, puis revient. */
  silence: jouer(() => { for (const g of [musique, nappe, cave]) g.gain.setTargetAtTime(0, ctx!.currentTime, 0.04); }),
  reprise: jouer(() => { musique.gain.setTargetAtTime(fond(), ctx!.currentTime, 2.5); nappe.gain.setTargetAtTime(0.2, ctx!.currentTime, 2.5); cave.gain.setTargetAtTime(0.06, ctx!.currentTime, 2.5); }),
  souffleProche: jouer(() => { const p = place(0.8, 0); bruit(2).connect(filtre('bandpass', 1100, 1.2)).connect(forme(p, 0.28, 0.5, 0.12)); }),
  /** Le cri : une voix déchirée, plusieurs hauteurs qui se battent, et un coup dans la poitrine. */
  cri: jouer(() => {
    const c = ctx!, t = c.currentTime, d = 1.5, g = c.createGain(), sature = c.createWaveShaper(), courbe = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; courbe[i] = Math.tanh(x * 7); }
    sature.curve = courbe; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1.5, t + 0.012); g.gain.setValueAtTime(1.5, t + d - 0.03); g.gain.linearRampToValueAtTime(0.0001, t + d);
    for (const [f, v] of [[610, 0.30], [647, 0.30], [1240, 0.24], [1873, 0.18], [2790, 0.12], [311, 0.24]] as const) {
      const o = c.createOscillator(), m = c.createOscillator(), mg = c.createGain(), og = c.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 0.55, t); o.frequency.exponentialRampToValueAtTime(f * 1.25, t + 0.09); o.frequency.linearRampToValueAtTime(f * 1.05, t + 0.7); o.frequency.exponentialRampToValueAtTime(f * 0.7, t + d);
      m.frequency.value = 27 + Math.random() * 46; mg.gain.value = f * 0.13; m.connect(mg).connect(o.frequency); og.gain.value = v; o.connect(og).connect(sature); o.start(t); m.start(t); o.stop(t + d); m.stop(t + d);
    }
    const gorge = c.createGain(); gorge.gain.value = 0.9; bruit(d).connect(filtre('bandpass', 2100, 0.6)).connect(gorge).connect(sature);
    sature.connect(filtre('highpass', 170)).connect(g).connect(sortie); const e = c.createGain(); e.gain.value = 0.5; g.connect(e).connect(echo);
    bruit(1).connect(filtre('lowpass', 260)).connect(enveloppe(3.4, 0.001, 0.8, 0.6)); note('sine', 110, 24, 0.8, enveloppe(2.6, 0.001, 1, 0.4));
  }),
  /** Une tête qui part. */
  eclater: jouer(() => {
    bruit(0.6).connect(filtre('lowpass', 1300)).connect(enveloppe(2.0, 0.001, 0.16, 0.7)); note('sine', 170, 38, 0.2, enveloppe(1.6, 0.001, 0.24, 0.6));
    for (let i = 0; i < 9; i++) { const r = 0.05 + Math.random() * 0.75; bruit(1.2).connect(filtre('bandpass', 500 + Math.random() * 900, 3)).connect(enveloppe(0.65, 0.006, 0.05 + Math.random() * 0.07, 0.4, r)); }
    for (const r of [0.04, 0.10]) note('triangle', 900, 300, 0.03, enveloppe(0.5, 0.001, 0.05, 0.5, r), r);
  }),
  tele: jouer(() => { bruit(0.7).connect(filtre('bandpass', 2600, 0.5)).connect(enveloppe(0.2, 0.01, 0.5, 0.2)); note('sine', 60, 5200, 0.12, enveloppe(0.03, 0.01, 0.3, 0.2)); }),
};
