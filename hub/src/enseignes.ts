// Les vieux écrans au-dessus des portes : chacun montre le jeu qui se cache derrière, dessiné à la main, image par image.
import { CanvasTexture, SRGBColorSpace } from 'three';
import { barillet, bete } from './dessins';

const L = 416, H = 176, CX = 84;
const CLAIR = '#c3dcaa', MOYEN = '#9cc080', SOMBRE = '#060c06';
type Dessin = (c: CanvasRenderingContext2D, t: number) => void;

/** Une bestiole court sur place, disparaît, et une autre prend sa place. */
const vermine: Dessin = (c, t) => {
  const k = (t * 0.28) % 1, sorte = Math.floor(t * 0.28) % 6, y = k < 0.12 ? 210 - 122 * k / 0.12 : k > 0.9 ? 88 - 160 * (k - 0.9) / 0.1 : 88;
  bete(c, CX + Math.sin(t * 23) * 1.5, y, 62, sorte, MOYEN);
};
/** Une main : de temps en temps, il lui manque un doigt. */
const main: Dessin = (c, t) => {
  const coupe = (t * 0.22) % 1 > 0.45;
  c.lineCap = 'round'; c.lineWidth = 13;
  c.beginPath(); c.roundRect(CX - 30, 84, 60, 60, 18); c.fill();
  const doigts: [number, number, number, number][] = [[-24, 92, -28, 42], [-8, 90, -9, coupe ? 78 : 28], [9, 90, 10, 32], [24, 94, 29, 48], [-24, 122, -52, 94]];
  for (const [a, b, x, y] of doigts) { c.beginPath(); c.moveTo(CX + a, b); c.lineTo(CX + x, y); c.stroke(); }
};
/** Deux cartouches : une pleine, une vide. On ne sait jamais laquelle. */
const cartouches: Dessin = (c, t) => {
  const pleine = Math.floor(t * 0.7) % 2;
  c.lineWidth = 5; c.lineJoin = 'round';
  for (const i of [0, 1]) {
    const x = CX - 44 + i * 50, y = 36 + i * 6;
    c.beginPath(); c.roundRect(x, y, 34, 72, 5); if (i === pleine) c.fill(); else c.stroke();
    c.fillRect(x - 2, y + 78, 38, 18); c.fillRect(x - 6, y + 99, 46, 7);
  }
};
/** Le barillet avance d'une chambre, puis d'une autre. */
const revolver: Dessin = (c, t) => { const n = Math.floor(t * 0.9) % 8; barillet(c, CX, 88, 58, Math.min(6, n), n > 5); };

/** Il arrive que le dessin laisse place à un œil, tourné vers nous. */
function oeil(c: CanvasRenderingContext2D, t: number, [rx, ry]: readonly [number, number], cote: number): void {
  const x = L / 2, y = H / 2, ferme = (t * 0.9) % 1 > 0.90 ? 0.08 : 1, px = x + 34 * Math.max(-1, Math.min(1, rx + cote)), py = y - 12 * ry;
  c.save(); c.beginPath(); c.moveTo(x - 128, y); c.quadraticCurveTo(x, y - 118 * ferme, x + 128, y); c.quadraticCurveTo(x, y + 108 * ferme, x - 128, y); c.fill(); c.clip();
  c.shadowBlur = 0; c.fillStyle = SOMBRE; c.beginPath(); c.arc(px, py, 39, 0, 7); c.fill();
  c.strokeStyle = MOYEN; c.lineWidth = 2; for (let i = 0; i < 18; i++) { const a = i * 0.349; c.beginPath(); c.moveTo(px + 19 * Math.cos(a), py + 19 * Math.sin(a)); c.lineTo(px + 34 * Math.cos(a), py + 34 * Math.sin(a)); c.stroke(); }
  c.lineWidth = 1.5; c.strokeStyle = '#3f6a30'; for (const [a, l] of [[2.7, 70], [3.4, 62], [0.3, 66], [-0.35, 58]]) { c.beginPath(); c.moveTo(x + 126 * Math.cos(a), y + 26 * Math.sin(a)); c.lineTo(x + l * Math.cos(a), y + 34 * Math.sin(a * 1.6)); c.stroke(); }
  c.restore();
}

const JEUX: [Dessin, string[]][] = [[vermine, ['Les', 'Cafards']], [main, ['Cinq', 'Doigts']], [cartouches, ['Chevrotine']], [revolver, ['Le', 'Menteur']]];

export class Enseigne {
  readonly texture: CanvasTexture;
  private readonly c: CanvasRenderingContext2D;
  private image = -1;
  /** Où l'œil regarde, ou null quand l'écran montre son jeu. */
  regard: readonly [number, number] | null = null;

  constructor(private readonly jeu: number) {
    const toile = document.createElement('canvas'); toile.width = L; toile.height = H;
    this.c = toile.getContext('2d')!;
    this.texture = new CanvasTexture(toile); this.texture.colorSpace = SRGBColorSpace;
  }

  /** Huit images par seconde, comme une bande usée. */
  dessiner(t: number): void {
    const n = Math.floor(t * 8);
    if (n === this.image) return;
    this.image = n;
    const c = this.c, [dessin, mots] = JEUX[this.jeu];
    c.shadowBlur = 0; c.fillStyle = SOMBRE; c.fillRect(0, 0, L, H);
    c.shadowColor = '#3f7a2c'; c.shadowBlur = 14; c.fillStyle = c.strokeStyle = MOYEN;
    if (this.regard) { oeil(c, n / 8 + this.jeu * 0.13, this.regard, (1.5 - this.jeu) * 0.35); this.texture.needsUpdate = true; return; }
    dessin(c, n / 8 + this.jeu * 3);
    c.fillStyle = CLAIR; c.textAlign = 'center'; c.textBaseline = 'middle';
    const seul = mots.length === 1;
    c.font = `${seul ? 56 : 68}px "Special Elite", "Courier New", monospace`;
    mots.forEach((m, i) => c.fillText(m, 273, seul ? 94 : 56 + i * 70, 262));
    this.texture.needsUpdate = true;
  }
}
