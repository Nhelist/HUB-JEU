// Les vieux écrans au-dessus des portes : chacun montre le jeu qui se cache derrière, dessiné à la main, image par image.
import { CanvasTexture, SRGBColorSpace } from 'three';

const L = 416, H = 176, CX = 84;
const CLAIR = '#c3dcaa', MOYEN = '#9cc080', SOMBRE = '#060c06';
type Dessin = (c: CanvasRenderingContext2D, t: number) => void;

/** Une goutte gonfle, tombe, et laisse un rond. */
const goutte: Dessin = (c, t) => {
  const k = (t * 0.32) % 1, chute = Math.max(0, k - 0.6) / 0.25, r = 13 + 13 * Math.min(1, k / 0.6), y = 72 + (chute < 1 ? chute * chute * 66 : 0);
  if (chute < 1) { c.beginPath(); c.arc(CX, y, r, -0.5, Math.PI + 0.5); c.quadraticCurveTo(CX - 5, y - r * 1.2, CX, y - r * 2.1); c.quadraticCurveTo(CX + 5, y - r * 1.2, CX + r * 0.88, y - r * 0.48); c.fill(); }
  c.lineWidth = 4; c.beginPath(); c.ellipse(CX, 146, 30, 5, 0, 0, 7); c.stroke();
  if (chute >= 1) { const o = (k - 0.85) / 0.15; c.globalAlpha = 1 - o; c.beginPath(); c.ellipse(CX, 146, 30 + 26 * o, 5 + 5 * o, 0, 0, 7); c.stroke(); c.globalAlpha = 1; }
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
/** Le seau remonte, et redescend. */
const seau: Dessin = (c, t) => {
  const y = 66 + 26 * Math.sin(t * 0.7), a = Math.sin(t * 1.4) * 0.06;
  c.lineWidth = 4;
  for (let m = 8; m < y - 6; m += 15) { c.beginPath(); c.ellipse(CX, m, m % 2 ? 3 : 5, 8, 0, 0, 7); c.stroke(); }
  c.save(); c.translate(CX, y); c.rotate(a);
  c.beginPath(); c.arc(0, 26, 25, Math.PI, 0); c.stroke();
  c.beginPath(); c.moveTo(-31, 26); c.lineTo(31, 26); c.lineTo(23, 66); c.lineTo(-23, 66); c.closePath(); c.fill();
  c.fillStyle = SOMBRE; c.fillRect(-27, 36, 54, 4); c.restore();
};

const JEUX: [Dessin, string[]][] = [[goutte, ['La', 'Saignée']], [main, ['Cinq', 'Doigts']], [cartouches, ['Chevrotine']], [seau, ['Le', 'Puits']]];

export class Enseigne {
  readonly texture: CanvasTexture;
  private readonly c: CanvasRenderingContext2D;
  private image = -1;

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
    dessin(c, n / 8 + this.jeu * 3);
    c.fillStyle = CLAIR; c.textAlign = 'center'; c.textBaseline = 'middle';
    const seul = mots.length === 1;
    c.font = `${seul ? 56 : 68}px "Special Elite", "Courier New", monospace`;
    mots.forEach((m, i) => c.fillText(m, 273, seul ? 94 : 56 + i * 70, 262));
    this.texture.needsUpdate = true;
  }
}
