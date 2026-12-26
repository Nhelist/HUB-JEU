// Les bruitages et la musique sont des fichiers, fabriqués par outils/bruitages.py et outils/musique.py. La pluie, le bourdon de la cave et le cri sont faits par le navigateur.
import banque from './banque.json';
import { reglages } from './reglages';

let ctx: AudioContext | null = null;
let sortie: GainNode, echo: ConvolverNode, bruitBlanc: AudioBuffer;
let pluie: GainNode, cave: GainNode;
let musique: GainNode, mur: BiquadFilterNode;
/** Durée de la boucle, et ce que le fichier contient avant elle. */
const BOUCLE = 112, AVANT = 1;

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
  sortie.connect(limite).connect(ctx.destination);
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

  musique = ctx.createGain(); musique.gain.value = 0; mur = filtre('lowpass', 190);
  mur.connect(musique).connect(sortie); void lancerMusique();
}
/** Le menu et les jeux sont des pages différentes : la musique se cale sur l'heure, et reprend donc là où elle en était. */
async function lancerMusique(): Promise<void> {
  const c = ctx!;
  try {
    const rep = await fetch('musique/cave.mp3'); if (!rep.ok) return;
    const s = c.createBufferSource(); s.buffer = await c.decodeAudioData(await rep.arrayBuffer());
    s.loop = true; s.loopStart = AVANT; s.loopEnd = AVANT + BOUCLE; s.connect(mur); s.start(0, AVANT + (Date.now() / 1000) % BOUCLE);
    musique.gain.setTargetAtTime(fond(), c.currentTime, 1.2);
  } catch { /* sans musique, le reste marche quand même */ }
}

/** Volume voulu ; au carré, pour que le curseur paraisse régulier à l'oreille. */
const force = (): number => 0.8 * reglages.volume ** 2;
const fond = (): number => 1.6 * reglages.musique ** 2;
/** Applique le volume choisi dans les réglages, dès qu'il change. */
addEventListener('reglages', () => {
  if (!ctx) return;
  sortie.gain.setTargetAtTime(force(), ctx.currentTime, 0.05); musique.gain.setTargetAtTime(fond(), ctx.currentTime, 0.05);
});
export function ambiance(dehors: number, dedans: number): void {
  if (!ctx) return;
  pluie.gain.setTargetAtTime(0.11 * dehors, ctx.currentTime, 0.7);
  cave.gain.setTargetAtTime(0.06 * dedans, ctx.currentTime, 0.9);
  // depuis la rue, on ne l'entend qu'à travers la porte
  mur.frequency.setTargetAtTime(190 * 74 ** dedans, ctx.currentTime, 1.1);
}
/** Coupe tout pendant qu'on est assis à une table. */
export function pause(oui: boolean): void {
  if (ctx) void (oui ? ctx.suspend() : ctx.resume());
}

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

// ---------- la banque : tous les bruits se suivent dans un seul fichier, fabriqué par outils/bruitages.py
let sons: AudioBuffer | null = null, decalage = 0, cote = 1;
/** On le prépare dès l'ouverture de la page, sans attendre le premier clic, pour que la première porte grince à l'heure. */
async function charger(): Promise<void> {
  try {
    const rep = await fetch(`sons/banque.mp3?${banque.version}`); if (!rep.ok) return;
    const b = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await rep.arrayBuffer()), d = b.getChannelData(0), fin = b.sampleRate * (banque.repere + 0.2);
    let pic = 0; for (let i = 0; i < fin; i++) if (Math.abs(d[i]) > Math.abs(d[pic])) pic = i;      // la compression décale un peu tout le fichier : le repère dit de combien
    decalage = pic / b.sampleRate - banque.repere; sons = b;
  } catch { /* sans bruitages, le reste marche quand même */ }
}
void charger();
/** Joue un bruit, jamais deux fois tout à fait pareil. */
function tirer(nom: keyof typeof banque.sons, volume = 1, pan = 0, hauteur = 1): void {
  if (!ctx || ctx.state !== 'running' || !sons) return;
  const [ou, duree] = banque.sons[nom], s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner();
  s.buffer = sons; s.playbackRate.value = (0.96 + Math.random() * 0.08) * hauteur; g.gain.value = FORCE * volume; p.pan.value = pan;
  s.connect(g).connect(p).connect(sortie); s.start(0, ou + decalage, duree);
}
/** Prend au hasard une des variantes d'un bruit : pas0, pas1… */
const un = (nom: string, n: number, volume = 1, pan = 0): void => tirer(`${nom}${Math.floor(Math.random() * n)}` as keyof typeof banque.sons, volume, pan);
const FORCE = 1.15;

const jouer = (f: () => void) => () => { if (ctx && ctx.state === 'running') f(); };

export const son = {
  pas: () => { cote = -cote; un('pas', 4, 1, cote * 0.18); },
  frapper: () => tirer('frapper'), volet: () => tirer('volet'), verrou: () => tirer('verrou'), grincer: () => tirer('grincer'), claquer: () => tirer('claquer'),
  touche: () => tirer('touche'), refus: () => tirer('refus'), accord: () => tirer('accord'), levier: () => tirer('levier'), gresiller: () => tirer('gresiller'),
  tir: () => tirer('tir', 1.25), clic: () => tirer('clic'), pompe: () => tirer('pompe'), cartouche: () => tirer('cartouche'), douille: () => tirer('douille'),
  poser: () => tirer('poser'), scier: () => tirer('scier'), briquet: () => tirer('briquet'), boire: () => tirer('boire'), sonnerie: () => tirer('sonnerie'), piqure: () => tirer('piqure'),
  dent: () => tirer('dent'), carte: () => un('carte', 2), gobelet: () => tirer('gobelet'), de: () => un('de', 2), craie: () => tirer('craie'), sonnette: () => tirer('sonnette'),
  /** Une lettre tapée : une vieille machine à écrire, rouillée. */
  frappe: () => un('frappe', 5), espace: () => tirer('espace'), chariot: () => tirer('chariot'),
  barillet: () => tirer('barillet'), armer: () => tirer('armer'), grouiller: () => tirer('grouiller'),
  hacher: () => tirer('hacher'), metal: () => tirer('metal'), couler: () => tirer('couler'), tele: () => tirer('tele'), rire: () => tirer('rire'),
  /** Autour de la table : `cote` dit d'où ça vient. */
  poing: (cote_: number) => tirer('poing', 1, cote_), ricaner: (cote_: number, hauteur: number) => tirer('ricaner', 0.9, cote_, hauteur), souffler: (cote_: number, volume: number) => un('murmure', 2, 1.3 * volume, cote_), trainer: () => tirer('trainer'),
  acouphene: jouer(() => { note('sine', 3900, 3850, 3, enveloppe(0.05, 0.02, 3, 0)); }),
  /** Une voix dans le combiné : on entend le ton, jamais les mots. */
  voix: (hauteur: number, lettres: number) => jouer(() => {
    for (let i = 0, r = 0; i < Math.min(22, lettres / 2.4); i++) {
      const f = 118 * hauteur * (0.88 + Math.random() * 0.3), d = 0.05 + Math.random() * 0.07;
      const o = ctx!.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, ctx!.currentTime + r); o.frequency.linearRampToValueAtTime(f * 0.9, ctx!.currentTime + r + d);
      o.connect(filtre('bandpass', 420 + Math.random() * 1300, 4)).connect(filtre('highpass', 380)).connect(enveloppe(0.34, 0.012, d, 0.12, r)); o.start(ctx!.currentTime + r); o.stop(ctx!.currentTime + r + d + 0.1);
      r += d + 0.02 + (Math.random() < 0.18 ? 0.13 : 0);
    }
  })(),
  /** Tout se tait d'un coup, puis revient. */
  silence: jouer(() => { for (const g of [musique, cave]) g.gain.setTargetAtTime(0, ctx!.currentTime, 0.04); }),
  reprise: jouer(() => { musique.gain.setTargetAtTime(fond(), ctx!.currentTime, 2.5); cave.gain.setTargetAtTime(0.06, ctx!.currentTime, 2.5); }),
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
};
