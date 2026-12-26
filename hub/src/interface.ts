// Ce qui est posé par-dessus l'image : phrases, zones cliquables sur les objets, bouton de retour.
import { Vector3 } from 'three';
import { v, type P3 } from './cuisson';
import { Menu } from './menu';
import type { Regie } from './regie';

/** Un objet du décor sur lequel on peut cliquer : une boîte (centre, taille) dans la scène. */
export interface Objet {
  nom: string; centre: P3; taille: P3; action: () => void;
  style?: 'dessus' | 'dedans' | 'milieu' | 'muet'; etat?: () => boolean;
  /** Appelé quand on passe dessus (1) ou qu'on le quitte (0). */
  survol?: (x: number) => void;
  /** Un levier qu'on tire de bas en haut, de 0 à 1. `part` : la part de la hauteur que le levier parcourt. */
  glisse?: { part: number; valeur: () => number; changer: (x: number) => void; fini: () => void };
}

/** Un choix écrit dans un coin de l'écran. */
export interface Choix { texte: string; action: () => void }

export const $ = <T extends HTMLElement>(q: string): T => document.querySelector<T>(q)!;

export class Interface {
  occupe = false;
  private readonly jeu = $('#jeu');
  readonly menu = new Menu(this.jeu);
  private readonly zone = $('#objets');
  private readonly replique = $('#replique');
  private readonly retour = $<HTMLButtonElement>('#retour');
  private readonly aussi = document.createElement('div');
  private poses: { o: Objet; b: HTMLButtonElement; s: HTMLSpanElement; l: number }[] = [];
  private minuteur = 0;
  private readonly coin = new Vector3();

  /** Ce que l'on peut consulter en passant dessus, même quand ce n'est pas à nous de jouer. */
  consulter: () => { p: Vector3; note: string }[] = () => [];
  private readonly bulle = document.createElement('p');
  private souris: { x: number; y: number; jusqua: number } | null = null;

  constructor(private readonly regie: Regie) {
    this.aussi.id = 'aussi'; this.jeu.append(this.aussi);
    this.bulle.id = 'bulle'; this.bulle.hidden = true; this.jeu.append(this.bulle);
    const suivre = (e: PointerEvent): void => {
      const c = e.target as HTMLElement, libre = c instanceof HTMLCanvasElement || this.zone.contains(c) || c === this.jeu;
      this.souris = libre ? { x: e.clientX, y: e.clientY, jusqua: e.pointerType === 'mouse' ? Infinity : performance.now() + 4000 } : null;
    };
    addEventListener('pointermove', e => { if (e.pointerType === 'mouse') suivre(e); }); addEventListener('pointerdown', suivre);
    document.documentElement.addEventListener('pointerleave', () => { if (this.souris?.jusqua === Infinity) this.souris = null; });
  }

  /** Montre à quoi sert l'objet sous la souris, ou sous le doigt. */
  expliquer(): void {
    const s = this.souris, c = this.coin; let mieux = '', loin = Infinity, bx = 0, by = 0;
    if (s && performance.now() < s.jusqua && this.regie.noir < 0.5 && !this.menu.ouvert) for (const { p, note } of this.consulter()) {
      c.copy(p).setY(p.y + 0.02).project(this.regie.camera); if (c.z > 1) continue;
      const x = (c.x + 1) / 2 * innerWidth, y = (1 - c.y) / 2 * innerHeight, d = Math.hypot(x - s.x, y - s.y);
      // la portée suit la taille de l'objet à l'écran
      const r = Math.max(16, 0.075 * innerHeight / (2 * Math.tan(this.regie.camera.fov * Math.PI / 360) * p.distanceTo(this.regie.camera.position)));
      if (d < r && d < loin) { loin = d; mieux = note; bx = x; by = y - r; }
    }
    this.bulle.hidden = !mieux;
    if (!mieux) return;
    if (this.bulle.textContent !== mieux) this.bulle.textContent = mieux;
    const l = this.bulle.offsetWidth / 2 + 8, h = this.bulle.offsetHeight;
    this.bulle.style.transform = `translate(${Math.min(Math.max(bx, l), innerWidth - l).toFixed(0)}px,${Math.max(by - h - 4, 6).toFixed(0)}px) translateX(-50%)`;
  }

  dire(texte: string, duree = 4200): void {
    clearTimeout(this.minuteur);
    if (texte) this.replique.textContent = texte;
    this.replique.classList.toggle('visible', texte !== '');
    if (texte && duree) this.minuteur = window.setTimeout(() => this.replique.classList.remove('visible'), duree);
  }

  /** Depuis quand on attend que le joueur se décide, en millisecondes ; 0 quand ce n'est pas à lui. */
  static attente = 0;
  poser(liste: Objet[], quitter?: Choix, ...aussi: Choix[]): void {
    this.aussi.replaceChildren(...aussi.map(({ texte, action }) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = texte; b.onclick = action; return b; }));
    for (const { o } of this.poses) o.survol?.(0);
    this.zone.replaceChildren(); Interface.attente = liste.length ? performance.now() : 0;
    this.poses = liste.map(o => {
      const b = document.createElement('button'), s = document.createElement('span');
      b.type = 'button'; b.className = o.style ?? ''; s.textContent = o.nom; b.append(s);
      if (o.etat) b.setAttribute('aria-pressed', String(o.etat()));
      b.onclick = () => { o.action(); if (o.etat) b.setAttribute('aria-pressed', String(o.etat())); };
      if (o.glisse) this.tirer(b, o.glisse);
      if (o.survol) {
        b.onpointerenter = b.onfocus = () => o.survol!(1);
        b.onpointerleave = b.onblur = () => o.survol!(0);
      }
      this.zone.append(b);
      return { o, b, s, l: o.style === 'muet' ? 0 : s.offsetWidth };
    });
    this.retour.hidden = !quitter;
    if (quitter) { this.retour.textContent = quitter.texte; this.retour.onclick = quitter.action; }
    this.placer();
  }

  private tirer(b: HTMLButtonElement, g: NonNullable<Objet['glisse']>): void {
    const dire = (): void => { b.setAttribute('aria-valuenow', String(Math.round(g.valeur() * 100))); };
    const mettre = (x: number): void => { g.changer(Math.round(Math.min(1, Math.max(0, x)) * 20) / 20); dire(); };
    const suivre = (e: PointerEvent): void => { const r = b.getBoundingClientRect(); mettre((0.5 - (e.clientY - r.top) / r.height) / g.part + 0.5); };
    b.setAttribute('role', 'slider'); b.setAttribute('aria-valuemin', '0'); b.setAttribute('aria-valuemax', '100'); b.setAttribute('aria-orientation', 'vertical'); b.style.touchAction = 'none'; dire();
    b.onpointerdown = e => { b.setPointerCapture(e.pointerId); suivre(e); };
    b.onpointermove = e => { if (b.hasPointerCapture(e.pointerId)) suivre(e); };
    b.onpointerup = () => g.fini();
    b.onkeydown = e => { const d = { ArrowUp: 0.1, ArrowRight: 0.1, ArrowDown: -0.1, ArrowLeft: -0.1 }[e.key]; if (d) { e.preventDefault(); mettre(g.valeur() + d); g.fini(); } };
  }

  placer(): void {
    const l = innerWidth, h = innerHeight, c = this.coin;
    for (const { o, b, s: texte, l: large } of this.poses) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, devant = true;
      for (let i = 0; i < 8; i++) {
        const s = (k: number) => o.centre[k] + o.taille[k] * ((i >> k) & 1 ? 0.5 : -0.5);
        c.copy(v(s(0), s(1), s(2))).project(this.regie.camera);
        if (c.z > 1) devant = false;
        const x = (c.x + 1) / 2 * l, y = (1 - c.y) / 2 * h;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      b.style.visibility = devant ? '' : 'hidden';
      if (!devant) continue;
      b.style.transform = `translate(${x0.toFixed(1)}px,${y0.toFixed(1)}px)`;
      b.style.width = `${(x1 - x0).toFixed(1)}px`; b.style.height = `${(y1 - y0).toFixed(1)}px`;
      const milieu = (x0 + x1) / 2, bord = large / 2 + 8;      // le texte ne sort jamais de l'écran
      if (large) texte.style.marginLeft = `${(Math.min(Math.max(milieu, bord), l - bord) - milieu).toFixed(1)}px`;
    }
  }

  /** Joue une scène : tant qu'elle dure, on ne peut rien cliquer. */
  async scene(f: () => Promise<void>): Promise<void> {
    if (this.occupe) return;
    this.occupe = true; this.jeu.classList.add('occupe');
    try { await f(); } finally { this.occupe = false; this.jeu.classList.remove('occupe'); this.placer(); }
  }

  /** Échap = bouton de retour. */
  echap(): boolean {
    if (this.menu.ouvert) { this.menu.montrer(false); return true; }
    if (this.occupe || this.retour.hidden) return false;
    this.retour.click();
    return true;
  }
}
