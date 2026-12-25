// Les zones tracées à la craie sur le feutre de Chevrotine : à qui sont les dents et les objets, et où se pose le fusil.
import * as THREE from 'three';
import { LUMIERE } from '../cuisson';

/** Rouge : la craie. Vert : le feutre brossé, sans taches. Bleu : à qui est la zone. */
export interface Pinceau {
  /** Place le repère devant un siège : x vers sa droite, y depuis le milieu de la table. */
  devant(angle: number, siege: number): void;
  /** Un cadre arrondi, donné par son centre et sa taille. */
  cadre(x: number, y: number, l: number, h: number): void;
  rond(r: number): void;
  /** Une surface brossée, aux bords doux. */
  fond(x: number, y: number, l: number, h: number, r?: number): void;
}

const FRAGMENT = /* glsl */ `
varying vec2 vUv; varying vec3 vPos; ${LUMIERE}
uniform sampler2D zones; uniform float demi, actif;
float grain(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1, 0), vec2(127.1, 311.7)), dot(i + vec2(0, 1), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)))) * 43758.5); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
void main() {
  vec3 c = lumiere(vUv), z = texture2D(zones, vPos.xz * vec2(1.0, -1.0) / (2.0 * demi) + 0.5).rgb;
  float jour = max(c.r, c.g) / 0.060, use = 0.55 * grain(vPos.xz * 34.0) + 0.45 * grain(vPos.xz * 150.0), tour = 1.0 - smoothstep(0.04, 0.08, abs(z.b - actif));
  c = mix(c, vec3(0.050, 0.060, 0.034) * jour, z.g * 0.80);
  c = mix(c, vec3(0.34, 0.30, 0.20) * jour, z.r * smoothstep(0.24, 0.62, use) * (0.50 + 0.36 * tour));
  c *= 1.0 + 0.35 * tour * z.g;
  gl_FragColor = vec4(c, 1.0);
}`;

export class Zones {
  private readonly toile = document.createElement('canvas');
  private readonly texture: THREE.CanvasTexture;
  private readonly actif = { value: -1 };

  /** `demi` : demi-largeur couverte autour du milieu de la table. */
  constructor(mat: THREE.ShaderMaterial, private readonly demi: number, reduit: boolean) {
    this.toile.width = this.toile.height = reduit ? 1024 : 2048;
    this.texture = new THREE.CanvasTexture(this.toile); this.texture.anisotropy = 8;
    mat.fragmentShader = FRAGMENT; Object.assign(mat.uniforms, { zones: { value: this.texture }, demi: { value: demi }, actif: this.actif }); mat.needsUpdate = true;
  }

  tracer(dessin: (p: Pinceau) => void): void {
    const c = this.toile.getContext('2d')!, t = this.toile.width, k = t / (2 * this.demi); let bleu = 0;
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; c.fillRect(0, 0, t, t); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    const forme = (x: number, y: number, l: number, h: number, r: number): void => { c.beginPath(); c.roundRect(x - l / 2, y - h / 2, l, h, r); };
    // la craie repasse deux fois, jamais tout à fait au même endroit
    const craie = (f: (e: number) => void): void => { c.strokeStyle = 'rgb(150, 0, 0)'; c.lineWidth = 0.0052; for (const e of [0, 0.0016]) { f(e); c.stroke(); } };
    dessin({
      devant: (angle, siege) => { const a = angle * Math.PI / 180; c.setTransform(-Math.cos(a) * k, -Math.sin(a) * k, Math.sin(a) * k, -Math.cos(a) * k, t / 2, t / 2); bleu = this.teinte(siege); },
      cadre: (x, y, l, h) => craie(e => forme(x + e, y - e, l + e, h - e, 0.010)),
      rond: r => craie(e => { c.beginPath(); c.arc(e, 0, r - e, 0, 7); }),
      fond: (x, y, l, h, r = 0.03) => { for (let i = 0; i < 5; i++) { const m = 0.012 * (i - 2); c.fillStyle = `rgb(0, 51, ${i ? 0 : bleu})`; forme(x, y, l - m, h - m, Math.max(0.004, r - m / 2)); c.fill(); } },
    });
    this.texture.needsUpdate = true;
  }
  private teinte(siege: number): number { return 50 * (siege + 1); }
  /** La zone de celui qui joue ressort un peu. */
  eclairer(siege: number | null): void { this.actif.value = siege === null ? -1 : this.teinte(siege) / 255; }
}
