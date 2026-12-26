// Les mains nues, celles du joueur et des personnages : une seule forme, sculptée par scene/mains.py, éclairée par la lampe du décor.
import * as THREE from 'three';
import { Doigte, OS_MAIN } from './doigte';
import { attacher, partsBras, type Squelette } from './membres';

interface Forme { v: string; n: string; c: string; f: string }
interface Donnees { echelle: number; doigts: number[][][]; rayons: number[][]; main: Forme; manche: Forme }

const octets = (s: string): ArrayBuffer => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
const SOMMETS = /* glsl */ `
attribute vec4 parts, quels; attribute vec3 teinte; uniform mat4 os[${OS_MAIN}]; varying vec3 vCoul, vN, vP;
void main() { mat4 m = os[int(quels.x)] * parts.x + os[int(quels.y)] * parts.y + os[int(quels.z)] * parts.z + os[int(quels.w)] * parts.w;
  float entier = parts.x * length(os[int(quels.x)][0].xyz) + parts.y * length(os[int(quels.y)][0].xyz) + parts.z * length(os[int(quels.z)][0].xyz) + parts.w * length(os[int(quels.w)][0].xyz);
  vCoul = mix(vec3(0.42, 0.05, 0.03), teinte, smoothstep(0.35, 0.92, entier)); vN = mat3(modelMatrix) * (mat3(m) * normal); vec4 p = modelMatrix * (m * vec4(position, 1.0)); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`;
const FRAGMENTS = /* glsl */ `
uniform vec3 lampe, peau; uniform float vive, fond, gain, gras; varying vec3 vCoul, vN, vP;
void main() { vec3 n = normalize(vN), l = lampe - vP; float d = dot(l, l); l /= sqrt(d); vec3 c = pow(vCoul, vec3(2.2)) * peau, o = normalize(cameraPosition - vP);
  float k = dot(n, l), jour = max(k * 0.85 + 0.15, 0.0) * 1.1 / (d + 0.45), dos = 0.5 + 0.5 * n.y; vec3 h = normalize(l + o);
  vec3 r = c * (vec3(1.0, 0.80, 0.46) * jour * vive * 1.9 + vec3(0.15, 0.16, 0.115) * (0.45 + dos) * fond) + vec3(1.0, 0.80, 0.5) * gras * pow(max(dot(n, h), 0.0), 26.0) * jour * vive;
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
        const mat = new THREE.ShaderMaterial({ vertexShader: SOMMETS, fragmentShader: FRAGMENTS, uniforms: { lampe: { value: new THREE.Vector3(0, 1.46, 0) }, peau: { value: nom === 'main' ? new THREE.Vector3(0.62, 0.66, 0.60) : new THREE.Vector3(1, 1, 1) }, vive: { value: 1 }, fond: { value: 1 }, gain: { value: 1 }, gras: { value: nom === 'main' ? 0.035 : 0.004 } } });
        const o = new THREE.Mesh(g, mat); matieres.push(mat); attacher(o, os, nom === 'main' ? parts : () => [[0, 0, 0, 0], [1, 0, 0, 0]]); return o;
      };
      return { peau: creer('main'), manche: creer('manche'), doigte, matieres };
    } };
  }
}
