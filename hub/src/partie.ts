// Ce que toutes les parties ont en commun : le démarrage, la boucle d'images, les questions et le record.
import * as THREE from 'three';
import { $, Interface } from './interface';
import type { NomJeu } from './multi/jeu';
import { Poste } from './poste';
import type { P3 } from './cuisson';
import { Regie } from './regie';
import { ambiance, reveiller } from './son';

/** Une question avec deux réponses au plus. */
export function demander(texte: string, ...reponses: string[]): Promise<number> {
  const choix = $('#choix'), zone = choix.querySelector('div')!;
  choix.hidden = false;
  choix.querySelector('p')!.textContent = texte;
  return new Promise(ok => {
    zone.replaceChildren(...reponses.map((r, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = r; b.onclick = () => { choix.hidden = true; ok(i); };
      return b;
    }));
    zone.querySelector('button')!.focus({ preventScroll: true });
  });
}

/** Garde le meilleur résultat dans le navigateur. Rend vrai si c'est un nouveau record. */
export function record(cle: string, valeur: number): boolean {
  try {
    const avant = Number(localStorage.getItem(cle) ?? 0);
    if (valeur > avant) localStorage.setItem(cle, String(valeur));
    return valeur > avant;
  } catch { return false; }
}

interface Jouable { readonly scene: THREE.Scene; readonly consultables?: { p: THREE.Vector3; note: string }[]; /** Force de la lampe, si elle peut faiblir. */ readonly courant?: { value: number } | number; plan: { vues: Record<string, [P3, P3]> }; charger(reduit: boolean, avance: (k: number) => void): Promise<void>; animer(t: number, dt: number): void }
export interface Seance<T> { regie: Regie; ui: Interface; table: T }
export interface Recit<T> {
  table: (regie: Regie) => T; vue: string; champ: number;
  /** Quand tout est chargé, avant le premier clic. */
  pret: (s: Seance<T>) => void | Promise<void>;
  /** Quand le joueur s'assoit ; ne finit jamais. */
  jouer: () => Promise<void>;
  accueil: () => void; essai: () => object;
  /** Le jeu dont la télé explique les règles, avec le nombre de joueurs et le mot du bouton. */
  regles?: { jeu: NomJeu; joueurs: number; entrer: string };
  /** À plusieurs : ce qu'on attend entre « prêt » et le début, et ce qui oblige à commencer même sans avoir répondu. */
  ensemble?: { attendre: (poste: Poste) => Promise<void>; commence: Promise<void> };
}

export async function demarrer<T extends Jouable>(r: Recit<T>): Promise<void> {
  const poste = r.regles ? new Poste(r.regles.jeu, r.regles.joueurs) : null, charge = $('#charge'), entrer = $<HTMLButtonElement>('#entrer');
  const erreur = (t: string): void => { if (poste) poste.erreur(t); else charge.textContent = t; };
  let regie: Regie;
  try { regie = new Regie(new THREE.WebGLRenderer({ canvas: $<HTMLCanvasElement>('#vue'), antialias: false, powerPreference: 'high-performance' })); }
  catch { erreur('Ton navigateur n’arrive pas à afficher la 3D. Essaie avec Chrome, Firefox ou Safari à jour.'); return; }
  regie.recule = true;
  const ui = new Interface(regie), table = r.table(regie);
  ui.consulter = () => table.consultables ?? [];
  try {
    await Promise.all([table.charger(Math.min(screen.width, screen.height) < 600, k => { if (poste) poste.charger(k); else charge.lastElementChild!.textContent = `${Math.round(k * 100)} %`; }), document.fonts.load('40px "Special Elite"').catch(() => [])]);
  } catch (err) { console.error(err); erreur('La table n’a pas pu se charger. Vérifie ta connexion et recharge la page.'); return; }

  let avant = 0, temps = 0, tourne = false;
  const avancer = (dt: number): void => {
    temps += dt;
    table.animer(temps, dt);
    regie.image(table.scene, temps, dt);
    if (!ui.occupe) ui.placer();
    ui.expliquer();
  };
  // de temps en temps la lampe faiblit, et quelqu'un parle tout bas
  let malaise = 30 + Math.random() * 30;
  const couver = (dt: number): void => {
    if ((malaise -= dt) > 0 || typeof table.courant !== 'object' || table.courant.value < 1) return;
    malaise = 45 + Math.random() * 60; const c = table.courant, m = regie.malaise;
    regie.malaise = 1;
    void regie.animer(3.2, k => { c.value = k >= 1 ? 1 : 0.42 + 0.16 * Math.sin(k * 40) * Math.sin(k * 23) + 0.58 * Math.max(0, k - 0.85) / 0.15; }).then(() => { regie.malaise = m; });
  };
  const boucle = (ms: number): void => {
    if (!tourne) return;
    requestAnimationFrame(boucle);                         // d'abord : une image ratée ne doit pas figer le jeu
    const dt = Math.min(0.1, Math.max(0, ms - avant) / 1000); avant = ms;
    avancer(dt); couver(dt);
    if (regie.surveiller(dt)) regie.tailler(innerWidth, innerHeight);
  };

  const [p, c] = table.plan.vues[r.vue];
  regie.poser([0, p[1] - 0.5, p[2] + 0.25], c); regie.champ = r.champ;
  regie.tailler(innerWidth, innerHeight);
  addEventListener('resize', () => { regie.tailler(innerWidth, innerHeight); ui.placer(); });
  const viser = (ev: PointerEvent) => regie.pointeur.set(ev.clientX / innerWidth * 2 - 1, 1 - ev.clientY / innerHeight * 2);
  addEventListener('pointermove', viser); addEventListener('pointerdown', viser);
  addEventListener('keydown', ev => { if (ev.key === 'Escape') ui.echap(); });
  await r.pret({ regie, ui, table });
  regie.image(table.scene, 0, 0);
  const commencer = async (): Promise<void> => {
    if (poste) poste.fermer(); else { $('#entree').classList.add('partie'); window.setTimeout(() => { $('#entree').hidden = true; }, 1300); }
    tourne = true; avant = performance.now(); requestAnimationFrame(boucle);
    r.accueil();
    await regie.aller({ par: [p], vers: [c], duree: 1.8, marche: false }, r.champ);
    await r.jouer();
  };
  if (poste) {
    const oui = poste.attendre(r.regles!.entrer).then(async () => { reveiller(); ambiance(0, 1); await r.ensemble?.attendre(poste); });
    void Promise.race([oui, ...(r.ensemble ? [r.ensemble.commence.then(() => { reveiller(); ambiance(0, 1); })] : [])]).then(commencer);
  } else {
    charge.hidden = true; entrer.hidden = false; $('#entree .petit').hidden = false;
    entrer.onclick = () => { entrer.onclick = null; reveiller(); ambiance(0, 1); void commencer(); };
  }
  if (import.meta.env.MODE !== 'production') Object.assign(window, { essai: { table, regie, avancer, arreter: () => { tourne = false; }, etat: r.essai } });
}
