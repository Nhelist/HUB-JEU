import type { NomJeu, Regles } from './jeu.ts';
import { regles as cafards } from './cafards.ts';
import { regles as chevrotine } from './chevrotine.ts';
import { regles as doigts } from './doigts.ts';
import { regles as menteur } from './menteur.ts';
import { regles as puits } from './puits.ts';
import { regles as saignee } from './saignee.ts';

/** Vu du salon, un jeu est une boîte : il ne regarde jamais dedans. */
export type Boite = Regles<unknown, unknown, { quoi: string }>;
export const REGLES = { cafards, chevrotine, doigts, menteur, puits, saignee } as unknown as Record<NomJeu, Boite>;
