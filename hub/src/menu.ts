// Le petit menu en haut à gauche, le même sur toutes les pages : filtre, mouvements de caméra, volume.
import { basculer, reglages, regler, reglerMusique, type Cle } from './reglages';
import { son, volume } from './son';

const CHOIX: [Cle, string][] = [['filtre', 'Filtre vieille vidéo'], ['secousses', 'Mouvements de caméra'], ['sursauts', 'Sursauts']];

export class Menu {
  private readonly bouton = document.createElement('button');
  private readonly panneau = document.createElement('div');
  private readonly curseur: HTMLInputElement;
  private readonly musique: HTMLInputElement;
  private readonly bascules: [Cle, HTMLButtonElement][] = [];

  constructor(parent: HTMLElement) {
    const boite = document.createElement('div');
    boite.id = 'menu';
    this.bouton.type = 'button'; this.bouton.className = 'ouvrir'; this.bouton.setAttribute('aria-label', 'Menu'); this.bouton.setAttribute('aria-controls', 'reglages');
    this.bouton.append(document.createElement('i'));
    this.bouton.onclick = () => this.montrer(!this.ouvert);
    this.panneau.id = 'reglages'; this.panneau.hidden = true;
    for (const [cle, nom] of CHOIX) {
      const b = document.createElement('button');
      b.type = 'button'; b.setAttribute('role', 'switch'); b.append(nom, document.createElement('i'));
      b.onclick = () => { basculer(cle); son.levier(); this.actualiser(); };
      this.panneau.append(b); this.bascules.push([cle, b]);
    }
    this.curseur = this.glissiere('Volume', regler); this.curseur.onchange = () => son.touche();
    this.musique = this.glissiere('Musique', reglerMusique);
    boite.append(this.bouton, this.panneau); parent.append(boite);
    // un appui dans le menu ne doit rien faire dans le jeu ; un appui à côté le referme
    boite.addEventListener('pointerdown', e => e.stopPropagation());
    addEventListener('pointerdown', () => this.montrer(false));
    boite.addEventListener('keydown', e => { if (e.key !== 'Escape') e.stopPropagation(); });
    this.actualiser();
  }

  private glissiere(nom: string, change: (v: number) => void): HTMLInputElement {
    const etiquette = document.createElement('label'), c = document.createElement('input');
    c.type = 'range'; c.min = '0'; c.max = '100'; c.step = '5';
    c.oninput = () => { change(Number(c.value) / 100); volume(); this.actualiser(); };
    etiquette.append(nom, c); this.panneau.append(etiquette);
    return c;
  }

  get ouvert(): boolean { return !this.panneau.hidden; }
  montrer(oui: boolean): void {
    if (oui === this.ouvert) return;
    this.panneau.hidden = !oui; this.bouton.setAttribute('aria-expanded', String(oui));
    if (oui) this.actualiser();
  }
  /** Reprend l'état des réglages, qui changent aussi ailleurs (leviers de la ruelle, autre page). */
  actualiser(): void {
    for (const [cle, b] of this.bascules) b.setAttribute('aria-checked', String(reglages[cle]));
    for (const [c, x] of [[this.curseur, reglages.son ? reglages.volume : 0], [this.musique, reglages.musique]] as const) { const v = Math.round(x * 100); c.value = String(v); c.style.setProperty('--v', `${v}%`); }
    dispatchEvent(new Event('reglages'));
  }
}
