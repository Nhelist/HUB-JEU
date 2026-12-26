// Les petits dessins verts communs à la télé des règles et aux écrans des portes.
const VIF = '#d6f0b4', MOYEN = '#a9d68a', SOMBRE = '#4c6e3a', SANG = '#e2573a';

/** Une bestiole vue de dessus, la tête en haut : `sorte` suit l'ordre de BETES. */
export const bete = (c: CanvasRenderingContext2D, x: number, y: number, t: number, sorte: number, coul = VIF): void => {
  c.save(); c.translate(x, y); c.scale(t / 40, t / 40); c.fillStyle = c.strokeStyle = coul; c.lineWidth = 3; c.lineCap = 'round';
  const oeuf = (cx: number, cy: number, a: number, b: number): void => { c.beginPath(); c.ellipse(cx, cy, a, b, 0, 0, 7); c.fill(); }, trait = (...p: number[]): void => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };
  if (sorte === 1) { oeuf(0, 6, 11, 15); oeuf(0, -13, 7, 10); oeuf(-7, -11, 4, 4); oeuf(7, -11, 4, 4); c.beginPath(); c.moveTo(0, 20); c.bezierCurveTo(4, 32, -14, 28, -10, 40); c.stroke(); }
  else if (sorte === 5) { oeuf(0, 0, 6, 12); c.beginPath(); c.moveTo(0, -4); c.quadraticCurveTo(-18, -22, -38, -6); c.quadraticCurveTo(-28, -4, -26, 8); c.quadraticCurveTo(-16, 0, -12, 10); c.lineTo(0, 4); c.lineTo(12, 10); c.quadraticCurveTo(16, 0, 26, 8); c.quadraticCurveTo(28, -4, 38, -6); c.quadraticCurveTo(18, -22, 0, -4); c.fill(); trait(-4, -10, -6, -18); trait(4, -10, 6, -18); }
  else {
    const n = sorte === 3 || sorte === 4 ? 4 : 3; for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const a = -12 + i * 24 / (n - 1), l = sorte === 3 ? 27 : 20; trait(0, a * 0.6, s * l * 0.6, a * 1.1 - 4, s * l, a * 1.7 + 2); }
    if (sorte === 0) { oeuf(0, 5, 10, 18); oeuf(0, -14, 8, 6); trait(-3, -18, -12, -34); trait(3, -18, 12, -34); }
    if (sorte === 2) { oeuf(0, 4, 8, 14); oeuf(0, -14, 9, 7); c.globalAlpha = 0.6; oeuf(-14, 12, 7, 17); oeuf(14, 12, 7, 17); }
    if (sorte === 3) { oeuf(0, 8, 12, 14); oeuf(0, -9, 8, 8); }
    if (sorte === 4) { oeuf(0, 0, 8, 15); for (const s of [-1, 1]) { trait(0, -12, s * 14, -20, s * 11, -32); oeuf(s * 11, -33, 5, 6); } c.lineWidth = 5; c.beginPath(); c.moveTo(0, 14); c.bezierCurveTo(2, 34, 24, 34, 20, 16); c.stroke(); oeuf(19, 13, 4, 5); }
  }
  c.restore();
};
/** Un barillet vu de face : `tirs` chambres déjà passées. */
export const barillet = (c: CanvasRenderingContext2D, x: number, y: number, r: number, tirs: number, balle: boolean): void => {
  c.strokeStyle = MOYEN; c.lineWidth = 5; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke();
  for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + i * Math.PI / 3; c.beginPath(); c.arc(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.22, 0, 7); c.fillStyle = balle && i === tirs - 1 ? SANG : VIF; c.strokeStyle = i < tirs ? c.fillStyle : SOMBRE; if (i < tirs) c.fill(); else { c.lineWidth = 3; c.stroke(); } }
};
