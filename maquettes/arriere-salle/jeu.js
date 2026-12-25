// Règles et animation de la maquette de roulette. GEO (mesures de la scène) est défini dans index.html.
const NUMEROS = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const ROUGES = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const TEINTES = { rouge: '#d9412c', noir: '#b8ad86', vert: '#8fb35a' };
const PAS = 360 / NUMEROS.length;
const CREDITS_DEPART = 100;
const DUREE = 5200;
const RAYON_CASE = 0.775;
const RAYON_BORD = 1.05;

const couleur = n => (n === 0 ? 'vert' : ROUGES.has(n) ? 'rouge' : 'noir');

function gagne(pari, n) {
  if (pari === 'vert') return n === 0;
  if (n === 0) return false;
  if (pari === 'pair') return n % 2 === 0;
  if (pari === 'impair') return n % 2 === 1;
  return couleur(n) === pari;
}

// Somme rendue, mise comprise : 35 fois la mise sur le vert, 1 fois sur le reste.
const retour = (pari, mise, n) => (gagne(pari, n) ? mise * (pari === 'vert' ? 36 : 2) : 0);

function replique({ phase, gain, tirages, pertes }) {
  if (phase === 'attente') return 'Assieds-toi. La chaise est encore tiède.';
  if (phase === 'lancer') return 'La dent roule. Ne respire pas.';
  if (phase === 'gagne') return tirages[0] === 0 ? `Zéro. +${gain}. Il n’avait pas prévu ça.` : `+${gain}. Il recule. Pour l’instant.`;
  return pertes > 2 ? 'Perdu. Tu sens son souffle ?' : 'Perdu. Il s’est rapproché.';
}

function demarrer() {
  const el = id => document.getElementById(id);
  const paris = [...document.querySelectorAll('[data-pari]')];
  const mises = [...document.querySelectorAll('[data-mise]')];
  const etat = { credits: CREDITS_DEPART, mise: 10, pari: 'rouge', phase: 'attente', gain: 0, pertes: 0, tirages: [17, 4, 32, 8, 21] };
  let angleRoue = 0;
  let angleBille = NUMEROS.indexOf(17) * PAS;
  let rayon = RAYON_CASE;

  // Place la roue, la dent (projetée dans la perspective de la table) et le regard.
  function placer() {
    const t = ((angleBille - 90) * Math.PI) / 180;
    const x = rayon * Math.cos(t);
    const y = -rayon * Math.sin(t);
    const [px, py, w] = GEO.H.map(l => l[0] * x + l[1] * y + l[2]);
    const X = px / w;
    const Y = py / w;
    const tour = ((angleBille % 360) + 360) % 360;
    const vue = etat.phase === 'lancer' ? Math.floor((((-angleBille / 33) % 12) + 12) % 12) : 0;
    el('roue').style.transform = `rotate(${angleRoue.toFixed(2)}deg)`;
    el('bille').style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px) scale(${(0.62 + (0.38 * (Y - 440)) / 330).toFixed(3)})`;
    el('dent').style.backgroundPosition = `${-vue * 64}px 0`;
    el('oeil').style.backgroundPosition = `${-(Math.round(tour / 30) % 12) * GEO.oeil}px 0`;
  }

  function afficher() {
    const lancer = etat.phase === 'lancer';
    const ferme = etat.phase === 'gagne' || etat.phase === 'perdu' ? 1 : 0;
    el('credits').textContent = etat.credits;
    el('replique').textContent = replique(etat);
    el('resultat').textContent = lancer ? '' : etat.tirages[0];
    el('resultat').style.opacity = ferme;
    el('paupiere').style.opacity = ferme;
    el('croupier').style.transform = `translateY(${etat.pertes * 3}px) scale(${1 + etat.pertes * 0.022})`;
    el('lancer').disabled = lancer;
    el('lancer-allume').style.opacity = lancer ? 1 : 0;
    for (const b of paris) {
      b.setAttribute('aria-pressed', b.dataset.pari === etat.pari);
      el(`pari-${b.dataset.pari}`).style.opacity = b.dataset.pari === etat.pari ? 1 : 0;
    }
    for (const b of mises) {
      b.setAttribute('aria-pressed', Number(b.dataset.mise) === etat.mise);
      el(`mise-${b.dataset.mise}`).style.opacity = Number(b.dataset.mise) === etat.mise ? 1 : 0;
    }
    el('tirages').replaceChildren(...etat.tirages.map(n => {
      const s = document.createElement('span');
      s.textContent = n;
      s.style.color = TEINTES[couleur(n)];
      return s;
    }));
  }

  function lancer() {
    if (etat.phase === 'lancer') return;
    if (etat.credits < etat.mise) etat.credits = CREDITS_DEPART;
    etat.credits -= etat.mise;
    etat.phase = 'lancer';
    const i = Math.floor(Math.random() * NUMEROS.length);
    const roue0 = angleRoue % 360;
    const bille0 = angleBille % 360;
    const roue1 = roue0 + 500 + Math.random() * 200;
    let bille1 = roue1 + i * PAS;
    while (bille1 > bille0 - 1900) bille1 -= 360;

    const finir = () => {
      const n = NUMEROS[i];
      angleRoue = roue1;
      angleBille = bille1;
      rayon = RAYON_CASE;
      etat.gain = retour(etat.pari, etat.mise, n);
      etat.credits += etat.gain;
      etat.phase = etat.gain ? 'gagne' : 'perdu';
      etat.pertes = etat.gain ? 0 : Math.min(5, etat.pertes + 1);
      etat.tirages = [n, ...etat.tirages].slice(0, 5);
      placer();
      afficher();
    };

    afficher();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return finir();
    const debut = performance.now();
    const image = maintenant => {
      const t = Math.max(0, Math.min(1, (maintenant - debut) / DUREE));
      if (t === 1) return finir();
      const e = 1 - (1 - t) ** 3;
      const chute = Math.max(0, Math.min(1, (t - 0.55) / 0.4));
      angleRoue = roue0 + (roue1 - roue0) * e;
      angleBille = bille0 + (bille1 - bille0) * e;
      rayon = RAYON_BORD + (RAYON_CASE - RAYON_BORD) * chute + Math.abs(Math.sin(chute * Math.PI * 3)) * (1 - chute) * 0.09;
      placer();
      requestAnimationFrame(image);
    };
    requestAnimationFrame(image);
  }

  const choisir = (cle, valeur) => () => {
    if (etat.phase === 'lancer') return;
    etat[cle] = valeur;
    afficher();
  };
  for (const b of paris) b.addEventListener('click', choisir('pari', b.dataset.pari));
  for (const b of mises) b.addEventListener('click', choisir('mise', Number(b.dataset.mise)));
  el('lancer').addEventListener('click', lancer);

  // La scène mesure 1280 × 800 : on l'agrandit ou la réduit pour remplir la fenêtre.
  const ajuster = () => { el('scene').style.transform = `translate(-50%,-50%) scale(${Math.min(innerWidth / 1280, innerHeight / 800)})`; };
  addEventListener('resize', ajuster);
  ajuster();
  placer();
  afficher();
}

if (typeof document !== 'undefined') demarrer();
if (typeof module !== 'undefined') module.exports = { NUMEROS, couleur, gagne, retour, replique };
