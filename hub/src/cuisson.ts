// Charge un décor calculé dans Blender : ses formes, et la lumière enregistrée en images.
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';

export type P3 = [number, number, number];
/** Repère de la scène (z vers le haut) vers celui de three.js (y vers le haut). */
export const v = (x: number, y: number, z: number) => new THREE.Vector3(x, z, -y);
/** Applique une matrice 4 × 4 de la scène à un point, et rend le point dans le repère de three.js. */
export function parMatrice(m: number[][], x: number, y: number, z: number): THREE.Vector3 {
  const l = [x, y, z, 1], w = m.map(r => r.reduce((s, a, k) => s + a * l[k], 0));
  return v(w[0], w[1], w[2]);
}

export const SOMMETS = /* glsl */ `
varying vec2 vUv; varying vec3 vPos;
#ifdef OS
attribute vec4 parts, quels; uniform mat4 os[OS];
#ifdef PEAU
varying float vDoigt, vEntier; varying vec3 vN, vRepos;
#endif
#endif
void main() { vUv = uv; vec4 l = vec4(position, 1.0);
#ifdef OS
  mat4 m = os[int(quels.x)] * parts.x + os[int(quels.y)] * parts.y + os[int(quels.z)] * parts.z + os[int(quels.w)] * parts.w + mat4(1.0) * (1.0 - dot(parts, vec4(1.0))); l = m * l;
#ifdef PEAU
#ifdef TISSU
  vDoigt = 1.0;
#else
  vDoigt = dot(parts, step(0.5, quels));
#endif
  vN = mat3(modelMatrix) * (mat3(m) * normal); vRepos = position;
  vEntier = parts.x * length(os[int(quels.x)][0].xyz) + parts.y * length(os[int(quels.y)][0].xyz) + parts.z * length(os[int(quels.z)][0].xyz) + parts.w * length(os[int(quels.w)][0].xyz);
#endif
#endif
  vec4 p = modelMatrix * l; vPos = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`;
// « carte » : lumière totale (codée pour garder le détail des noirs). « part » : ce qui vient des ampoules, donc ce qui vacille.
export const LUMIERE = /* glsl */ `
uniform sampler2D carte, part; uniform float vive, fond, gain;
#ifdef NEON
uniform sampler2D rouge; uniform float neon;
#endif
vec3 lumiere(vec2 u) { vec3 c = pow(texture2D(carte, u).rgb, vec3(3.2)); vec3 s = texture2D(part, u).rgb;
#ifdef NEON
  vec3 r = min(texture2D(rouge, u).rgb, 1.0 - s); return c * (s * vive + r * neon + (1.0 - s - r) * fond) * gain;
#else
  return c * (s * vive + (1.0 - s) * fond) * gain;
#endif
}`;

export async function image(nom: string, retourner = false, echelle = 1): Promise<THREE.Texture> {
  const rep = await fetch(nom);
  if (!rep.ok) throw new Error(`image introuvable : ${nom}`);
  let bmp = await createImageBitmap(await rep.blob(), { imageOrientation: retourner ? 'flipY' : 'none', colorSpaceConversion: 'none' });
  if (echelle < 1) {
    const petit = await createImageBitmap(bmp, { resizeWidth: Math.round(bmp.width * echelle), resizeHeight: Math.round(bmp.height * echelle), resizeQuality: 'medium' });
    bmp.close(); bmp = petit;
  }
  const t = new THREE.Texture(bmp);
  t.flipY = false; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export interface Decor<Plan> { plan: Plan; objets: Record<string, THREE.Mesh>; mats: Record<string, THREE.ShaderMaterial> }
const ACIER = ['revolver', 'barillet'];
export interface Options { reduit: boolean; gain: (groupe: string) => number; retournes?: string[]; /** Groupes éclairés aussi par le néon de la rue. */ neons?: string[]; avance: (part: number) => void }

async function formes(nom: string): Promise<GLTF> {
  const { glb } = await fetch(`${nom}/formes.json`).then(r => r.json() as Promise<{ glb: string }>);
  return new GLTFLoader().parseAsync(Uint8Array.from(atob(glb), c => c.charCodeAt(0)).buffer, '');
}

export async function chargerDecor<Plan>(nom: string, groupes: string[], o: Options): Promise<Decor<Plan>> {
  const total = groupes.length * 2 + (o.neons?.length ?? 0) + 2;
  let faits = 0;
  const suivre = async <T>(p: Promise<T>): Promise<T> => { const r = await p; o.avance(++faits / total); return r; };
  const mats: Record<string, THREE.ShaderMaterial> = {}, objets: Record<string, THREE.Mesh> = {};
  const [plan, gltf] = await Promise.all([
    suivre(fetch(`${nom}/${nom}.json`).then(r => r.json() as Promise<Plan>)),
    suivre(formes(nom)),
    ...groupes.map(async g => {
      const r = o.retournes?.includes(g) ?? false;
      const neon = o.neons?.includes(g) ?? false;
      const [carte, part, rouge] = await Promise.all([suivre(image(`${nom}/${g}.webp`, r, o.reduit ? 0.5 : 1)), suivre(image(`${nom}/${g}_v.webp`, r)), neon ? suivre(image(`${nom}/${g}_n.webp`, r)) : null]);
      mats[g] = new THREE.ShaderMaterial({
        defines: { ...(neon ? { NEON: '' } : {}), ...(ACIER.includes(g) ? { ACIER: '' } : {}) },
        uniforms: { ...(neon ? { rouge: { value: rouge }, neon: { value: 1 } } : {}), carte: { value: carte }, part: { value: part }, vive: { value: 1 }, fond: { value: 1 }, gain: { value: o.gain(g) } },
        vertexShader: SOMMETS,
        fragmentShader: `varying vec2 vUv; varying vec3 vPos; ${LUMIERE}
#ifdef PEAU
varying float vDoigt, vEntier; varying vec3 vN, vRepos; uniform vec3 peau, lampe; uniform float leve;
float grain(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec4 s = vec4(1.0, 57.0, 113.0, 0.0); float n = dot(i, s.xyz);
  vec4 a = fract(sin(vec4(n, n + 1.0, n + 57.0, n + 58.0)) * 43758.5453), b = fract(sin(vec4(n, n + 1.0, n + 57.0, n + 58.0) + 113.0) * 43758.5453); a = mix(a, b, f.z); return mix(mix(a.x, a.y, f.x), mix(a.z, a.w, f.x), f.y); }
#endif
void main() { vec3 c = lumiere(vUv);
#ifdef PEAU
  vec3 n = normalize(vN), l = lampe - vPos; float d = dot(l, l), sale = 0.55 * grain(vRepos * 38.0) + 0.45 * grain(vRepos * 95.0);
  float jour = max(dot(n, l) / sqrt(d) * 0.85 + 0.15, 0.0) * 1.5 / (d + 0.4);
  c = mix(c, peau * vec3(1.06, 1.0, 0.86) * (0.55 + 0.55 * smoothstep(0.2, 0.7, sale)) * (jour * vive + 0.19 * (1.0 + 0.5 * n.y) * fond), leve * smoothstep(0.4, 1.0, vDoigt)); c *= mix(vec3(0.55, 0.05, 0.03), vec3(1.0), smoothstep(0.35, 0.92, vEntier + 1.0 - vDoigt));
#endif
#ifdef ACIER
  // calculé posé sur la table : une fois en main, le dessous serait noir. La lampe et le comptoir l'accrochent.
  vec3 na = normalize(cross(dFdx(vPos), dFdy(vPos))); float brille = 0.10 + 0.80 * pow(max(na.y, 0.0), 1.5) + 0.55 * pow(max(na.z, 0.0), 4.0);
  c += vec3(0.052, 0.038, 0.026) * brille * (0.4 * fond + 0.6 * vive) * smoothstep(0.06, 0.22, vPos.y);
#endif
  gl_FragColor = vec4(c, 1.0); }`,
      });
    }),
  ]);
  gltf.scene.traverse(m => { if (m instanceof THREE.Mesh) objets[m.name] = m; });
  for (const g of groupes) objets[g].material = mats[g];
  return { plan, objets, mats };
}

/** Tache de lumière ronde, pour les halos et les ombres de contact. */
export function tache(ombre = false): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d')!, d = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  if (ombre) for (const [k, a] of [[0, 1], [0.35, 0.8], [0.7, 0.3], [1, 0]] as const) d.addColorStop(k, `rgba(0,0,0,${a})`);
  else { d.addColorStop(0, 'rgba(255,255,255,1)'); d.addColorStop(0.12, 'rgba(255,255,255,.42)'); d.addColorStop(0.4, 'rgba(255,255,255,.1)'); d.addColorStop(1, 'rgba(255,255,255,0)'); }
  x.fillStyle = d; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/** Vacillement d'une vieille ampoule autour de 1. `rare` : plus il est grand, moins elle s'éteint. */
export function vaciller(t: number, graine: number, rare: number): number {
  const n = Math.sin(t * 13.1 + graine) * Math.sin(t * 7.7 + graine * 2.1) * 0.035;
  const k = Math.sin(t * 0.61 + graine) + Math.sin(t * 1.37 + graine * 3.3) + Math.sin(t * 2.9 + graine * 0.7);
  return 1 + n - (k > rare ? 0.75 * (Math.sin(t * 47 + graine) > -0.2 ? 1 : 0) : 0);
}

/** Verre de télé bombé : une image, des lignes, de la neige. `marche` va de 0 (éteint) à 1. */
export function verre(image: THREE.Texture, temps: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { image: { value: image }, temps, marche: { value: 0 }, neige: { value: 0 } },
    vertexShader: SOMMETS,
    fragmentShader: /* glsl */ `uniform sampler2D image; uniform float temps, marche, neige; varying vec2 vUv;
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec2 u = vUv; float saut = step(0.985, h(vec2(floor(temps * 9.0), 1.0))); u.x += saut * 0.02 * sin(u.y * 40.0 + temps * 60.0);
        vec3 c = texture2D(image, u).rgb * (0.82 + 0.18 * sin(u.y * 512.0 * 1.57)) * 1.25;
        float n = h(floor(vUv * vec2(160.0, 128.0)) + floor(temps * 14.0));
        c += vec3(0.003, 0.009, 0.003) * (0.6 + 0.8 * n);
        c *= 1.0 + 0.25 * smoothstep(0.08, 0.0, abs(fract(temps * 0.13) - vUv.y));
        c = mix(c, vec3(0.30, 0.34, 0.28) * n * n, neige);
        float bord = smoothstep(0.0, 0.09, vUv.x) * smoothstep(1.0, 0.91, vUv.x) * smoothstep(0.0, 0.11, vUv.y) * smoothstep(1.0, 0.89, vUv.y);
        gl_FragColor = vec4(mix(vec3(0.004, 0.007, 0.004), c * bord, marche), 1.0); }`,
  });
}
