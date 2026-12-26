// Le filtre « vieille vidéo » : gros pixels, halo sale, couleurs réduites et tramées, lignes de vieil écran. Il cache le côté lisse de la 3D.
// Le même sert aux décors et à l'image derrière l'écran des règles.
import * as THREE from 'three';

const SORTIE = /* glsl */ `uniform sampler2D image; uniform float t, noir, filtre, malaise; uniform vec2 taille; varying vec2 u;
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float trame2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float trame(vec2 a) { return trame2(a * 0.25) / 16.0 + trame2(a * 0.5) / 4.0 + trame2(a); }
void main() {
  // sur un téléphone tenu droit, des pixels plus fins : l'image est étroite, les noms des jeux deviendraient illisibles
  float lignes = mix(taille.y, min(taille.y, LIGNES * clamp(0.9 * taille.y / taille.x, 1.0, 1.8)), filtre); vec2 grille = vec2(floor(lignes * taille.x / taille.y), lignes);
  vec2 pix = floor(u * grille), p = (pix + 0.5) / grille;
  // l'image respire, comme si on avait de la fièvre
  p += malaise * 0.0016 * vec2(sin(p.y * 7.0 + t * 0.7), cos(p.x * 6.0 + t * 0.53)); p = 0.5 + (p - 0.5) * (1.0 - malaise * 0.006 * (1.0 + sin(t * 0.9)));
  p.x += filtre * (h(vec2(pix.y, floor(t * 12.0))) - 0.5) * 0.0007;
  vec2 d = p - 0.5; float r = dot(d, d); vec2 k = d * r * 0.006 + vec2(0.0007, 0.0) * filtre;
  // chaque gros pixel fait la moyenne de ce qu'il couvre : sans ça, les bords fins scintillent dès que la caméra bouge
  vec3 c = vec3(0.0); vec2 e = 0.25 / grille;
  for (int i = 0; i < 4; i++) { vec2 q = p + e * vec2(i < 2 ? -1.0 : 1.0, i == 0 || i == 2 ? -1.0 : 1.0); c += vec3(texture2D(image, q + k).r, texture2D(image, q).g, texture2D(image, q - k).b) * 0.25; }
  vec3 halo = vec3(0.0);
  for (int i = 0; i < 12; i++) { float a = float(i) * 2.39996, q = sqrt(float(i) + 0.5) * 0.0065; halo += max(texture2D(image, p + vec2(cos(a) * taille.y / taille.x, sin(a)) * q).rgb - 0.10, 0.0); }
  c += halo / 12.0 * 0.45 * filtre;
  c = c * 1.25 / (1.0 + c * 0.35);
  float coeur = pow(max(sin(t * 5.6), 0.0), 12.0) + 0.6 * pow(max(sin(t * 5.6 - 1.1), 0.0), 12.0);
  c *= mix(1.0, 0.22 - 0.10 * malaise, smoothstep(0.12 - 0.05 * malaise, 0.52 - 0.08 * malaise * (0.6 + 0.4 * coeur), r));
  // les ombres tournent au rouge sale, les couleurs saines s'en vont
  float gris = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(c, vec3(gris) * vec3(1.10, 0.98, 0.80), 0.16 * malaise); c += malaise * vec3(0.0060, 0.0004, 0.0) * smoothstep(0.10, 0.0, gris) * (0.7 + 0.5 * coeur);
  c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))) * vec3(1.03, 1.0, 0.88), 0.14 * filtre);
  c += (h(pix + floor(t * 18.0) * 37.0) - 0.5) * filtre * (0.040 + 0.045 * (1.0 - c.g));
  c = mix(c, floor(c * NIVEAUX + trame(pix)) / NIVEAUX, filtre);
  c *= 1.0 - filtre * 0.10 * step(0.5, fract(u.y * grille.y * 0.5));
  gl_FragColor = vec4(c * (1.0 - noir), 1.0);
}`;

export function ecranFiltre(image: THREE.Texture): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false,
    uniforms: { image: { value: image }, t: { value: 0 }, noir: { value: 0 }, filtre: { value: 1 }, malaise: { value: 0 }, taille: { value: new THREE.Vector2() } },
    vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: SORTIE, defines: { LIGNES: '450.0', NIVEAUX: '26.0' },
  }));
  m.frustumCulled = false;
  return m;
}
