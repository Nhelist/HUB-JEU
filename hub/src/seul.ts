// Un duel contre le croupier avec les règles du jeu à plusieurs : nous sommes le siège 0, lui le siège 1.
import type { NomJeu, Regles } from './multi/jeu';
import { crier, preparerCri } from './cri';
import type { EnFace } from './enface';
import type { Spectacle } from './hote';
import { $, type Interface } from './interface';
import { demander, demarrer, record } from './partie';
import type { Regie } from './regie';
import { nomGarde } from './reglages';

export interface Duel<E, A, V extends { quoi: string }> {
  jeu: NomJeu; entrer: string; accueil: (nom: string) => string; conseil: string;
  regles: Regles<E, A, V>; table: (r: Regie) => EnFace; spectacle: (t: EnFace) => Promise<Spectacle<E>>;
  gagne: string; perdu: string;
}
export function jouerSeul<E, A, V extends { quoi: string }>(d: Duel<E, A, V>): void {
  const alea = Math.random, { regles } = d; let regie: Regie, ui: Interface, table: EnFace, s: Spectacle<E>, e: E, vu: E;
  const afficher = (): void => { const [t, x] = s.titre(vu), a = regles.attend(e); table.compteur.tableau(t, x, [0, 1].map(k => ({ nom: k ? 'Lui' : 'Toi', actif: a.includes(k), ...s.ligne(vu, k) }))); };

  async function derouler(evs: V[]): Promise<void> {
    vu = regles.vue(e, 0);
    await ui.scene(async () => { for (const ev of evs) if (ev.quoi !== 'fin') { const ment = (ev as { bluff?: boolean }).bluff; await s.jouer({ ...regles.voir(ev, 0), ...(ment === undefined ? {} : { bluff: ment }) }, vu); afficher(); } });
    afficher();
  }
  /** Une partie entière. Vrai si on a gagné. */
  async function duel(): Promise<boolean> {
    const p = regles.nouvelle(2, alea); e = p.e; vu = regles.vue(e, 0); s.debut(vu); await derouler(p.evs);
    for (let g = regles.gagnants(e); ; g = regles.gagnants(e)) {
      if (g) return g.includes(0);
      const q = regles.attend(e)[0]; let a: A;
      if (q) { table.attention(1); await table.attendre(1 + alea() * 1.3); a = regles.auto(regles.vue(e, 1), 1, alea); }
      else a = await new Promise<A>(ok => s.choisir(vu, x => ok(x as A)));
      await derouler(regles.jouer(e, q, a, alea));
    }
  }
  async function serie(): Promise<void> {
    preparerCri();
    for (let victoires = 0; ;) {
      if (await duel()) {
        victoires++; const mieux = record(`hub.${d.jeu}`, victoires); await table.attendre(0.8);
        const r = await demander(`${d.gagne}\n${victoires > 1 ? `${victoires} victoires de suite.` : 'Première victoire.'}${mieux ? ' C’est ton record.' : ''}`, 'Encore', 'S’arrêter là');
        await table.revenir(); if (r === 1) return;
        table.dire('Il se relève. Il se relève toujours.', 2800); await table.attendre(1);
      } else {
        table.dire('', 0); await regie.fondu(1, 0.6); $('#rouge').style.opacity = '0'; await crier();
        await demander(victoires ? `${d.perdu}\nTu l’avais battu ${victoires} fois.` : d.perdu, 'Recommencer');
        table.cible = null; s.debut(vu); await regie.fondu(0, 1); return;
      }
    }
  }
  void demarrer<EnFace>({
    regles: { jeu: d.jeu, joueurs: 1, entrer: d.entrer },
    table: r => { const t = d.table(r), charger = t.charger.bind(t); t.charger = async (reduit, avance) => { await charger(reduit, k => avance(k * 0.97)); s = await d.spectacle(t); t.vivre = (x, dt, l) => s.vivre(x, dt, l); avance(1); }; return t; }, vue: 'jeu', champ: 60,
    pret: x => { ({ regie, ui, table } = x); table.ui = ui; e = regles.nouvelle(2, alea).e; vu = regles.vue(e, 0); s.debut(vu); afficher(); },
    accueil: () => table.dire(d.accueil(nomGarde()), 2600),
    jouer: async () => { table.dire(d.conseil, 4200); await table.attendre(2.4); for (;;) await serie(); },
    essai: () => ({ e, s, vu }),
  });
}
