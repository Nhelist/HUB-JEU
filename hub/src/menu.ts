// Le petit menu en haut à gauche, le même sur toutes les pages. Il montre les mêmes commandes que la boîte à leviers de la rue.
import { changer, COMMANDES, valeur, type Cle } from './reglages';
import { son } from './son';

export class Menu {
  private readonly bouton = document.createElement('button');
  private readonly panneau = document.createElement('div');
  private readonly montres: (() => void)[] = [];

  constructor(parent: HTMLElement) {
    const boite = document.createElement('div');
    boite.id = 'menu';
    this.bouton.type = 'button'; this.bouton.className = 'ouvrir'; this.bouton.setAttribute('aria-label', 'Réglages'); this.bouton.setAttribute('aria-controls', 'reglages');
    this.bouton.append(document.createElement('i'));
    this.bouton.onclick = () => this.montrer(!this.ouvert);
    this.panneau.id = 'reglages'; this.panneau.hidden = true;
    for (const { cle, nom, glisse } of COMMANDES) if (glisse) this.glissiere(cle, nom); else this.bascule(cle, nom);
    boite.append(this.bouton, this.panneau); parent.append(boite);
    // un appui dans le menu ne doit rien faire dans le jeu ; un appui à côté le referme
    boite.addEventListener('pointerdown', e => e.stopPropagation());
    addEventListener('pointerdown', () => this.montrer(false));
    boite.addEventListener('keydown', e => { if (e.key !== 'Escape') e.stopPropagation(); });
    const suivre = (): void => { for (const f of this.montres) f(); };
    addEventListener('reglages', suivre); suivre();
  }

  private bascule(cle: Cle, nom: string): void {
    const b = document.createElement('button');
    b.type = 'button'; b.setAttribute('role', 'switch'); b.append(nom, document.createElement('i'));
    b.onclick = () => { changer(cle, 1 - valeur(cle)); son.levier(); };
    this.panneau.append(b); this.montres.push(() => b.setAttribute('aria-checked', String(valeur(cle) === 1)));
  }
  private glissiere(cle: Cle, nom: string): void {
    const etiquette = document.createElement('label'), c = document.createElement('input');
    c.type = 'range'; c.min = '0'; c.max = '100'; c.step = '5';
    c.oninput = () => changer(cle, Number(c.value) / 100);
    if (cle === 'volume') c.onchange = () => son.levier();
    etiquette.append(nom, c); this.panneau.append(etiquette);
    this.montres.push(() => { const v = Math.round(valeur(cle) * 100); c.value = String(v); c.style.setProperty('--v', `${v}%`); });
  }

  get ouvert(): boolean { return !this.panneau.hidden; }
  montrer(oui: boolean): void {
    if (oui === this.ouvert) return;
    this.panneau.hidden = !oui; this.bouton.setAttribute('aria-expanded', String(oui));
  }
}
