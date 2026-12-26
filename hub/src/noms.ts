// Le nom et l'effet de chaque objet, écrits une seule fois : écran des règles, survol, partie seul ou à plusieurs.
// À l'infinitif, pour que la phrase reste juste quel que soit celui qui possède l'objet.
import type { Objet } from './chevrotine/regles';
import type { Instrument } from './saignee/regles';

export interface Mot { nom: string; effet: string }
export const MOTS_OBJETS: Record<Objet, Mot> = {
  loupe: { nom: 'Loupe', effet: 'voir la prochaine cartouche' },
  biere: { nom: 'Bière', effet: 'éjecter la prochaine cartouche' },
  scie: { nom: 'Scie', effet: 'doubler les dégâts du prochain tir' },
  cigarettes: { nom: 'Cigarettes', effet: 'récupérer une dent' },
  menottes: { nom: 'Menottes', effet: 'faire passer un tour à un adversaire' },
  telephone: { nom: 'Téléphone', effet: 'connaître une cartouche plus loin' },
  inverseur: { nom: 'Inverseur', effet: 'changer la prochaine : vive ou à blanc' },
  adrenaline: { nom: 'Adrénaline', effet: 'voler un objet et l’utiliser aussitôt' },
  pilules: { nom: 'Pilules', effet: 'récupérer deux dents, ou en perdre une' },
};
export const MOTS_INSTRUMENTS: Record<Instrument, Mot> = {
  pince: { nom: 'Pince', effet: 'rendre sa dernière carte au paquet' },
  crochet: { nom: 'Crochet', effet: 'faire rendre sa dernière carte à un adversaire' },
  miroir: { nom: 'Miroir', effet: 'voir la carte cachée d’un adversaire' },
  aiguille: { nom: 'Seringue', effet: 'tirer la meilleure carte du paquet' },
  garrot: { nom: 'Garrot', effet: 'verser un verre de moins si on perd' },
  entaille: { nom: 'Scalpel', effet: 'un verre de plus si l’adversaire perd' },
  petitPoids: { nom: 'Poids de 17', effet: 'viser 17 au lieu de 21' },
  grosPoids: { nom: 'Poids de 24', effet: 'viser 24 au lieu de 21' },
};
export const phrase = (m: Mot): string => `${m.nom} : ${m.effet}.`;
