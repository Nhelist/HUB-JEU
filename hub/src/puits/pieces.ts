// La chaîne du Puits et son crochet, les mêmes contre le croupier et à plusieurs.
import * as THREE from 'three';
import { v, type P3 } from '../cuisson';

/** Hauteurs du crochet : au fond, et sorti du puits. */
export const BAS = -1.15, SORTI = 0.42;
const MAILLON = 0.034, MAILLONS = 66;

export class Chaine {
  readonly crochet = new THREE.Group();
  /** Ce qui est accroché au bout. */
  readonly pendu = new THREE.Group();
  readonly maillons = new THREE.InstancedMesh(new THREE.TorusGeometry(0.014, 0.0042, 6, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }), MAILLONS);
  hauteur = BAS;
  constructor(private readonly poulie: P3, crochet: THREE.Object3D, prise: [number, number]) {
    crochet.position.sub(v(...prise, 0.135)); this.crochet.add(crochet, this.pendu); this.maillons.frustumCulled = false;
    this.tendre();
  }
  /** Accroche le crochet à sa hauteur et déroule les maillons jusqu'à la poulie. */
  tendre(): void {
    const [x, y, haut] = this.poulie, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(1, 1.5, 1), rien = new THREE.Vector3(0, 0, 0), c = new THREE.Color();
    this.crochet.position.copy(v(x, y, this.hauteur));
    for (let i = 0; i < MAILLONS; i++) {
      const z = this.hauteur + 0.02 + i * MAILLON, k = 0.35 + 0.65 * Math.max(0, Math.min(1, (z + 0.5) / 0.9));
      m.compose(v(x, y, z), q.setFromEuler(e.set(0, i % 2 ? Math.PI / 2 : 0.2, 0)), z < haut ? s : rien); this.maillons.setMatrixAt(i, m);
      this.maillons.setColorAt(i, c.setRGB(0.055, 0.034, 0.020).multiplyScalar(k * (i % 2 ? 1.25 : 0.8)));
    }
    this.maillons.instanceMatrix.needsUpdate = true; if (this.maillons.instanceColor) this.maillons.instanceColor.needsUpdate = true;
  }
}
