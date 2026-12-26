// Écrans dessinés dans le décor : la télé de la cave et l'afficheur du digicode.
import { CanvasTexture, SRGBColorSpace } from 'three';
import { PLACES, type Assis } from './multi/salon';

const POLICE = '"Special Elite", "Courier New", monospace';

const POINTS: Record<number, [number, number][]> = {
  2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};
/** Points d'un dé, centrés en (x, y). Le 1 est un œil : il compte pour toutes les faces. */
export function dessinerPoints(c: CanvasRenderingContext2D, x: number, y: number, t: number, face: number, encre: string): void {
  c.fillStyle = encre;
  if (face === 1) {
    c.beginPath(); c.moveTo(x - t * 0.34, y); c.quadraticCurveTo(x, y - t * 0.34, x + t * 0.34, y); c.quadraticCurveTo(x, y + t * 0.34, x - t * 0.34, y); c.arc(x, y, t * 0.065, 0, 7, true); c.fill('evenodd');
    return;
  }
  for (const [a, b] of POINTS[face]) { c.beginPath(); c.arc(x + a * t * 0.25, y + b * t * 0.25, t * 0.085, 0, 7); c.fill(); }
}
export function dessinerDe(c: CanvasRenderingContext2D, x: number, y: number, t: number, face: number, fond: string, encre: string): void {
  c.fillStyle = fond; c.beginPath(); c.roundRect(x - t / 2, y - t / 2, t, t, t * 0.16); c.fill();
  c.shadowBlur = 0; dessinerPoints(c, x, y, t, face, encre);
}

export class Ecran {
  readonly texture: CanvasTexture;
  private readonly c: CanvasRenderingContext2D;

  constructor(private readonly l: number, private readonly h: number) {
    const toile = document.createElement('canvas');
    toile.width = l; toile.height = h;
    this.c = toile.getContext('2d')!;
    this.texture = new CanvasTexture(toile);
    this.texture.colorSpace = SRGBColorSpace;
    this.effacer();
  }

  private effacer(): void {
    this.c.shadowBlur = 0;
    this.c.fillStyle = '#040a04';
    this.c.fillRect(0, 0, this.l, this.h);
    this.texture.needsUpdate = true;
  }

  private ligne(texte: string, x: number, y: number, taille: number, couleur = '#a9d68a', alignement: CanvasTextAlign = 'left', large = this.l): void {
    const c = this.c;
    c.font = `${taille}px ${POLICE}`;
    c.textAlign = alignement; c.textBaseline = 'middle';
    c.fillStyle = couleur; c.shadowColor = '#4f9a35'; c.shadowBlur = taille * 0.35;
    c.fillText(texte, x, y, large);
  }

  /** `intrus` : quelqu'un de plus que ce que l'on voit autour de la table. */
  room(code: string, joueurs: readonly Assis[], moi: number, intrus = false): void {
    this.effacer();
    const { l, h } = this, m = l * 0.09, n = joueurs.length + (intrus ? 1 : 0);
    this.ligne('ROOM', l / 2, h * 0.15, h * 0.12, '#a9d68a', 'center');
    this.ligne(code, l / 2, h * 0.43, h * 0.42, '#d6f0b4', 'center');
    this.c.fillStyle = '#4c6e3a'; this.c.fillRect(m, h * 0.65, l - 2 * m, 3);
    this.ligne(`${n} joueur${n > 1 ? 's' : ''} sur ${PLACES}`, l / 2, h * 0.75, h * 0.115, '#c4e6a4', 'center');
    this.ligne(joueurs.map(j => `${j.place === moi ? 'toi' : j.nom}${j.victoires ? ` ${j.victoires}` : ''}${j.present ? '' : ' (parti ?)'}`).join(', ') + (intrus ? ', lui' : ''), l / 2, h * 0.89, h * 0.08, '#7ea566', 'center', l - 2 * m);
    this.texture.needsUpdate = true;
  }

  /** Le classement de la soirée. */
  rangs(titre: string, rangs: readonly { place: number; nom: string; points: number }[], moi: number): void {
    this.effacer();
    const { l, h } = this, m = l * 0.09;
    this.ligne(titre, l / 2, h * 0.15, h * 0.115, '#a9d68a', 'center', l - 2 * m);
    this.c.fillStyle = '#4c6e3a'; this.c.fillRect(m, h * 0.25, l - 2 * m, 3);
    rangs.forEach(({ place, nom, points }, i) => { const y = h * (0.37 + 0.165 * i), c = i ? '#a9d68a' : '#e6f8cc'; this.ligne(place === moi ? 'Toi' : nom, m, y, h * 0.13, c, 'left', l * 0.62); this.ligne(String(points), l - m, y, h * 0.13, c, 'right'); });
    this.texture.needsUpdate = true;
  }

  chiffres(code: string, couleur = '#e2573a'): void {
    this.effacer();
    const c = this.c;
    for (let i = 0; i < 4; i++) this.ligne(code[i] ?? '_', this.l * (0.2 + i * 0.2), this.h * 0.55, this.h * 0.72, code[i] ? couleur : '#5c2014', 'center');
    c.shadowBlur = 0;
    this.texture.needsUpdate = true;
  }

  /** Les dents qui restent à chacun. */
  vies(lignes: { nom: string; vies: number; max: number }[]): void {
    this.effacer();
    const { l, h } = this;
    lignes.forEach(({ nom, vies, max }, i) => {
      const y = h * (0.17 + i * 0.5);
      this.ligne(nom, l * 0.08, y, h * 0.15, '#a9d68a', 'left', l * 0.84);
      for (let k = 0; k < max; k++) {
        this.c.shadowBlur = k < vies ? 14 : 0;
        this.c.fillStyle = k < vies ? (vies === 1 ? '#e2573a' : '#d6f0b4') : '#20331a';
        this.c.fillRect(l * (0.08 + k * 0.17), y + h * 0.12, l * 0.13, h * 0.16);
      }
    });
    this.texture.needsUpdate = true;
  }

  /** La balance de La Saignée : la cible, ce que coûte la donne, et ce qu'on sait des deux mains. */
  balance(cible: number, enjeu: { lui: number; moi: number }, totaux: { lui: string; moi: string }): void {
    this.effacer();
    const { l, h } = this, m = l * 0.07;
    this.ligne('cible', m, h * 0.15, h * 0.12, '#5f8a48'); this.ligne(`${cible}`, l - m, h * 0.17, h * 0.25, cible === 21 ? '#d6f0b4' : '#e2573a', 'right');
    this.c.shadowBlur = 0; this.c.fillStyle = '#4c6e3a'; this.c.fillRect(m, h * 0.32, l - 2 * m, 3);
    for (const [i, [nom, t, n]] of ([['Lui', totaux.lui, enjeu.lui], ['Toi', totaux.moi, enjeu.moi]] as const).entries()) {
      const y = h * (0.45 + i * 0.32);
      this.ligne(nom, m, y, h * 0.13); this.ligne(t, l - m, y, h * 0.18, '#d6f0b4', 'right');
      this.ligne(n ? `risque ${n} verre${n > 1 ? 's' : ''}` : 'ne risque rien', m, y + h * 0.13, h * 0.085, '#b0452f');
    }
    this.texture.needsUpdate = true;
  }

  /** L'or du Puits : ce qui est à l'abri, et ce que chacun tient encore. */
  puits(titre: string, lignes: { nom: string; sac: number; main: number | null }[]): void {
    this.effacer();
    const { l, h } = this, m = l * 0.07;
    this.ligne(titre, m, h * 0.13, h * 0.12, '#5f8a48', 'left', l - 2 * m);
    lignes.forEach(({ nom, sac, main }, i) => {
      const y = h * (0.38 + i * 0.35);
      this.ligne(nom, m, y, h * 0.14); this.ligne(`${sac}`, l * 0.56, y, h * 0.23, '#d6f0b4', 'right');
      this.ligne(main === null ? 'à l’abri' : `+ ${main}`, l - m, y, h * (main === null ? 0.11 : 0.18), main ? '#e2a53a' : '#5f8a48', 'right', l * 0.36);
    });
    this.texture.needsUpdate = true;
  }

  /** L'annonce en cours de Cinq Doigts, et ce qu'on compte quand on soulève les gobelets. */
  annonce(titre: string, nombre: number | null, face: number, bas: string): void {
    this.effacer();
    const { l, h } = this;
    this.ligne(titre, l * 0.07, h * 0.15, h * 0.13, '#8fc06f', 'left', l * 0.86);
    if (nombre !== null) {
      this.ligne(`${nombre}`, l * 0.36, h * 0.51, h * 0.42, '#d6f0b4', 'right'); this.ligne('×', l * 0.45, h * 0.51, h * 0.22, '#8fc06f', 'center');
      dessinerDe(this.c, l * 0.68, h * 0.50, h * 0.36, face, '#d6f0b4', '#0a1608');
    } else this.ligne('. . .', l * 0.5, h * 0.48, h * 0.3, '#5f8a48', 'center');
    this.ligne(bas, l * 0.07, h * 0.86, h * 0.11, '#8fc06f', 'left', l * 0.86);
    this.texture.needsUpdate = true;
  }

  /** À plusieurs : un titre, puis une ligne par joueur. `reste` et `max` dessinent des barres, `valeur` un nombre. */
  tableau(titre: string, droite: string, lignes: { nom: string; reste?: number; max?: number; valeur?: string; note?: string; actif: boolean; mort: boolean }[]): void {
    this.effacer();
    const { l, h } = this, m = l * 0.06, pas = 0.76 / Math.max(3, lignes.length);
    this.ligne(titre, m, h * 0.11, h * 0.115, '#8fc06f', 'left', l * 0.62); this.ligne(droite, l - m, h * 0.11, h * 0.15, '#d6f0b4', 'right', l * 0.4);
    this.c.shadowBlur = 0; this.c.fillStyle = '#4c6e3a'; this.c.fillRect(m, h * 0.2, l - 2 * m, 3);
    lignes.forEach(({ nom, reste, max, valeur, note, actif, mort }, i) => {
      const y = h * (0.22 + pas * (i + 0.5)), t = h * Math.min(0.15, pas * 0.62);
      if (actif) { this.c.shadowBlur = 0; this.c.fillStyle = '#16260f'; this.c.fillRect(m * 0.4, y - h * pas * 0.44, l - m * 0.8, h * pas * 0.88); }
      this.ligne(nom, m, y, t, mort ? '#3c5530' : actif ? '#f0ffdb' : '#a9d68a', 'left', l * (valeur === undefined ? 0.4 : 0.31));
      if (mort) { this.c.shadowBlur = 0; this.c.fillStyle = '#7c2c1c'; this.c.fillRect(m, y - 2, l * 0.4, 4); return; }
      if (max) for (let k = 0; k < max; k++) { const x = l * 0.5 + k * l * 0.45 / max, on = k < reste!; this.c.shadowBlur = on ? 10 : 0; this.c.shadowColor = '#4f9a35'; this.c.fillStyle = on ? (reste === 1 ? '#e2573a' : '#d6f0b4') : '#20331a'; this.c.fillRect(x, y - t * 0.45, l * 0.45 / max - 5, t * 0.8); }
      if (valeur !== undefined) this.ligne(valeur, l * 0.62, y, t * 1.15, '#d6f0b4', 'right', l * 0.22);
      if (note) this.ligne(note, l - m, y, t * 0.85, '#e2a53a', 'right', l * 0.3);
    });
    this.texture.needsUpdate = true;
  }

  eteindre(): void { this.effacer(); }
}
