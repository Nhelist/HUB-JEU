// Pendant qu'on réfléchit, il arrive que tous ceux d'en face regardent quelque chose derrière nous. Sans un bruit, et sans un mot.
import * as THREE from 'three';
import { Interface } from './interface';
import type { Regie } from './regie';

/** Secondes d'attente avant qu'ils regardent, et combien de temps cela dure. */
const DEBUT = 5.2, DUREE = 2.4;

/** Ce qu'ils regardent par-dessus notre épaule, ou null. Une attente sur trois environ, toujours du même côté pour tous. */
export function derriere(regie: Regie): THREE.Vector3 | null {
  if (!Interface.attente) return null;
  const tirage = Math.floor(Interface.attente) % 6, attend = (performance.now() - Interface.attente) / 1000;
  if (tirage > 1 || attend < DEBUT || attend > DEBUT + DUREE) return null;
  const avant = regie.cible.clone().sub(regie.position).setY(0).normalize(), cote = new THREE.Vector3(-avant.z, 0, avant.x);
  return regie.position.clone().addScaledVector(cote, tirage ? 1.9 : -1.9).add(new THREE.Vector3(0, 0.45, 0));
}
