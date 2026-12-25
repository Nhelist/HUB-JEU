// Les cartes et les bocaux de La Saignée, les mêmes contre le croupier et à plusieurs.
import * as THREE from 'three';
import { SOMMETS, v } from '../cuisson';

/** Largeur, hauteur et épaisseur d'une carte. */
export const LC = 0.112, HC = 0.161, EP = 0.0016;

/** `n` : de 1 à 11, ou 0 pour une carte dont on ne connaît pas la face. */
export function fabriquerCarte(planche: THREE.Texture, matieres: THREE.MeshBasicMaterial[], n: number): THREE.Object3D {
  const face = (k: number): THREE.Mesh => {
    const g = new THREE.PlaneGeometry(LC, HC), uv = g.attributes.uv, x = k % 4, y = Math.floor(k / 4);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i)) / 4, (y + 1 - uv.getY(i)) / 3);
    const m = new THREE.MeshBasicMaterial({ map: planche }); matieres.push(m);
    return new THREE.Mesh(g, m);
  };
  const g = new THREE.Group(), a = face(n), b = face(0);
  a.rotation.x = -Math.PI / 2; a.position.y = EP / 2; b.rotation.set(Math.PI / 2, 0, 0); b.position.y = -EP / 2;
  g.add(a, b);
  return g;
}

export class Bocal {
  readonly g = new THREE.Group();
  readonly matiere: THREE.ShaderMaterial;
  niveau = 1;
  private readonly sang: THREE.Mesh;
  /** Rayon et hauteur du verre. */
  constructor(private readonly taille: [number, number]) {
    const [r, h] = taille;
    this.matiere = new THREE.ShaderMaterial({
      uniforms: { vive: { value: 1 }, haut: { value: h } }, vertexShader: SOMMETS,
      fragmentShader: /* glsl */ `uniform float vive, haut; varying vec3 vPos; varying vec2 vUv;
        void main() { vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos))), oeil = normalize(cameraPosition - vPos); float dessus = step(0.8, n.y);
          float reflet = pow(max(dot(reflect(-oeil, n), normalize(vec3(0.1, 0.7, 0.45))), 0.0), 18.0);
          vec3 c = mix(vec3(0.050, 0.0035, 0.002), vec3(0.17, 0.011, 0.006), dessus) * (0.45 + 0.8 * clamp(vPos.y / haut, 0.0, 1.0));
          gl_FragColor = vec4(c * (0.25 + 0.95 * vive) + reflet * 0.10 * vive, 1.0); }`,
    });
    this.sang = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.94, r * 0.94, 1, 40), this.matiere);
    const verre = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h - 0.01, 40, 1, true), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 n, o; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; o = -p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying vec3 n, o; void main() { float k = abs(dot(normalize(n), normalize(o))); vec3 m = normalize(n); float r = smoothstep(0.90, 0.98, dot(m, normalize(vec3(-0.45, 0.0, 0.9)))) * 0.10; gl_FragColor = vec4(vec3(0.62, 0.72, 0.55) * (0.012 + 0.14 * pow(1.0 - k, 3.0) + r), 1.0); }',
    }));
    verre.position.copy(v(0, 0, 0.010 + h / 2)); verre.renderOrder = 3;
    this.g.add(this.sang, verre); this.niveler(1);
  }
  /** De 0 (vide) à 1 (plein). */
  niveler(niveau: number): void {
    const h = Math.max(0.0008, (this.taille[1] - 0.022) * niveau);
    this.niveau = niveau; this.sang.scale.y = h; this.sang.position.y = 0.012 + h / 2; this.sang.visible = niveau > 0;
  }
}
