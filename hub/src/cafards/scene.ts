// Les Cafards, tels qu'on les voit : les cartes, les annonces, les bêtes. Aucune règle ici.
import * as THREE from 'three';
import { CACHEE, eventail, Paquet, tenirEventail, type Carte, type Lieu } from '../cartes';
import { v, type P3 } from '../cuisson';
import type { Ligne } from '../ensemble/salle';
import type { Morceau } from '../etabli';
import type { Hote, Spectacle } from '../hote';
import type { Objet as Zone } from '../interface';
import { BETES, cibles, combien, danger, mortel, UNE, type Etat, type Evenement } from '../multi/cafards';
import { son } from '../son';

const DOS = 6, PLURIEL = ['cafards', 'rats', 'mouches', 'araignées', 'scorpions', 'chauves-souris'], NOMBRES = ['', 'un', 'deux', 'trois', 'quatre'];
const majuscule = (t: string): string => t[0].toUpperCase() + t.slice(1);
export type PlanCafards = Record<'vrai' | 'faux' | 'insecte', [number, number]>;

export class SceneCafards implements Spectacle<Etat> {
  private mains: Carte[][] = [];
  private prises: Carte[][] = [];
  private pile: Carte[] = [];
  private offerte: Carte | null = null;
  private readonly jetons: Record<'vrai' | 'faux', Morceau>;
  /** Ce qu'on dit en ce moment, pour le petit écran. */
  private dite: { de: number; dit: number } | null = null;

  private constructor(private readonly h: Hote, private readonly paquet: Paquet, private readonly plan: PlanCafards) {
    const { vrai, faux } = plan; this.jetons = { vrai: h.morceau('vrai', vrai, 0.17, 0.10), faux: h.morceau('faux', faux, 0.17, 0.10) };
    for (const x of ['vrai', 'faux', 'insecte']) h.objets[x].removeFromParent();
    this.ranger();
  }
  static async monter(h: Hote, plan: PlanCafards): Promise<SceneCafards> { return new SceneCafards(h, await Paquet.charger(h, 'cafards/cartes.webp', DOS), plan); }

  // ---------- où sont les choses
  private ranger(): void { (['vrai', 'faux'] as const).forEach((x, i) => this.h.placer(this.jetons[x], v(0.60 + 0.16 * i, -0.08 - 0.05 * i, 0))); }
  private lieuPile(i: number): Lieu { return { p: [-0.50, -0.35, 0.004 + 0.0018 * i], tour: 0.22 + 0.05 * Math.sin(i * 7), dos: true, taille: 0.8 }; }
  /** La carte dont on parle, devant celui qui doit répondre. */
  private lieuOffre(a: number): Lieu { return { p: this.h.pt(a, 0, a === this.h.moi ? 0.13 : 0.08, 0.004), tour: a === this.h.moi ? 0 : this.h.face(a) + 0.12, dos: true, taille: 1.15 }; }
  /** Les bêtes ramassées, une colonne par bête, tournées vers nous pour qu'on puisse compter. */
  private lieuPrise(s: number, l: readonly number[], i: number): Lieu {
    const sortes = [...new Set(l)], c = sortes.indexOf(l[i]), rang = l.slice(0, i).filter(x => x === l[i]).length, { h } = this, moi = s === h.moi, serre = sortes.length > 4 ? 0.85 : 1;
    const [x, y] = h.pt(s, 0, moi ? 0.31 : h.n === 2 ? 0.37 : 0.40), k = (c - (sortes.length - 1) / 2) * (moi ? 0.105 : 0.108) * serre;
    return { p: [x + k, y - rang * 0.034, 0.004 + 0.002 * rang + 0.0005 * c], tour: 0, taille: moi ? 0.86 : 0.92 };
  }

  debut(e: Etat): void { this.poserTout({ ...e, mains: e.mains.map(() => []), prises: e.prises.map(() => []), offre: null }); }
  remettre(e: Etat): void { this.poserTout(e); this.tenir(e); }
  oublier(s: number): void { for (const c of [...this.mains[s].splice(0), ...this.prises[s].splice(0)]) this.h.retirer(c); }
  private poserTout(e: Etat): void {
    this.rangement = null;
    for (const c of [...this.mains.flat(), ...this.prises.flat(), ...this.pile, ...(this.offerte ? [this.offerte] : [])]) this.h.retirer(c);
    const { paquet, h } = this; this.offerte = null; this.dite = null; this.ranger();
    this.mains = e.mains.map((l, s) => l.map((x, i) => paquet.creer(x, eventail(h, s, i, l.length))));
    this.prises = e.prises.map((l, s) => l.map((x, i) => paquet.creer(x, this.lieuPrise(s, l, i))));
    this.pile = Array.from({ length: Math.min(12, e.pile.length) }, (_, i) => paquet.creer(CACHEE, this.lieuPile(i)));
    if (e.offre) { this.offerte = paquet.creer(e.offre.carte, this.lieuOffre(e.offre.a)); this.dite = e.offre; }
  }
  private tenir(e: Etat): void { for (let s = 0; s < this.h.n; s++) if (!e.mort[s]) tenirEventail(this.h, s, e.mains[s].length > 0); }

  titre(e: Etat): [string, string] { return this.dite ? [`${this.h.nom(this.dite.de)} : ${UNE[this.dite.dit]}`, ''] : [`${mortel(e.n)} pareils = mort`, '']; }
  ligne(e: Etat, s: number): Ligne { const m = mortel(e.n); return { reste: Math.max(0, m - danger(e.prises[s])), max: m, mort: e.mort[s] }; }

  // ---------- mise en scène
  async jouer(brut: { quoi: string }, e: Etat): Promise<void> {
    const ev = brut as Evenement, { h, paquet } = this, { moi } = h;
    switch (ev.quoi) {
      case 'distribue': {
        for (let i = 0; i < ev.mains[0].length; i++) for (let s = 0; s < h.n; s++) {
          const c = paquet.creer(ev.mains[s][i], this.lieuPile(12)); this.mains[s].push(c); son.carte(); void paquet.bouger(c, eventail(h, s, i, ev.mains[s].length), 0.45, 0.12); await h.attendre(0.075);
        }
        await h.attendre(0.4); this.tenir(e); h.attention(ev.premier); h.dire(h.phrase(ev.premier, 'Tu commences.', 'commence.'), 2200); await h.attendre(1); return;
      }
      case 'donne': {
        const [c] = this.mains[ev.de].splice(ev.i, 1); c.montrer(ev.carte); this.offerte = c; this.dite = ev; h.attention(ev.a);
        await paquet.porter(ev.de, c, this.lieuOffre(ev.a), 0.55);
        await this.annoncer(ev.de, ev.a, ev.dit, ev.bluff);
        const l = this.mains[ev.de];
        if (ev.pioche !== null) { const p = paquet.creer(ev.pioche, this.lieuPile(12)); l.splice(ev.i, 0, p); son.carte(); }
        l.forEach((x, i) => void paquet.bouger(x, eventail(h, ev.de, i, l.length), 0.4, ev.pioche !== null && i === ev.i ? 0.08 : 0));
        while (this.pile.length > e.pile.length) h.retirer(this.pile.pop()!);
        await h.attendre(0.45); return;
      }
      case 'regarde': {
        const c = this.offerte!, a = h.acteur(ev.qui); h.attention(ev.qui); h.dire(h.phrase(ev.qui, 'Tu regardes la carte.', 'regarde la carte, et ne dit rien.'), 3000); c.montrer(ev.carte); son.carte();
        if (ev.qui === moi) await paquet.bouger(c, { p: h.pt(moi, 0, 0.40, 0.20), tour: 0, pente: 0.95, taille: 1.15 }, 0.5);
        else { const { avant, oeil } = a.visage(), p = oeil.clone().addScaledVector(avant, 0.26); await paquet.bouger(c, { p: [p.x, -p.z, p.y - 0.12], tour: h.face(ev.qui), pente: 1.15, taille: 0.86 }, 0.6); await h.attendre(1.1); await paquet.bouger(c, this.lieuOffre(ev.qui), 0.5); }
        return;
      }
      case 'passe': { const c = this.offerte!; this.dite = ev; h.attention(ev.a); await paquet.porter(ev.de, c, this.lieuOffre(ev.a), 0.5); await this.annoncer(ev.de, ev.a, ev.dit, ev.bluff); return; }
      case 'verdict': return this.juger(ev, e);
      case 'mort': return this.envahir(ev.qui, e);
    }
  }
  private async annoncer(de: number, a: number, dit: number, bluff: boolean): Promise<void> {
    const { h } = this; h.dire(de === h.moi ? `« C’est ${UNE[dit]}. »` : `${h.nom(de)}${h.n > 2 ? `, à ${a === h.moi ? 'toi' : h.nom(a)}` : ''} : « C’est ${UNE[dit]}. »`, a === h.moi ? 0 : 3600);
    if (de !== h.moi) { await h.attendre(0.5); await h.trahir(bluff); } await h.attendre(0.6);
  }
  private async juger(ev: Extract<Evenement, { quoi: 'verdict' }>, e: Etat): Promise<void> {
    const { h, paquet } = this, c = this.offerte!, n = mortel(h.n), juste = ev.perdant === ev.de, p = ev.perdant; this.offerte = null;
    h.attention(ev.qui); h.dire(ev.qui === h.moi ? `« C’est ${ev.vrai ? 'vrai' : 'faux'}. »` : `${h.nom(ev.qui)} : « C’est ${ev.vrai ? 'vrai' : 'faux'}. »`, 2400); son.poser(); await h.attendre(1.2);
    const l = this.lieuOffre(ev.qui); await paquet.retourner(c, ev.carte, { ...l, tour: 0, dos: false }); son.grouiller(); await h.attendre(0.5);
    h.dire(`${majuscule(UNE[ev.carte])}. ${juste ? h.phrase(ev.qui, 'Tu avais raison.', 'avait raison.') : h.phrase(ev.qui, 'Tu t’es trompé.', 's’est trompé.')}`, 3000); h.attention(p); await h.attendre(1.3);
    // la carte va devant le perdant, les autres se serrent
    const devant = [...this.prises[p], c], valeurs = devant.map(x => x.valeur); this.prises[p] = devant; this.dite = null;
    devant.forEach((x, i) => { if (x !== c) void paquet.bouger(x, this.lieuPrise(p, valeurs, i), 0.35); });
    son.carte(); await paquet.bouger(c, this.lieuPrise(p, valeurs, devant.length - 1), 0.5, 0.05);
    const k = ev.combien;
    if (k < n) h.dire(k === n - 1 ? h.phrase(p, `${majuscule(NOMBRES[k])} ${PLURIEL[ev.carte]} devant toi. Encore un${ev.carte === 1 || ev.carte === 0 || ev.carte === 4 ? '' : 'e'}, et c’est fini.`, `a ${NOMBRES[k]} ${PLURIEL[ev.carte]}. Encore ${ev.carte === 1 || ev.carte === 0 || ev.carte === 4 ? 'un' : 'une'}, et c’est fini.`) : h.phrase(p, 'La carte est pour toi.', 'garde la carte.'), 2800);
    await h.attendre(1.2); void e;
  }
  /** Quatre pareilles : tout ce qui rampe dans la pièce vient le chercher. */
  private async envahir(s: number, e: Etat): Promise<void> {
    const { h } = this, { moi } = h, but = s === moi ? v(...h.pt(moi, 0, 0.98, 0.10)) : v(...h.pt(s, 0, 0.86, 0)); if (this.offerte) { h.retirer(this.offerte); this.offerte = null; } this.dite = null;
    h.attention(s); h.dire(h.phrase(s, 'Ils t’ont trouvé.', 'ne bouge plus. Ils arrivent.'), 3000); son.grouiller();
    const nuee = Array.from({ length: s === moi ? 34 : 24 }, (_, i) => {
      const a = Math.random() * Math.PI * 2, m = h.morceau('insecte', this.plan.insecte, 0.05, 0.08), de = v(Math.cos(a) * 0.98, Math.sin(a) * 0.72, 0.001), fin = but.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.42, 0, (Math.random() - 0.5) * 0.10));
      h.placer(m, de); m.o.scale.setScalar(1.15 + Math.random() * 0.9); return { m, de, fin, part: i * 0.035 + Math.random() * 0.25, courbe: (Math.random() - 0.5) * 0.5, pas: Math.random() * 9 };
    });
    await h.regie.animer(2.6, k => {
      for (const { m, de, fin, part, courbe, pas } of nuee) {
        const x = Math.min(1, Math.max(0, (k * 2.6 - part) / 1.25)), d = fin.clone().sub(de), avant = m.o.position.clone(), p = de.clone().addScaledVector(d, x).add(new THREE.Vector3(d.z, 0, -d.x).multiplyScalar(courbe * Math.sin(Math.PI * x))); p.x += 0.006 * Math.sin(k * 60 + pas);
        h.placer(m, p); const w = p.clone().sub(avant); if (w.lengthSq() > 1e-8) m.o.rotation.y = Math.atan2(-w.x, -w.z); m.o.visible = m.ombre.visible = x < 1 || s === moi;
      }
    });
    son.grouiller();
    for (const c of [...this.mains[s].splice(0), ...this.prises[s].splice(0)]) h.retirer(c);
    await h.tuer(s, false); for (const { m } of nuee) h.retirer(m);
    // ses cartes sont retournées dans la pile, et ceux qui en manquaient repiochent
    if (!e.fin) { this.mains.forEach((l, x) => { while (l.length < e.mains[x].length) { const c = this.paquet.creer(e.mains[x][l.length], this.lieuPile(6)); l.push(c); } l.forEach((c, i) => { c.montrer(e.mains[x][i]); void this.paquet.bouger(c, eventail(h, x, i, l.length), 0.4); }); }); }
  }

  // ---------- à nous
  /** Range les six cartes parmi lesquelles on choisissait quoi dire. */
  private rangement: (() => Promise<void>) | null = null;
  async renoncer(): Promise<void> {
    const { h } = this, l = this.mains[h.moi]; await this.rangement?.(); this.rentrerJetons();
    l.forEach((c, i) => void this.paquet.bouger(c, eventail(h, h.moi, i, l.length), 0.2)); await h.attendre(0.2);
  }
  private rentrerJetons(): void { void this.h.voler(this.jetons.vrai, v(0.60, -0.08, 0), 0.4, 0.04); void this.h.voler(this.jetons.faux, v(0.76, -0.13, 0), 0.4, 0.04); }
  choisir(e: Etat, envoyer: (a: unknown) => void): void { if (e.phase === 'repondre') this.repondre(e, envoyer); else if (e.phase === 'passer') this.viser(e, -1, envoyer); else this.prendre(e, envoyer); }
  private zoneCarte(c: Carte, nom: string, action: () => void, style: Zone['style'] = 'muet', aide = ''): Zone {
    const { x, y, z } = c.o.position; return { nom, centre: [x, -z, y], taille: [0.112, 0.12, 0.11], style, action, survol: k => { this.h.lever(c, k === 1); if (k && aide) this.h.dire(aide, 0); } };
  }
  private prendre(e: Etat, envoyer: (a: unknown) => void): void {
    const { h } = this; h.dire('Choisis une carte à refiler.', 0);
    h.ui.poser(this.mains[h.moi].map((c, i) => this.zoneCarte(c, majuscule(BETES[c.valeur]), () => { son.carte(); this.viser(e, i, envoyer); })));
  }
  /** À qui ? À deux, la question ne se pose pas. */
  private viser(e: Etat, i: number, envoyer: (a: unknown) => void): void {
    const { h } = this, l = cibles(e, h.moi), retour = i < 0 ? undefined : { texte: 'Autre carte', action: () => { this.sortir(i, false); this.prendre(e, envoyer); } };
    if (i >= 0) this.sortir(i, true);
    if (l.length === 1) { void this.pretendre(e, i, l[0], envoyer); return; }
    h.dire('À qui la donnes-tu ?', 0); h.ui.poser(l.map(s => ({ nom: h.nom(s), ...h.zone(s), style: 'dedans' as const, action: () => void this.pretendre(e, i, s, envoyer) })), retour);
  }
  private sortir(i: number, oui: boolean): void { const { h } = this, l = this.mains[h.moi], x = eventail(h, h.moi, i, l.length); void this.paquet.bouger(l[i], oui ? { ...x, p: [x.p[0], x.p[1] + 0.05, x.p[2] + 0.05] } : x, 0.2); }
  /** Six petites cartes montent devant nous : laquelle va-t-on nommer ? La vraie, ou une autre. */
  private async pretendre(e: Etat, i: number, a: number, envoyer: (a: unknown) => void): Promise<void> {
    const { h, paquet } = this, vraie = i < 0 ? this.offerte!.valeur : this.mains[h.moi][i].valeur, lieu = (k: number, haut: boolean): Lieu => ({ p: h.pt(h.moi, (k - 2.5) * 0.122, 0.43, haut ? 0.13 : -0.16), tour: -0.03 * (k - 2.5), pente: 0.72 }), choix = BETES.map((_, k) => paquet.creer(k, lieu(k, false)));
    const main = this.mains[h.moi], cacher = (oui: boolean): void => main.forEach((c, k) => { const l = eventail(h, h.moi, k, main.length); c.o.visible = true; void paquet.bouger(c, oui ? { ...l, p: [l.p[0], l.p[1] - 0.22, -0.20] } : l, 0.3).then(() => { c.o.visible = !oui; }); });
    const c0 = this.offerte; let garde: Lieu | null = null;
    await h.ui.scene(async () => { h.ui.poser([]); cacher(true); if (i < 0) { garde = this.lieuOffre(h.moi); await paquet.bouger(c0!, garde, 0.3); } choix.forEach((c, k) => void paquet.bouger(c, lieu(k, true), 0.34)); son.carte(); await h.attendre(0.36); });
    const finir = this.rangement = async (): Promise<void> => { this.rangement = null; choix.forEach((c, k) => void paquet.bouger(c, lieu(k, false), 0.25)); cacher(false); await h.attendre(0.3); choix.forEach(c => h.retirer(c)); };
    h.dire(`C’est ${UNE[vraie]}. Que lui dis-tu ?`, 0);
    h.ui.poser(choix.map((c, k) => this.zoneCarte(c, k === vraie ? `${majuscule(UNE[k])} (vrai)` : majuscule(UNE[k]), () => { void h.ui.scene(async () => { h.ui.poser([]); h.dire(''); await finir(); }).then(() => envoyer(i < 0 ? { faire: 'passer', a, dit: k } : { faire: 'donner', i, a, dit: k })); }, 'muet', `« C’est ${UNE[k]}. » ${k === vraie ? 'La vérité.' : 'Un mensonge.'}`)),
      { texte: 'Annuler', action: () => { void h.ui.scene(async () => { h.ui.poser([]); await finir(); }).then(() => (i < 0 && cibles(e, h.moi).length > 1 ? this.viser(e, i, envoyer) : i < 0 ? this.pretendre(e, i, a, envoyer) : this.prendre(e, envoyer))); } });
  }
  private repondre(e: Etat, envoyer: (a: unknown) => void): void {
    const { h } = this, o = e.offre!, c = this.offerte!, peut = e.mort.some((m, s) => !m && s !== h.moi && !o.vus.includes(s)), k = combien(e.prises[h.moi], o.dit);
    const place: Record<'vrai' | 'faux', P3> = { vrai: h.pt(h.moi, -0.23, 0.13), faux: h.pt(h.moi, 0.23, 0.13) }, finir = (a: unknown): void => { h.ui.poser([]); h.dire(''); this.rentrerJetons(); envoyer(a); };
    for (const x of ['vrai', 'faux'] as const) void h.voler(this.jetons[x], v(...place[x]), 0.35, 0.05).then(() => son.poser());
    h.dire(`${h.nom(o.de)} : « C’est ${UNE[o.dit]}. »${k ? ` Tu en as déjà ${NOMBRES[k]}${k === 1 && [2, 3, 5].includes(o.dit) ? 'e' : ''}.` : ''}`, 0);
    const jeton = (x: 'vrai' | 'faux', aide: string): Zone => ({ nom: x === 'vrai' ? 'C’est vrai' : 'C’est faux', centre: [place[x][0], place[x][1], 0.013], taille: [0.14, 0.08, 0.03], style: 'dessus', action: () => finir({ faire: 'dire', vrai: x === 'vrai' }), survol: s => { h.lever(this.jetons[x], s === 1); if (s) h.dire(aide, 0); } });
    h.ui.poser([jeton('vrai', 'Tu le crois. Si c’est bien ça, il garde la carte. Sinon, elle est pour toi.'), jeton('faux', 'Tu dis qu’il ment. S’il a menti, il garde la carte. Sinon, elle est pour toi.'),
      ...(peut ? [{ ...this.zoneCarte(c, 'Regarder', () => finir({ faire: 'regarder' }), 'dedans'), survol: (s: number) => { h.lever(c, s === 1); if (s) h.dire('Tu regardes la carte en secret, puis tu la refiles à quelqu’un d’autre.', 0); } }] : [])]);
  }

  vivre(_t: number, _dt: number, l: number): void { this.paquet.eclairer(l); }
}
