// Écrans dessinés dans le décor : la télé de la cave et l'afficheur du digicode.
import { CanvasTexture, SRGBColorSpace } from 'three';
import { places, type Room } from './room';

const POLICE = '"Special Elite", "Courier New", monospace';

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

  room(room: Room, moi: string): void {
    this.effacer();
    const { l, h } = this, m = l * 0.09;
    this.ligne('ROOM', m, h * 0.17, h * 0.1);
    this.ligne(room.code, l - m, h * 0.18, h * 0.21, '#d6f0b4', 'right');
    this.c.fillStyle = '#4c6e3a'; this.c.fillRect(m, h * 0.3, l - 2 * m, 3);
    for (let i = 0; i < places; i++) {
      const j = room.joueurs[i], y = h * (0.41 + i * 0.145);
      this.ligne(`${i + 1}`, m, y, h * 0.085, '#5f8a48');
      if (!j) { this.ligne('chaise vide', m + l * 0.09, y, h * 0.085, '#48693a'); continue; }
      const note = j.simule ? ' (exemple)' : j.nom === moi ? ' (toi)' : '';
      this.ligne(j.nom + note, m + l * 0.09, y, h * 0.095, '#c4e6a4', 'left', l - 2 * m - l * 0.09);
    }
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

  eteindre(): void { this.effacer(); }
}
