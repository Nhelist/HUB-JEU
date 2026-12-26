// Chaque champ où l'on écrit sonne comme une vieille machine à écrire.
import { reveiller, son } from './son';

/** On écoute le texte qui change plutôt que les touches : c'est pareil avec le clavier d'un téléphone. */
export function machineAEcrire(champ: HTMLInputElement): void {
  champ.addEventListener('focus', reveiller);
  champ.addEventListener('input', e => { if ((e as InputEvent).data?.endsWith(' ')) son.espace(); else son.frappe(); });
  champ.form?.addEventListener('submit', () => { if (champ.value.trim()) son.chariot(); }, true);
}
