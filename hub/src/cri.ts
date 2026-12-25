// Quand on perd seul contre le croupier : ce qui vivait derrière l'écran en sort. Les images viennent de scene/cri.py.
import { reglages } from './reglages';
import { son } from './son';

const IMAGES = ['cri/0.webp', 'cri/1.webp', 'cri/2.webp'];
let pretes: Promise<ImageBitmap[]> | null = null;
/** À appeler dès que la partie commence, pour que rien ne se charge au mauvais moment. */
export function preparerCri(): void {
  pretes ??= Promise.all(IMAGES.map(async src => { const r = await fetch(src); if (!r.ok) throw new Error(`${src} : ${r.status}`); return createImageBitmap(await r.blob()); }));
  pretes.catch(() => { pretes = null; });
}
const attendre = (ms: number): Promise<void> => new Promise(ok => { setTimeout(ok, ms); });

/** Le noir, un silence, puis la gueule. Finit dans le noir : à l'appelant de rallumer. */
export async function crier(): Promise<void> {
  if (!reglages.sursauts) { son.rire(); return; }
  preparerCri();
  const images = await Promise.race([pretes!.catch(() => null), attendre(2500).then(() => null)]);
  if (!images) { son.rire(); return; }
  const toile = document.createElement('canvas'), c = toile.getContext('2d')!;
  toile.id = 'cri'; toile.setAttribute('aria-hidden', 'true'); document.body.append(toile);
  const l = toile.width = Math.min(1280, innerWidth), h = toile.height = Math.round(l * innerHeight / innerWidth);
  c.fillStyle = '#000'; c.fillRect(0, 0, l, h);
  son.silence(); await attendre(900 + Math.random() * 1300);          // on croit que c'est fini
  son.souffleProche(); await attendre(620);
  son.cri();
  const DUREE = 1450, debut = performance.now(), cote = Math.min(Math.max(l, h * 0.8), h * 1.5);
  await new Promise<void>(fin => {
    const image = (ms: number): void => {
      const k = Math.min(1, Math.max(0, ms - debut) / DUREE), jaillit = 1 - (1 - Math.min(1, k / 0.13)) ** 3, bouge = reglages.secousses ? 1 : 0.25;
      const e = cote * (0.35 + 0.85 * jaillit + 1.35 * k * k), tremble = (0.010 + 0.030 * k) * cote * bouge;
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.fillStyle = '#000'; c.fillRect(0, 0, l, h);
      const n = k < 0.05 ? 0 : k < 0.11 ? 1 : Math.random() < 0.10 ? 1 : 2, x = l / 2 + (Math.random() - 0.5) * 2 * tremble, y = h * (0.52 - 0.10 * k) + (Math.random() - 0.5) * 2 * tremble;
      const poser = (dx: number, dy: number, s: number): void => { c.setTransform(1, 0, 0, 1, x + dx, y + dy); c.rotate((Math.random() - 0.5) * 0.10 * bouge); c.drawImage(images[n], -e * s / 2, -e * s * 0.50, e * s, e * s); };
      poser(0, 0, 1);
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.35; poser(tremble * 1.6, 0, 1.04);     // l'image se dédouble
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'multiply'; c.globalAlpha = 0.25 + 0.55 * k; c.fillStyle = '#d01808'; c.fillRect(0, 0, l, h);
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 0.22; c.fillStyle = '#000'; for (let j = 0; j < h; j += 4) c.fillRect(0, j, l, 1.6);
      if (k < 1) requestAnimationFrame(image); else fin();
    };
    requestAnimationFrame(image);
  });
  c.globalAlpha = 1; c.fillStyle = '#000'; c.fillRect(0, 0, l, h);
  son.acouphene(); await attendre(1500); son.reprise(); toile.remove();
}
