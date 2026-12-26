// Les petits boutons à droite de la table : ce qu'on fait sans parler. Quand on est éliminé, ils servent à déranger les autres.
import { GESTES, type Demande, type Geste } from '../multi/salon';

const NOMS: Record<Geste, string> = { poing: 'Taper du poing', doigt: 'Montrer du doigt', rire: 'Rire', oui: 'Dire oui de la tête', non: 'Dire non de la tête' };
const DESSINS: Record<Geste | 'lampe' | 'souffle', string> = {
  poing: 'M7 13.5V9.6c0-1.5 2.3-1.5 2.4 0V8.4c0-1.6 2.5-1.6 2.6 0v.3c.1-1.5 2.4-1.4 2.5.1v1c.2-1.3 2.4-1.2 2.4.3v4.2c0 2.6-1.8 4.4-4.4 4.4h-1.4C8.7 18.7 7 16.7 7 13.5zM7 12.4c-1.8 0-2.2 2.3-.4 2.8M4 21.5l2-1.5M12 22.5v-1.8M20 21.5l-2-1.5',
  doigt: 'M3 9.3h11.5c1.7 0 1.7 2.5 0 2.5H11M11 11.8c1.9.2 1.8 2.4.1 2.5M10.8 14.3c1.7.2 1.5 2.3-.1 2.4H7.4C5 16.7 4.3 15.5 3 15.4M18 10.5h3.5',
  rire: 'M12 3.5a8.5 8.5 0 1 0 .1 0M7.5 9.8l2.5-1M16.5 9.8l-2.5-1M7.2 13c.6 5.7 9 5.7 9.6 0zM10 13v1.5M12 13v1.7M14 13v1.5',
  oui: 'M12 3v17M7.5 15.5 12 20l4.5-4.5M8.8 6.2 12 3l3.2 3.2',
  non: 'M3 12h18M7.5 7.5 3 12l4.5 4.5M16.5 7.5 21 12l-4.5 4.5',
  lampe: 'M12 2v4M6.5 13c0-7.5 11-7.5 11 0zM10 13c0 2.7 4 2.7 4 0M4 17l2-1.2M20 17l-2-1.2M12 21v-2.2',
  souffle: 'M3 9h10c3 0 3-4.5.3-4.5-1.3 0-2 .8-2 1.8M3 13h15c3.5 0 3.5 5-.2 5-1.4 0-2.2-.9-2.2-2M3 17h7',
};
const dessin = (nom: keyof typeof DESSINS): string => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${DESSINS[nom]}"/></svg>`;

export class Humeurs {
  private readonly boite = document.createElement('div');
  private mort = false; private cibles: { s: number; nom: string }[] = [];
  private libre = 0; private readonly minuteurs: number[] = [];

  constructor(parent: HTMLElement, private readonly envoyer: (d: Demande) => void) {
    this.boite.id = 'humeurs'; this.boite.hidden = true; this.boite.setAttribute('role', 'toolbar'); parent.append(this.boite);
    for (const nom of ['pointerdown'] as const) this.boite.addEventListener(nom, e => e.stopPropagation());
    addEventListener('keydown', e => { const b = !this.boite.hidden && !e.ctrlKey && !e.metaKey && !e.altKey && /^[1-5]$/.test(e.key) ? this.boite.querySelectorAll('button')[Number(e.key) - 1] : null; b?.click(); });
  }
  /** `cibles` : ceux qu'on peut montrer du doigt, ou à qui on peut souffler dans la nuque. */
  montrer(mort: boolean, cibles: { s: number; nom: string }[]): void {
    const change = mort !== this.mort || this.boite.hidden || cibles.length !== this.cibles.length; this.mort = mort; this.cibles = cibles;
    if (change) this.dresser();
    this.boite.hidden = !cibles.length;
  }
  cacher(): void { this.boite.hidden = true; }

  private bouton(contenu: string, nom: string, action: () => void): HTMLButtonElement {
    const b = document.createElement('button'); b.type = 'button'; b.innerHTML = contenu; b.setAttribute('aria-label', nom); b.title = nom; b.onclick = action; return b;
  }
  private dresser(): void {
    this.boite.setAttribute('aria-label', this.mort ? 'Hanter la table' : 'Réactions'); this.boite.classList.toggle('mort', this.mort);
    this.boite.replaceChildren(...(this.mort
      ? [this.bouton(dessin('lampe'), 'Faire vaciller la lampe', () => this.dire({ t: 'hante', h: 'lampe' })), this.bouton(dessin('souffle'), 'Souffler dans une nuque', () => this.viser(sur => this.dire({ t: 'hante', h: 'souffle', sur })))]
      : GESTES.map(g => this.bouton(dessin(g), NOMS[g], () => (g === 'doigt' ? this.viser(sur => this.dire({ t: 'geste', g, sur })) : this.dire({ t: 'geste', g }))))));
    this.reposer();
  }
  /** À qui ? S'il n'y a qu'une personne, on ne demande pas. */
  private viser(f: (s: number) => void): void {
    if (this.cibles.length === 1) { f(this.cibles[0].s); return; }
    const l = this.cibles.map(({ s, nom }) => { const b = this.bouton('', nom, () => { this.dresser(); f(s); }); b.textContent = nom; b.className = 'nom'; return b; }), non = this.bouton('×', 'Annuler', () => this.dresser()); non.className = 'nom';
    this.boite.replaceChildren(...l, non); l[0].focus({ preventScroll: true });
  }
  /** Le même rythme que la room : elle ignore ce qui va plus vite. */
  private dire(d: Demande): void { this.envoyer(d); this.libre = performance.now() + (this.mort ? 6200 : 1500); this.reposer(); }
  private reposer(): void {
    for (const m of this.minuteurs.splice(0)) clearTimeout(m);
    const reste = this.libre - performance.now(), l = [...this.boite.querySelectorAll('button')]; for (const b of l) b.disabled = reste > 0;
    if (reste > 0) this.minuteurs.push(window.setTimeout(() => { for (const b of l) b.disabled = false; }, reste));
  }
}
