// Lui, dans le noir : une tête de télé et des épaules qui se rapprochent. Sert derrière un carreau ou dans un miroir.
import * as THREE from 'three';
import { SOMMETS } from './cuisson';

/** `la` : de 0 (personne) à 1 (tout contre). `pose` : quel dessin de l'œil montrer. */
export function presence(yeux: THREE.Texture, temps: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { yeux: { value: yeux }, temps, la: { value: 0 }, pose: { value: 0 } }, vertexShader: SOMMETS,
    fragmentShader: /* glsl */ `uniform sampler2D yeux; uniform float temps, la, pose; varying vec2 vUv;
      float boite(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
      void main() {
        vec2 p = (vUv - vec2(0.5, 0.40)) * vec2(0.72, 1.0); float pres = la * la, e = mix(0.22, 1.02, pres);
        vec2 q = (p - vec2(0.05 * sin(temps * 0.31) * (1.0 - la), mix(-0.03, 0.02, pres))) / e;
        float flou = mix(0.09, 0.02, pres);
        float tete = smoothstep(flou, -flou, boite(q, vec2(0.36, 0.29), 0.07)), corps = smoothstep(flou, -flou, boite(q - vec2(0.0, -0.95), vec2(0.62, 0.62), 0.25));
        vec3 fond = vec3(0.020, 0.006, 0.004) * (0.5 + vUv.y) * (0.8 + 0.2 * sin(temps * 13.0) * sin(temps * 7.1));
        vec3 c = mix(fond, vec3(0.0015), max(tete, corps) * smoothstep(0.0, 0.25, la));
        vec2 o = q / vec2(0.58, 0.46) + 0.5; vec4 y = texture2D(yeux, vec2((clamp(o.x, 0.0, 1.0) + pose) / 14.0, o.y));
        float dans = step(abs(o.x - 0.5), 0.5) * step(abs(o.y - 0.5), 0.5);
        c = mix(c, y.rgb * vec3(0.9, 0.62, 0.5) * mix(0.10, 0.62, pres), y.a * dans * smoothstep(0.15, 0.45, la));
        gl_FragColor = vec4(c, 1.0); }`,
  });
}
