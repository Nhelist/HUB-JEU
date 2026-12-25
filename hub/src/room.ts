// Les rooms. Cette version est simulée dans le navigateur : le vrai serveur en ligne
// prendra la place de `RoomSimulee` en respectant la même interface.
export interface Joueur { nom: string; simule?: boolean }

export interface Room {
  readonly code: string;
  readonly joueurs: readonly Joueur[];
  /** Appelé à chaque arrivée. */
  surArrivee: ((joueur: Joueur) => void) | null;
  quitter(): void;
}

const CHAISES = 4;
const INVITES = ['Vico', 'Sam', 'Léo'];

class RoomSimulee implements Room {
  readonly joueurs: Joueur[];
  surArrivee: ((joueur: Joueur) => void) | null = null;
  private minuteur = 0;

  constructor(readonly code: string, joueurs: Joueur[], attente: number) {
    this.joueurs = joueurs;
    this.minuteur = window.setTimeout(() => this.arriver(), attente);
  }

  private arriver(): void {
    if (this.joueurs.length >= CHAISES) return;
    const pris = new Set(this.joueurs.map(j => j.nom.toLowerCase()));
    const joueur = { nom: INVITES.find(n => !pris.has(n.toLowerCase())) ?? 'Invité', simule: true };
    this.joueurs.push(joueur);
    this.minuteur = window.setTimeout(() => this.arriver(), 14000);
    this.surArrivee?.(joueur);
  }

  quitter(): void {
    clearTimeout(this.minuteur);
    this.surArrivee = null;
  }
}

export const places = CHAISES;

export function creerRoom(nom: string): Room {
  const code = String(1000 + Math.floor(Math.random() * 9000));
  return new RoomSimulee(code, [{ nom }], 14000);
}

export function rejoindreRoom(code: string, nom: string): Room {
  const hote = INVITES.find(n => n.toLowerCase() !== nom.toLowerCase())!;
  return new RoomSimulee(code, [{ nom: hote, simule: true }, { nom }], 14000);
}
