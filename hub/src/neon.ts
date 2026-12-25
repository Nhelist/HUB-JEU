// Le néon « RED ROOM » au-dessus de la porte : sept lettres de verre, sales, dont certaines meurent.
import * as THREE from 'three';
import { tache, v, type P3 } from './cuisson';
import { son } from './son';

/** Humeur de chaque lettre : luminosité quand elle tient, et envie de lâcher. */
const LETTRES = [{ f: 1, r: 0.05 }, { f: 0.94, r: 0.03 }, { f: 1, r: 0.04 }, { f: 0.97, r: 0.03 }, { f: 0.34, r: 0.75 }, { f: 1, r: 0.05 }, { f: 0.86, r: 0.22 }];

export class Neon {
  /** Lumière que l'enseigne jette sur la rue, de 0 à 1. */
  niveau = 1;
  /** Force l'éclairage (0 : éteint), ou null pour la laisser vivre. */
  force: number | null = null;
  readonly groupe = new THREE.Group();
  private readonly etats = LETTRES.map(() => ({ x: 1, but: 1, reste: Math.random() * 2 }));
  private panne = 3;
  private noir = 0;
  private readonly mat: THREE.ShaderMaterial;
  private readonly halos: THREE.SpriteMaterial[] = [];

  constructor(tube: THREE.Mesh, lettres: P3[]) {
    const n = lettres.length, bornes = lettres.slice(1).map((l, i) => (l[0] + lettres[i][0]) / 2);
    tube.geometry.computeVertexNormals();
    this.mat = new THREE.ShaderMaterial({
      uniforms: { etat: { value: new Array<number>(n).fill(1) }, bornes: { value: bornes }, t: { value: 0 } },
      vertexShader: 'varying vec3 p, nn, w; void main() { vec4 q = modelMatrix * vec4(position, 1.0); p = q.xyz; nn = normalize(mat3(modelMatrix) * normal); w = cameraPosition - q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }',
      // le gaz est presque blanc au milieu du tube, rouge au bord ; la crasse et les bouts brûlés l'éteignent par endroits
      fragmentShader: /* glsl */ `uniform float etat[${n}]; uniform float bornes[${n - 1}]; uniform float t; varying vec3 p, nn, w;
        float h(vec3 q) { q = fract(q * 0.3183 + 0.1); q *= 17.0; return fract(q.x * q.y * q.z * (q.x + q.y + q.z)); }
        float b(vec3 q) { vec3 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
        void main() {
          float e = etat[0]; ${bornes.map((_, i) => `if (p.x > bornes[${i}]) e = etat[${i + 1}];`).join(' ')}
          float face = max(dot(normalize(nn), normalize(w)), 0.0), sale = smoothstep(0.42, 0.78, b(p * 38.0) * 0.6 + b(p * 110.0) * 0.4);
          float gaz = 0.86 + 0.14 * sin(p.x * 60.0 + p.y * 45.0 - t * 23.0) * (1.6 - e);
          vec3 c = mix(vec3(1.0, 0.016, 0.008), vec3(2.1, 0.46, 0.26), pow(face, 1.6)) * e * gaz;
          c *= 1.0 - 0.78 * sale; c += vec3(0.016, 0.009, 0.007) * (0.3 + 0.7 * face) * (1.0 - 0.6 * sale);
          gl_FragColor = vec4(c, 1.0); }`,
    });
    tube.material = this.mat; this.groupe.add(tube);
    const map = tache();
    for (const [x, y, z] of lettres) {
      const m = new THREE.SpriteMaterial({ map, color: 0xff2008, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }), s = new THREE.Sprite(m);
      s.position.copy(v(x, y - 0.03, z)); s.scale.setScalar(0.85); this.groupe.add(s); this.halos.push(m);
    }
  }

  animer(t: number, dt: number): void {
    // de temps en temps, tout le transformateur saute
    this.panne -= dt;
    if (this.panne < 0) { this.panne = 2.5 + Math.random() * 7; this.noir = 0.12 + Math.random() * (Math.random() < 0.25 ? 1.1 : 0.3); if (this.groupe.visible) son.neon(); }
    this.noir = Math.max(0, this.noir - dt);
    const coupe = this.noir > 0 ? (Math.sin(t * 61) > 0.55 ? 0.6 : 0.03) : 1;
    let somme = 0;
    this.etats.forEach((e, i) => {
      const { f, r } = LETTRES[i];
      if ((e.reste -= dt) < 0) { const lache = Math.random() < r; e.but = lache ? Math.random() * 0.12 : f; e.reste = lache ? 0.04 + Math.random() * (i === 4 ? 1.6 : 0.35) : 0.08 + Math.random() * (i === 4 ? 0.35 : 2.4); }
      e.x += (e.but - e.x) * (1 - Math.exp(-dt * 38));
      const x = this.force === null ? e.x * coupe * (0.95 + 0.05 * Math.sin(t * 97 + i)) : this.force * f;
      (this.mat.uniforms['etat'].value as number[])[i] = x; this.halos[i].opacity = 0.30 * x; somme += x;
    });
    this.mat.uniforms['t'].value = t; this.niveau = somme / 6.1;
  }
}
