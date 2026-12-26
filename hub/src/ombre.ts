// Quelqu'un de plus est à table, le temps que la lampe faiblisse. Sans un bruit, et chacun est seul à voir le sien.
import * as THREE from 'three';

const HAUT = 1.18, LARGE = 0.70;

/** Une silhouette noire aux bords flous : une petite tête, un long cou, des épaules qui tombent. */
function silhouette(): THREE.CanvasTexture {
  const t = document.createElement('canvas'), c = t.getContext('2d')!; t.width = 128; t.height = 230;
  c.filter = 'blur(3px)'; c.fillStyle = '#fff';
  c.beginPath(); c.ellipse(63, 32, 13.5, 19, 0.10, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.moveTo(57, 44); c.bezierCurveTo(57, 62, 50, 66, 32, 73); c.bezierCurveTo(18, 80, 16, 110, 17, 150); c.lineTo(20, 240); c.lineTo(108, 240); c.lineTo(111, 146); c.bezierCurveTo(112, 106, 108, 82, 95, 75); c.bezierCurveTo(77, 67, 70, 62, 70, 44); c.fill();
  // elle se perd dans le noir vers le bas
  c.filter = 'none'; c.globalCompositeOperation = 'destination-in';
  const bas = c.createLinearGradient(0, 126, 0, 230); bas.addColorStop(0, '#fff'); bas.addColorStop(1, '#fff0'); c.fillStyle = bas; c.fillRect(0, 0, 128, 230);
  return new THREE.CanvasTexture(t);
}

export class Ombre {
  private readonly forme = new THREE.Mesh(new THREE.PlaneGeometry(LARGE, HAUT), new THREE.MeshBasicMaterial({ map: silhouette(), color: 0x000000, transparent: true, depthWrite: false, opacity: 0.94 }));
  constructor(scene: THREE.Scene) { this.forme.visible = false; this.forme.renderOrder = 2; scene.add(this.forme); }
  /** `sommet` : le haut de son crâne. */
  montrer(sommet: THREE.Vector3, camera: THREE.Vector3): void { const { position: p } = this.forme; p.copy(sommet).y -= HAUT * 0.44; this.forme.lookAt(camera.x, p.y, camera.z); this.forme.visible = true; }
  cacher(): void { this.forme.visible = false; }
}
