// Le chat de la cave : un petit écran vert, en bas à droite. Il ne s'ouvre qu'à table, dans la salle des quatre portes.
import { machineAEcrire } from './clavier';
import { son } from './son';

const GARDES = 60;

export class Chat {
  private readonly boite = document.createElement('section');
  private readonly lignes = document.createElement('ol');
  private readonly forme = document.createElement('form');
  private readonly champ = document.createElement('input');
  private readonly onglet = document.createElement('button');
  private manques = 0;

  constructor(parent: HTMLElement, envoyer: (texte: string) => void) {
    this.boite.id = 'chat'; this.boite.hidden = true; this.boite.setAttribute('aria-label', 'Chat de la room');
    this.lignes.setAttribute('role', 'log'); this.lignes.tabIndex = 0;
    const c = this.champ, b = document.createElement('button');
    c.maxLength = 200; c.placeholder = 'Écrire…'; c.autocomplete = 'off'; c.setAttribute('aria-label', 'Ton message'); c.enterKeyHint = 'send';
    b.textContent = 'Dire'; this.forme.append(c, b);
    this.onglet.type = 'button'; this.onglet.className = 'onglet'; this.onglet.setAttribute('aria-expanded', 'true');
    this.onglet.onclick = () => this.ouvrir(this.boite.classList.contains('ferme'));
    this.forme.onsubmit = e => { e.preventDefault(); const t = c.value.trim(); if (!t) return; envoyer(t); c.value = ''; };
    this.boite.append(this.onglet, this.lignes, this.forme); parent.append(this.boite); machineAEcrire(c);
    for (const nom of ['pointerdown', 'keydown'] as const) this.boite.addEventListener(nom, e => { if (!(e instanceof KeyboardEvent && e.key === 'Escape')) e.stopPropagation(); else c.blur(); });
    this.ouvrir(innerWidth > innerHeight);                        // sur un téléphone, il commence replié
  }

  private ouvrir(oui: boolean): void {
    this.boite.classList.toggle('ferme', !oui); this.onglet.setAttribute('aria-expanded', String(oui));
    if (oui) { this.manques = 0; this.lignes.scrollTop = this.lignes.scrollHeight; }
    this.titrer();
  }
  private titrer(): void { this.onglet.textContent = this.manques ? `Chat (${this.manques})` : 'Chat'; }

  montrer(oui: boolean): void { this.boite.hidden = !oui; if (oui) this.lignes.scrollTop = this.lignes.scrollHeight; else this.champ.blur(); }
  vider(): void { this.lignes.replaceChildren(); this.manques = 0; this.titrer(); }
  /** `nom` vide : ce n'est pas un joueur qui parle, c'est la cave. */
  ajouter(nom: string, texte: string, moi = false): void {
    const l = document.createElement('li'), bas = this.lignes.scrollHeight - this.lignes.scrollTop - this.lignes.clientHeight < 30;
    if (nom) { const b = document.createElement('b'); b.textContent = nom; l.append(b, ` ${texte}`); } else { l.className = 'cave'; l.textContent = texte; }
    this.lignes.append(l);
    while (this.lignes.childElementCount > GARDES) this.lignes.firstElementChild!.remove();
    if (bas || moi) this.lignes.scrollTop = this.lignes.scrollHeight;
    if (nom && !moi) { if (!this.boite.hidden) son.touche(); if (this.boite.hidden || this.boite.classList.contains('ferme')) { this.manques++; this.titrer(); } }
  }
}
