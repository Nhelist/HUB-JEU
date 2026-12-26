// À quoi ressemble chacun : une tête, un manteau, des mains. Sert dans la cave et autour de la table ronde.
import * as THREE from 'three';
import type { Allure } from './multi/salon';

/** Ce qu'on lit quand on se choisit une allure, dans l'ordre des numéros. */
export const TETES = ['Sac de toile', 'Capuchon vide', 'Tête bandée', 'Porc cousu', 'Masque à gaz', 'Poupée fêlée'];
export const TENUES = ['Manteau brun', 'Manteau noir', 'Manteau lie-de-vin'];
export const MAINS = ['Mains nues', 'Gants de cuir', 'Mains brûlées', 'Mains bandées'];
/** Les trois premières têtes font partie des personnages calculés dans Blender ; les autres sont dans tetes.json. */
const BLENDER = 3;

/** La place d'une chaise, donnée en repère Blender, dans celui de three.js. */
export function siege(m: number[][]): THREE.Matrix4 {
  const c = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1);
  return c.clone().multiply(new THREE.Matrix4().set(...m.flat() as Parameters<THREE.Matrix4['set']>)).multiply(c.clone().invert());
}
/** Une chaise posée en (x, y, z), tournée de `a` autour de la verticale. */
export const chaise = (x: number, y: number, z: number, a: number): THREE.Matrix4 => siege([[Math.cos(a), -Math.sin(a), 0, x], [Math.sin(a), Math.cos(a), 0, y], [0, 0, 1, z], [0, 0, 0, 1]]);

/** Une matière à part, qui partage les images et la lumière de l'autre : on peut changer son gain sans toucher au modèle. */
export function varier(m: THREE.ShaderMaterial): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ defines: { ...m.defines }, uniforms: { ...m.uniforms, gain: { value: m.uniforms['gain'].value } }, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader });
}
/** La même forme, mais dont on peut changer les attributs ou la place. `ou` : déplacement à appliquer. */
export function copier(g: THREE.BufferGeometry, index: THREE.BufferAttribute | number[] | null = g.index, ou?: THREE.Matrix4): THREE.BufferGeometry {
  const c = new THREE.BufferGeometry(); for (const [nom, a] of Object.entries(g.attributes)) if (nom !== 'parts' && nom !== 'quels') c.setAttribute(nom, a);
  if (index) c.setIndex(index as THREE.BufferAttribute);
  if (ou) { c.setAttribute('position', g.attributes.position.clone()); if (g.attributes.normal) c.setAttribute('normal', g.attributes.normal.clone()); c.applyMatrix4(ou); }
  return c;
}

/** Au-dessus de cette hauteur (repère de la chaise), un morceau appartient à la tête. */
const EPAULES = 1.12;
/** Sépare la tête du corps : tous les morceaux d'un seul tenant qui se trouvent au-dessus des épaules. `sol` : hauteur du sol de la chaise. */
export function separer(g: THREE.BufferGeometry, sol: number): { corps: number[]; tete: number[] } {
  const pos = g.attributes.position, index = g.index!, parent = new Uint32Array(pos.count).map((_, i) => i), vus = new Map<string, number>();
  const racine = (i: number): number => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  for (let i = 0; i < pos.count; i++) { const cle = `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`, j = vus.get(cle); if (j === undefined) vus.set(cle, i); else parent[racine(i)] = racine(j); }
  for (let i = 0; i < index.count; i += 3) { const a = racine(index.getX(i)); parent[racine(index.getX(i + 1))] = a; parent[racine(index.getX(i + 2))] = a; }
  const somme = new Map<number, [number, number]>();
  for (let i = 0; i < pos.count; i++) { const r = racine(i), s = somme.get(r) ?? [0, 0]; s[0] += pos.getY(i) - sol; s[1]++; somme.set(r, s); }
  const haut = (i: number): boolean => { const [h, n] = somme.get(racine(i))!; return h / n > EPAULES; }, corps: number[] = [], tete: number[] = [];
  for (let i = 0; i < index.count; i += 3) (haut(index.getX(i)) ? tete : corps).push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
  return { corps, tete };
}

interface Forme { nom: string; v: string; n: string; c: string; f: string }
const octets = (s: string): ArrayBuffer => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
const SOMMETS = /* glsl */ `attribute vec3 teinte; centroid varying vec3 vCoul, vN, vP;
void main() { vCoul = teinte; vN = mat3(modelMatrix) * normal; vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`;
const FRAGMENTS = /* glsl */ `uniform vec3 lampe; uniform float vive, fond, gain, gras; centroid varying vec3 vCoul, vN, vP;
void main() { vec3 n = vN / max(length(vN), 0.05), l = lampe - vP; float d = dot(l, l); l /= sqrt(d); vec3 c = pow(clamp(vCoul, 0.0, 1.0), vec3(2.2)), o = normalize(cameraPosition - vP);
  float jour = max(dot(n, l) * 0.80 + 0.20, 0.0) * 1.1 / (d + 0.45), dos = 0.5 + 0.5 * n.y, face = max(dot(n, o), 0.0); vec3 h = normalize(l + o);
  vec3 r = c * (vec3(1.0, 0.80, 0.46) * jour * vive * 1.5 + vec3(0.15, 0.16, 0.115) * (0.30 + 0.45 * dos + 0.45 * face) * fond) + vec3(1.0, 0.80, 0.5) * gras * pow(max(dot(n, h), 0.0), 34.0) * jour * vive;
  gl_FragColor = vec4(r * gain, 1.0); }`;
/** À quel point chacune brille : la peau tannée, le caoutchouc, la porcelaine. */
const GRAS = [0.05, 0.10, 0.16];

/** La porcelaine renvoie trop la lampe. */
const CLARTE = [0.9, 1, 0.66];
/** Une étoffe sale nouée autour du cou : elle ferme le col du manteau. */
function foulard(ou: THREE.Matrix4, trempe = false): THREE.BufferGeometry {
  const N = 72, M = 26, pos: number[] = [], teinte: number[] = [], index: number[] = [];
  for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
    const k = j / M, a = i / N * 2 * Math.PI, devant = Math.max(0, Math.cos(a)), plis = Math.sin(a * 5 + k * 9) * 0.5 + Math.sin(a * 11 - k * 14 + 1.7) * 0.3 + Math.sin(k * 21 + a * 2) * 0.35;
    const r = 0.062 + 0.052 * Math.sin(Math.min(1, k * 1.9) * Math.PI / 2) + 0.030 * k + 0.0055 * plis * Math.min(1, k * 4), tombe = 0.055 - k * (0.105 + 0.19 * devant ** 2);
    pos.push(r * 1.12 * Math.sin(a), tombe, r * Math.cos(a) * 0.98 + 0.012 + 0.044 * k * devant);
    const c = 0.30 + 0.05 * plis, sang = Math.max(0, Math.sin(a * 3 + 1) * Math.sin(k * 7 + 0.4) - 0.55); if (trempe) { const s = Math.min(1, 1.5 - k * 1.1 + 0.4 * plis); teinte.push(c * (0.95 - 0.10 * s), c * (0.85 - 0.72 * s), c * (0.68 - 0.58 * s)); } else teinte.push(c * (0.98 - sang * 0.5), c * (0.88 - sang * 1.3), c * (0.70 - sang * 1.1));
  }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('teinte', new THREE.Float32BufferAttribute(teinte, 3)); g.setIndex(index); g.computeVertexNormals();
  const n = g.attributes.normal; for (let j = 0; j <= M; j++) { const a = j * (N + 1), b = a + N, v = new THREE.Vector3().fromBufferAttribute(n, a).add(new THREE.Vector3().fromBufferAttribute(n, b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }
  return g.applyMatrix4(ou);
}

/** Les têtes en plus, éclairées par la lampe du décor. */
export class Tetes {
  private static formes: Promise<{ g: THREE.BufferGeometry }[]> | null = null;
  /** Chargées une seule fois par page. */
  private static charger(): Promise<{ g: THREE.BufferGeometry }[]> {
    return this.formes ??= fetch('tetes/tetes.json').then(async r => {
      if (!r.ok) throw new Error(`tetes : ${r.status}`);
      const d = await r.json() as { echelle: number; tetes: Forme[] };
      return d.tetes.map(({ v, n, c, f }) => {
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(new Int16Array(octets(v)), x => x * d.echelle), 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(new Int8Array(octets(n)), x => x / 127), 3));
        g.setAttribute('teinte', new THREE.BufferAttribute(new Uint8Array(octets(c)), 3, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(octets(f)), 1));
        // du repère de Blender, base du cou à l'origine, vers celui de three.js
        g.applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1)); return { g };
      });
    });
  }
  static readonly SPECIALES = (a: Allure): boolean => a.tete >= BLENDER;
  /** Ce qui reste au-dessus du manteau quand la tête n'y est plus. */
  static moignon(ou: THREE.Matrix4, lampe: THREE.Vector3): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const base = ou.clone().multiply(new THREE.Matrix4().makeTranslation(0, 1.19, -0.01)), g = new THREE.SphereGeometry(0.058, 30, 18), p = g.attributes.position, t: number[] = [];
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), b = Math.sin(x * 160 + z * 90) * Math.sin(z * 210 - x * 60), os = Math.hypot(x, z + 0.012) < 0.013; p.setXYZ(i, x * 1.1, 0.035 + (y > 0 ? y * (os ? 0.55 : 0.30 + 0.10 * b) : y), z); if (os && y > 0) t.push(0.62, 0.52, 0.38); else t.push(0.42 + 0.10 * b, 0.05, 0.035); }
    g.setAttribute('teinte', new THREE.Float32BufferAttribute(t, 3)); g.computeVertexNormals(); g.applyMatrix4(base);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: SOMMETS, fragmentShader: FRAGMENTS, uniforms: { lampe: { value: lampe }, vive: { value: 1 }, fond: { value: 1 }, gain: { value: 1.2 }, gras: { value: 0.25 } } }));
    m.add(new THREE.Mesh(foulard(base, true), m.material)); return m;
  }
  /** `ou` : la place de la chaise. */
  static async creer(numero: number, ou: THREE.Matrix4, lampe: THREE.Vector3): Promise<THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>> {
    const { g } = (await this.charger())[numero - BLENDER], base = ou.clone().multiply(new THREE.Matrix4().makeTranslation(0, 1.19, -0.01));
    const m = new THREE.Mesh(copier(g, g.index, base), new THREE.ShaderMaterial({ vertexShader: SOMMETS, fragmentShader: FRAGMENTS, uniforms: { lampe: { value: lampe }, vive: { value: 1 }, fond: { value: 1 }, gain: { value: CLARTE[numero - BLENDER] }, gras: { value: GRAS[numero - BLENDER] } } }));
    m.add(new THREE.Mesh(foulard(base), m.material)); return m;
  }
}
