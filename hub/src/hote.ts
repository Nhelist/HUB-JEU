// Ce dont un jeu de cartes a besoin pour se montrer, que l'on soit face au croupier ou à plusieurs autour de la table ronde.
// Le jeu ne sait pas où il se joue : il parle à un hôte, et l'hôte sait qui est assis où.
import type * as THREE from 'three';
import type { P3 } from './cuisson';
import type { Ligne } from './ensemble/salle';
import type { Gestes, Acteur } from './gestes';
import type { Interface } from './interface';
import type { PlanTable } from './etabli';

export interface Hote extends Pick<Gestes<PlanTable>, 'regie' | 'scene' | 'objets' | 'creerOmbre' | 'creerHalo' | 'morceau' | 'grouper' | 'placer' | 'retirer' | 'voler' | 'lever' | 'suivre' | 'lacher' | 'recaler' | 'noter' | 'particule' | 'mainPour' | 'empoigner' | 'tenue' | 'portant' | 'seViser'> {
  ui: Interface;
  readonly n: number; readonly moi: number;
  /** Lueur d'un coup de feu, de 1 à 0. */ eclat: number;
  acteur(s: number): Acteur;
  /** Un point devant un siège : `cote` vers sa droite, `r` depuis le milieu de la table, `z` au-dessus. */
  pt(s: number, cote: number, r: number, z?: number): P3;
  flanc(s: number): number; face(s: number): number;
  oeilDe(s: number): THREE.Vector3;
  zone(s: number): { centre: P3; taille: P3 };
  nom(s: number): string; phrase(s: number, toi: string, autre: string): string;
  dire(t: string, duree?: number): void; attendre(k: number): Promise<void>;
  attention(s: number | null): void; sursauter(sauf: number | null): void;
  /** On lève les yeux vers lui, puis on revient à la table (null). */
  cadrer(s: number | null): Promise<void>;
  /** Son visage le trahit, parfois. À plusieurs, personne ne voit rien. */
  trahir(ment: boolean): Promise<void>;
  /** Il est éliminé. `tir` : une balle, sinon les insectes. */
  tuer(s: number, tir: boolean): Promise<void>;
}

/** La mise en scène d'un jeu : la même pour un duel et pour quatre. */
export interface Spectacle<E> {
  debut(e: E): void; remettre(e: E): void;
  jouer(ev: { quoi: string }, e: E): Promise<void>;
  choisir(e: E, envoyer: (a: unknown) => void): void;
  /** Le temps est écoulé : ce qu'on préparait est remis en ordre. */
  renoncer(): Promise<void>;
  titre(e: E): [string, string]; ligne(e: E, s: number): Ligne;
  oublier(s: number): void;
  vivre(t: number, dt: number, l: number): void;
}
