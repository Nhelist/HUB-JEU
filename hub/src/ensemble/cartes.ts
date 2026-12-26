// Les deux jeux de cartes autour de la table ronde : la salle tient les joueurs, la scène du jeu tient les cartes.
import type { P3 } from '../cuisson';
import { SceneCafards, type PlanCafards } from '../cafards/scene';
import type { Hote, Spectacle } from '../hote';
import { SceneMenteur } from '../menteur/scene';
import { Salle, type Ligne } from './salle';

abstract class SalleCartes<E> extends Salle<E> implements Hote {
  protected spectacle!: Spectacle<E>;
  async cadrer(): Promise<void> {}
  async trahir(): Promise<void> {}
  async tuer(s: number, tir: boolean): Promise<void> { if (s !== this.moi) { if (tir) this.decapiter(s); await this.affaisser(s); } }
  debut(e: E): void { this.spectacle.debut(e); }
  remettre(e: E): void { this.spectacle.remettre(e); }
  jouer(ev: { quoi: string }, e: E): Promise<void> { return this.spectacle.jouer(ev, e); }
  choisir(e: E, envoyer: (a: unknown) => void): void { this.spectacle.choisir(e, envoyer); }
  override renoncer(): Promise<void> { return this.spectacle.renoncer(); }
  titre(e: E): [string, string] { return this.spectacle.titre(e); }
  ligne(e: E, s: number): Ligne { return this.spectacle.ligne(e, s); }
  override oublierJoueur(s: number): void { this.spectacle.oublier(s); }
  protected vivre(t: number, dt: number, l: number): void { this.spectacle.vivre(t, dt, l); }
}

export class TableCafards extends SalleCartes<import('../multi/cafards').Etat> {
  protected readonly source = { nom: 'cafards', groupes: ['vrai', 'faux', 'insecte'], gains: { vrai: 1.8, faux: 1.8, insecte: 2 }, pieces: [] };
  protected async monter(plan: { objets: PlanCafards }): Promise<void> { this.graine = 13; this.spectacle = await SceneCafards.monter(this, plan.objets); }
}
export class TableMenteur extends SalleCartes<import('../multi/menteur').Etat> {
  protected readonly source = { nom: 'menteur', groupes: ['revolver', 'barillet'], gains: { revolver: 2.2, barillet: 2.2 }, pieces: [] };
  protected async monter(plan: { revolver: P3 }): Promise<void> { this.graine = 17; this.spectacle = await SceneMenteur.monter(this, plan.revolver); }
}
