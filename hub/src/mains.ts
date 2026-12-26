// Les mains nues, celles du joueur et des personnages : une seule forme, sculptée par scene/mains.py, éclairée par la lampe du décor.
import * as THREE from 'three';
import { Doigte, OS_MAIN } from './doigte';
import { attacher, partsBras, type Squelette } from './membres';

interface Forme { v: string; n: string; c: string; f: string }
interface Donnees { echelle: number; doigts: number[][][]; rayons: number[][]; main: Forme; manche: Forme }

const octets = (s: string): ArrayBuffer => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
const SOMMETS = /* glsl */ `
attribute vec4 parts, quels; attribute vec3 teinte; uniform mat4 os[${OS_MAIN}]; varying vec3 vCoul, vN, vP, vR;
void main() { vR = position; mat4 m = os[int(quels.x)] * parts.x + os[int(quels.y)] * parts.y + os[int(quels.z)] * parts.z + os[int(quels.w)] * parts.w;
  float entier = parts.x * length(os[int(quels.x)][0].xyz) + parts.y * length(os[int(quels.y)][0].xyz) + parts.z * length(os[int(quels.z)][0].xyz) + parts.w * length(os[int(quels.w)][0].xyz);
  vCoul = mix(vec3(0.42, 0.05, 0.03), teinte, smoothstep(0.35, 0.92, entier)); vN = mat3(modelMatrix) * (mat3(m) * normal); vec4 p = modelMatrix * (m * vec4(position, 1.0)); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`;
const FRAGMENTS = /* glsl */ `
uniform vec3 lampe, peau; uniform float vive, fond, gain, gras, soin; varying vec3 vCoul, vN, vP, vR;
float hz(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float bz(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(0.0, 1.0);
  return mix(mix(mix(hz(i), hz(i + e.yxx), f.x), mix(hz(i + e.xyx), hz(i + e.yyx), f.x), f.y), mix(mix(hz(i + e.xxy), hz(i + e.yxy), f.x), mix(hz(i + e.xyy), hz(i + e.yyy), f.x), f.y), f.z); }
// 0 : peau nue, 1 : gants de cuir, 2 : brûlées, 3 : bandées
vec3 soigner(vec3 c, out float brille) { float g = dot(c, vec3(0.45, 0.35, 0.2)); brille = 1.0; if (soin < 0.5) return c;
  float a = bz(vR * 90.0), b = bz(vR * 260.0); if (soin < 1.5) { brille = 2.2; return vec3(0.050, 0.034, 0.024) * (0.45 + 2.6 * g) * (0.7 + 0.6 * a) + vec3(0.05, 0.035, 0.02) * smoothstep(0.62, 0.9, b); }
  if (soin < 2.5) { float cr = smoothstep(0.38, 0.62, a * 0.7 + b * 0.3); brille = 2.6 - 1.8 * cr; return mix(vec3(0.115, 0.034, 0.024) * (0.5 + 1.8 * g), vec3(0.030, 0.018, 0.014), cr); }
  float t = abs(sin((vR.x + vR.z * 0.6 + vR.y * 0.9) * 330.0 + 2.0 * a)); brille = 0.1; vec3 r = vec3(0.40, 0.34, 0.24) * (0.45 + 1.5 * g) * (0.45 + 0.55 * smoothstep(0.05, 0.45, t)) * (0.75 + 0.5 * a);
  return mix(r, vec3(0.13, 0.014, 0.009), smoothstep(0.60, 0.80, bz(vR * 45.0 + 7.0)) * 0.9); }
void main() { vec3 n = normalize(vN), l = lampe - vP; float d = dot(l, l); l /= sqrt(d); vec3 c = pow(vCoul, vec3(2.2)) * peau, o; float brille; c = soigner(c, brille); o = normalize(cameraPosition - vP);
  float k = dot(n, l), jour = max(k * 0.85 + 0.15, 0.0) * 1.1 / (d + 0.45), dos = 0.5 + 0.5 * n.y; vec3 h = normalize(l + o);
  vec3 r = c * (vec3(1.0, 0.80, 0.46) * jour * vive * 1.9 + vec3(0.15, 0.16, 0.115) * (0.45 + dos) * fond) + vec3(1.0, 0.80, 0.5) * gras * brille * pow(max(dot(n, h), 0.0), 26.0) * jour * vive;
  gl_FragColor = vec4(r * gain, 1.0); }`;

export interface MainNue { peau: THREE.Mesh; manche: THREE.Mesh; doigte: Doigte; matieres: THREE.ShaderMaterial[] }

/** Une main et sa manche, posées dans le repère du décor. */
export class Mains {
  private constructor(private readonly d: Donnees, private readonly formes: Record<'main' | 'manche', THREE.BufferGeometry>) {}
  static async charger(): Promise<Mains> {
    const d = await fetch('mains/main.json').then(r => r.json() as Promise<Donnees>), forme = ({ v, n, c, f }: Forme): THREE.BufferGeometry => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(new Int16Array(octets(v)), x => x * d.echelle), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(new Int8Array(octets(n)), x => x / 127), 3)); g.setAttribute('teinte', new THREE.BufferAttribute(new Uint8Array(octets(c)), 3, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(octets(f)), 1));
      return g;
    };
    return new Mains(d, { main: forme(d.main), manche: forme(d.manche) });
  }

  /** `longueur` : pour allonger la manche. Une main dont le poignet est en `s.poignet`, les doigts et la paume tournés comme dans `s`. `droite` : main droite. */
  fabriquer(s: Omit<Squelette, 'paume'>, droite: boolean, taille = 1, longueur = 1): { doigte: Doigte; paume: THREE.Vector3; poser: (os: THREE.Matrix4[], q: Squelette) => MainNue } {
    const f = s.doigts.clone().normalize(), haut = s.dedans.clone().negate().normalize(), cote = f.clone().cross(haut).multiplyScalar(droite ? 1 : -1);
    const m = new THREE.Matrix4().makeBasis(f, haut, cote).scale(new THREE.Vector3(taille, taille, taille)).setPosition(s.poignet), pt = (p: number[]): THREE.Vector3 => new THREE.Vector3(...p as [number, number, number]).applyMatrix4(m);
    const doigte = new Doigte(this.d.doigts.map((l, i) => ({ j: l.map(pt), r: this.d.rayons[i].map(r => r * taille) })), s.doigts, s.dedans);
    return { doigte, paume: pt([0.062, -0.016, 0.002]), poser: (os, q) => {
      const parts = partsBras(q, 0.022 * taille, doigte), matieres: THREE.ShaderMaterial[] = [], creer = (nom: 'main' | 'manche'): THREE.Mesh => {
        const g = this.formes[nom].clone(), x = g.attributes.position; if (nom === 'manche') for (let k = 0; k < x.count; k++) x.setX(k, -0.03 + (x.getX(k) + 0.03) * (x.getX(k) < -0.06 ? longueur : 1) + (x.getX(k) < -0.06 ? 0.03 * (longueur - 1) : 0)); g.applyMatrix4(m); if (!droite) { const i = g.index!.array; for (let k = 0; k < i.length; k += 3) { const x = i[k]; i[k] = i[k + 1]; i[k + 1] = x; } }
        const mat = new THREE.ShaderMaterial({ vertexShader: SOMMETS, fragmentShader: FRAGMENTS, uniforms: { lampe: { value: new THREE.Vector3(0, 1.46, 0) }, peau: { value: nom === 'main' ? new THREE.Vector3(0.62, 0.66, 0.60) : new THREE.Vector3(1, 1, 1) }, soin: { value: 0 }, vive: { value: 1 }, fond: { value: 1 }, gain: { value: 1 }, gras: { value: nom === 'main' ? 0.035 : 0.004 } } });
        const o = new THREE.Mesh(g, mat); matieres.push(mat); attacher(o, os, nom === 'main' ? parts : () => [[0, 0, 0, 0], [1, 0, 0, 0]]); return o;
      };
      return { peau: creer('main'), manche: creer('manche'), doigte, matieres };
    } };
  }
}
