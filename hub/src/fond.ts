// Derrière l'écran des règles : la photo de la vieille télé, passée dans le même filtre que les décors. Le texte, lui, reste net.
import * as THREE from 'three';
import { image } from './cuisson';
import { ecranFiltre } from './filtre';
import { reglages } from './reglages';

export class FondFiltre {
  private rendu: THREE.WebGLRenderer | null = null;
  private vivant = true;
  private avant = 0;
  private readonly scene = new THREE.Scene();
  private readonly oeil = new THREE.OrthographicCamera(0, 1, 0, 1, -1, 1);
  private readonly toile = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  private readonly ecran = ecranFiltre(this.toile.texture);
  private readonly photo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { carte: { value: null }, fondu: { value: 1 } },
    vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // la photo est assombrie sur les côtés, comme quand elle est affichée sans le filtre 
    fragmentShader: `uniform sampler2D carte; uniform float fondu; varying vec2 u;
      void main() { float bord = mix(1.0, smoothstep(0.0, 0.09, u.x) * smoothstep(1.0, 0.82, u.x), fondu); gl_FragColor = vec4(pow(texture2D(carte, u).rgb * 1.25, vec3(2.2)) * bord, 1.0); }`,
  }));
  private haute: boolean | null = null;
  private readonly cadrer = (): void => { this.tailler(); };

  constructor(private readonly racine: HTMLElement, private readonly poste: HTMLElement) {
    const toile = document.createElement('canvas'); toile.className = 'fond'; toile.setAttribute('aria-hidden', 'true');
    try { this.rendu = new THREE.WebGLRenderer({ canvas: toile, antialias: false }); } catch { return; }     // sans 3D, la photo reste affichée telle quelle
    this.rendu.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.scene.add(this.photo); this.ecran.material.uniforms['malaise'].value = 0.45;
    racine.prepend(toile); addEventListener('resize', this.cadrer); this.tailler();
    requestAnimationFrame(this.boucle);
  }

  private tailler(): void {
    const l = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio, 1.5), r = this.poste.getBoundingClientRect(), haute = matchMedia('(max-aspect-ratio: 1/1)').matches;
    this.rendu!.setPixelRatio(d); this.rendu!.setSize(l, h, false); this.toile.setSize(Math.round(l * d), Math.round(h * d));
    this.ecran.material.uniforms['taille'].value.set(l * d, h * d);
    this.oeil.right = l; this.oeil.top = 0; this.oeil.bottom = h; this.oeil.updateProjectionMatrix();
    this.photo.position.set(r.left + r.width / 2, r.top + r.height / 2, 0); this.photo.scale.set(r.width, r.height, 1);
    if (haute === this.haute) return;
    this.haute = haute;
    void image(`poste/${haute ? 'haut' : 'large'}.webp`).then(t => {
      if (this.haute !== haute || !this.vivant) return;
      const u = this.photo.material.uniforms; (u['carte'].value as THREE.Texture | null)?.dispose(); u['carte'].value = t; u['fondu'].value = haute ? 0 : 1;
      this.racine.classList.add('filtre');
    }, () => { /* la photo de la page reste en place */ });
  }

  private readonly boucle = (ms: number): void => {
    if (!this.vivant) return;
    requestAnimationFrame(this.boucle);
    if (ms - this.avant < 40) return;                       // vingt-cinq images par seconde suffisent, pendant que le décor se charge
    this.avant = ms;
    const u = this.ecran.material.uniforms, r = this.rendu!;
    u['t'].value = ms / 1000; u['filtre'].value = reglages.filtre ? 1 : 0;
    r.setRenderTarget(this.toile); r.render(this.scene, this.oeil); r.setRenderTarget(null); r.render(this.ecran, this.oeil);
  };

  arreter(): void {
    this.vivant = false; removeEventListener('resize', this.cadrer);
    this.photo.geometry.dispose(); this.photo.material.dispose(); (this.photo.material.uniforms['carte'].value as THREE.Texture | null)?.dispose();
    this.ecran.geometry.dispose(); this.ecran.material.dispose(); this.toile.dispose(); this.rendu?.dispose(); this.rendu?.forceContextLoss();
  }
}
