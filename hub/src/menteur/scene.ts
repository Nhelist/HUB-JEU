// Le Menteur, tel qu'on le voit : les cartes, la figure demandée, un revolver par joueur. Aucune règle ici.
import * as THREE from 'three';
import { CACHEE, eventail, Paquet, tenirEventail, type Carte, type Lieu } from '../cartes';
import { v, type P3 } from '../cuisson';
import type { Ligne } from '../ensemble/salle';
import type { Morceau } from '../etabli';
import type { Hote, Spectacle } from '../hote';
import type { Objet as Zone } from '../interface';
import { bonne, CHAMBRES, derniere, doitAccuser, FIGURES, PLURIEL, POSE, type Etat, type Evenement } from '../multi/menteur';
import { son } from '../son';

const DOS = 4, NOMBRES = ['', 'Une', 'Deux', 'Trois'], majuscule = (t: string): string => t[0].toUpperCase() + t.slice(1);
/** « Deux rois. » */
const pose = (n: number, f: number): string => `${f === 1 ? NOMBRES[n] : n === 1 ? 'Un' : NOMBRES[n]} ${n === 1 ? FIGURES[f] : PLURIEL[f]}`;
interface Arme extends Morceau { barillet: THREE.Group; cran: number }

export class SceneMenteur implements Spectacle<Etat> {
  private mains: Carte[][] = [];
  private poses: { de: number; cartes: Carte[] }[] = [];
  private armes: Arme[] = [];
  private figure: Carte | null = null;

  private constructor(private readonly h: Hote, private readonly paquet: Paquet, private readonly plan: P3) { for (const x of ['revolver', 'barillet']) h.objets[x].removeFromParent(); }
  static async monter(h: Hote, plan: P3): Promise<SceneMenteur> { return new SceneMenteur(h, await Paquet.charger(h, 'menteur/cartes.webp', DOS), plan); }

  // ---------- où sont les choses
  private creerArme(s: number, tirs: number): Arme {
    const { h, plan: [x, y, z] } = this, m = h.morceau('revolver', [x, y], 0.24, 0.12), corps = m.o.children[0], barillet = new THREE.Group(), b = h.objets['barillet'].clone(), axe = v(0, 0.004, z);
    b.position.copy(v(-x, -y - 0.004, -z)); barillet.position.copy(axe); barillet.add(b); m.o.add(barillet); void corps;
    const a = Object.assign(m, { barillet, cran: tirs }); barillet.rotation.x = tirs * Math.PI / 3;
    h.placer(a, v(...h.pt(s, h.flanc(s) * -(s === h.moi ? 0.44 : 0.27), s === h.moi ? 0.42 : 0.56))); a.o.rotation.y = h.face(s) + h.flanc(s) * 0.35 + (h.flanc(s) < 0 ? Math.PI * 0.62 : Math.PI * 0.38); a.ombre.rotation.z = a.o.rotation.y; return a;
  }
  private lieuPaquet(i = 0): Lieu { return { p: [0, 0.03, 0.02 + 0.002 * i], tour: 0, dos: true }; }
  /** Les cartes posées s'empilent au milieu, un peu de travers, du côté de celui qui les a posées. */
  private lieuPose(de: number, i: number, n: number, rang: number): Lieu { const { h } = this, k = i - (n - 1) / 2; const [x, y] = h.pt(de, 0, 0.045); return { p: [x + k * 0.055 + 0.02 * Math.sin(rang * 5), y * 0.7 - 0.13 + 0.012 * Math.cos(rang * 3), 0.004 + 0.0022 * (rang % 10) + 0.001 * i], tour: -0.10 * k + 0.16 * Math.sin(rang * 9), dos: true }; }
  private lieuFigure(haut = true): Lieu { return { p: [0, 0.07, haut ? 0.108 : -0.12], tour: 0, pente: 1.32, taille: 1.12 }; }

  debut(e: Etat): void { this.poserTout({ ...e, mains: e.mains.map(() => []), tas: [], tirs: e.tirs.map(() => 0) }); this.figure!.o.visible = false; }
  remettre(e: Etat): void { this.poserTout(e); this.tenir(e); }
  oublier(s: number): void { for (const c of this.mains[s].splice(0)) this.h.retirer(c); const a = this.armes[s]; a.o.visible = a.ombre.visible = false; }
  private poserTout(e: Etat): void {
    const { h, paquet } = this; this.balayer(); for (const a of this.armes) h.retirer(a); if (this.figure) h.retirer(this.figure);
    this.armes = e.tirs.map((t, s) => { const a = this.creerArme(s, t); h.noter(a, `${h.phrase(s, 'Ton revolver', '').trim() === 'Ton revolver' ? 'Ton revolver' : `Le revolver de ${h.nom(s) === 'Lui' ? 'ton adversaire' : h.nom(s)}`} : une balle, six chambres.`); a.o.visible = a.ombre.visible = !e.mort[s]; return a; });
    this.mains = e.mains.map((l, s) => l.map((x, i) => paquet.creer(x, eventail(h, s, i, l.length))));
    this.poses = e.tas.map((p, r) => ({ de: p.de, cartes: p.cartes.map((x, i) => paquet.creer(x, this.lieuPose(p.de, i, p.cartes.length, r))) }));
    this.figure = paquet.creer(e.demande, this.lieuFigure(), true); this.figure.montrer(e.demande);
  }
  private balayer(): void { for (const c of [...this.mains.flat(), ...this.poses.flatMap(p => p.cartes)]) this.h.retirer(c); this.mains = this.mains.map(() => []); this.poses = []; }
  private tenir(e: Etat): void { for (let s = 0; s < this.h.n; s++) if (!e.mort[s]) tenirEventail(this.h, s, e.mains[s].length > 0); }

  titre(e: Etat): [string, string] { const p = derniere(e); return [`Que des ${PLURIEL[e.demande]}`, p ? `+${p.cartes.length}` : '']; }
  ligne(e: Etat, s: number): Ligne { return { reste: CHAMBRES - e.tirs[s], max: CHAMBRES, mort: e.mort[s] }; }

  // ---------- mise en scène
  async jouer(brut: { quoi: string }, e: Etat): Promise<void> {
    const ev = brut as Evenement, { h, paquet } = this, { moi } = h;
    switch (ev.quoi) {
      case 'manche': {
        const restes = [...this.mains.flat(), ...this.poses.flatMap(p => p.cartes)]; for (let s = 0; s < h.n; s++) if (!e.mort[s]) tenirEventail(h, s, false);
        if (restes.length) { son.carte(); await Promise.all([...restes.map((c, i) => (c.montrer(CACHEE), paquet.bouger(c, this.lieuPaquet(i), 0.4))), paquet.bouger(this.figure!, this.lieuFigure(false), 0.35)]); this.balayer(); }
        else if (ev.manche === 1) { h.dire('Une balle chacun.', 2400); for (const a of this.armes) { son.barillet(); const de = a.barillet.rotation.x; void h.regie.animer(1.1, k => { a.barillet.rotation.x = de + (1 - (1 - k) ** 3) * Math.PI * 10; }); await h.attendre(0.22); } await h.attendre(1.1); }
        const la = ev.mains.flatMap((l, s) => (l.length ? [s] : []));
        for (let i = 0; i < ev.mains[la[0]].length; i++) for (const s of la) { const c = paquet.creer(ev.mains[s][i], this.lieuPaquet()); this.mains[s].push(c); son.carte(); void paquet.bouger(c, eventail(h, s, i, ev.mains[s].length), 0.42, 0.10); await h.attendre(0.07); }
        const f = this.figure!; f.montrer(ev.demande); paquet.poser(f, this.lieuFigure(false)); f.o.visible = true; await h.attendre(0.3); this.tenir(e); son.poser(); void paquet.bouger(f, this.lieuFigure(), 0.5);
        h.attention(ev.premier); h.dire(`Cette fois, on ne pose que des ${PLURIEL[ev.demande]}. ${h.phrase(ev.premier, 'Tu commences.', 'commence.')}`, 3600); await h.attendre(1.6); return;
      }
      case 'pose': {
        const l = this.mains[ev.de], cartes = ev.i.map((i, k) => { const c = l[i]; if (c.valeur !== ev.cartes[k]) c.montrer(ev.cartes[k]); return c; }), rang = this.poses.length; this.mains[ev.de] = l.filter(c => !cartes.includes(c)); this.poses.push({ de: ev.de, cartes });
        await paquet.porter(ev.de, cartes, cartes.map((_, i) => this.lieuPose(ev.de, i, cartes.length, rang)), 0.5); this.mains[ev.de].forEach((c, i, t) => void paquet.bouger(c, eventail(h, ev.de, i, t.length), 0.35));
        if (!this.mains[ev.de].length) tenirEventail(h, ev.de, false);
        h.dire(`${ev.de === moi ? '' : `${h.nom(ev.de)} : `}« ${pose(ev.combien, e.demande)}. »`, 3600); h.attention(ev.a); if (ev.de !== moi) { await h.attendre(0.4); await h.trahir(ev.bluff); } await h.attendre(0.7); return;
      }
      case 'accuse': {
        const p = this.poses.at(-1)!; h.attention(ev.de); h.dire(ev.qui === moi ? '« Menteur. »' : `${h.nom(ev.qui)} : « Menteur. »`, 2400); son.poser(); await h.attendre(1.2);
        await Promise.all(p.cartes.map((c, i) => h.attendre(i * 0.35).then(() => paquet.retourner(c, ev.cartes[i], { p: [(i - (p.cartes.length - 1) / 2) * 0.150, -0.16, 0.045 + 0.001 * i], tour: 0, pente: 0.30, taille: 1.2 })))); await h.attendre(0.6);
        h.dire(`${ev.menti ? h.phrase(ev.de, 'Tu as menti.', 'a menti.') : h.phrase(ev.de, 'Tu disais vrai.', 'disait vrai.')} ${h.phrase(ev.perdant, 'À toi le canon.', 'prend son revolver.')}`, 3200); h.attention(ev.perdant); await h.attendre(1.5); return;
      }
      case 'tir': return this.tirer(ev, e);
      case 'mort': { for (const c of this.mains[ev.qui].splice(0)) h.retirer(c); await h.tuer(ev.qui, true); return; }
    }
  }
  private async tirer(ev: Extract<Evenement, { quoi: 'tir' }>, e: Etat): Promise<void> {
    const { h } = this, a = this.armes[ev.qui], acteur = h.acteur(ev.qui), moi = ev.qui === h.moi, rouge = document.querySelector<HTMLElement>('#rouge')!, { malaise } = h.regie; void e;
    // il lâche ses cartes, qui retombent à plat devant lui
    tenirEventail(h, ev.qui, false); h.regie.malaise = 1; void h.cadrer(ev.qui);
    if (!moi) this.mains[ev.qui].forEach((c, i) => { const [x, y] = eventail(h, ev.qui, i, this.mains[ev.qui].length).p; void this.paquet.bouger(c, { p: [x, y, 0.004 + 0.002 * i], tour: h.face(ev.qui) + 0.2 * (i - 2), dos: true, taille: 0.86 }, 0.3); });
    await h.seViser(acteur, a, this.plan[2], async () => {
      h.dire(ev.tirs === CHAMBRES ? 'La dernière chambre.' : `Chambre ${ev.tirs} sur ${CHAMBRES}.`, 0); await h.attendre(0.5);
      son.armer(); const de = a.barillet.rotation.x; await h.regie.animer(0.22, k => { a.barillet.rotation.x = de + k * Math.PI / 3; }); await h.attendre(0.7 + 0.18 * ev.tirs + Math.random() * 0.5);
      if (!ev.mortel) { son.clic(); h.sursauter(null); await h.attendre(0.55); h.dire(h.phrase(ev.qui, 'Rien. Tu respires encore.', 'respire encore.'), 2400); await h.attendre(0.4); return false; }
      son.tir(); h.eclat = 1; h.regie.trembler(moi ? 0.05 : 0.02); h.sursauter(ev.qui); const o = moi ? h.oeilDe(ev.qui) : acteur.visage().oeil;
      for (let i = 0; i < 26; i++) h.particule(o, new THREE.Vector3((Math.random() - 0.5) * 1.8, Math.random() * 1.6, (Math.random() - 0.5) * 1.8), true);
      if (moi) { rouge.style.opacity = '.95'; son.acouphene(); void h.regie.animer(2.4, k => { rouge.style.opacity = String(0.95 * (1 - k)); }); }
      return true;
    });
    h.regie.malaise = malaise; if (!(moi && ev.mortel)) await h.cadrer(moi ? 0 : null);
  }

  // ---------- à nous
  /** Les cartes qu'on avait levées redescendent dans la main. */
  async renoncer(): Promise<void> { const { h } = this, l = this.mains[h.moi]; l.forEach((c, i) => void this.paquet.bouger(c, eventail(h, h.moi, i, l.length), 0.16)); await h.attendre(0.16); }
  choisir(e: Etat, envoyer: (a: unknown) => void): void {
    const { h, paquet } = this, { moi } = h, l = this.mains[moi], choisies = new Set<number>(), p = derniere(e), tas = this.poses.at(-1), force = doitAccuser(e, moi), f = PLURIEL[e.demande];
    const finir = (a: unknown): void => { h.ui.poser([]); h.dire(''); envoyer(a); };
    const lever = (i: number): void => { const x = eventail(h, moi, i, l.length), oui = choisies.has(i); void paquet.bouger(l[i], oui ? { ...x, p: [x.p[0], x.p[1] + 0.045, x.p[2] + 0.045] } : x, 0.16); };
    const phrase = (): string => {
      if (force) return `${h.nom(p!.de)} n’a plus de cartes. Tu dois l’accuser.`;
      const n = choisies.size, faux = [...choisies].filter(i => !bonne(e, l[i].valeur)).length;
      return !n ? `Pose des ${f}, vrais ou faux.${p ? ' Ou touche son tas pour l’accuser.' : ''}`.replace('vrais ou faux', e.demande === 1 ? 'vraies ou fausses' : 'vrais ou faux') : `${pose(n, e.demande)}, ${faux ? (faux === n && n > 1 ? 'tout est faux' : faux === n ? 'et c’est faux' : `dont ${faux === 1 ? 'une fausse carte' : `${faux} fausses`}`) : 'et c’est la vérité'}. Touche le milieu pour poser.`;
    };
    const montrer = (): void => {
      h.dire(phrase(), 0); const zones: Zone[] = [];
      if (!force) l.forEach((c, i) => { const [x, y, z] = eventail(h, moi, i, l.length).p; zones.push({ nom: majuscule(FIGURES[c.valeur]), centre: [x, y, z + 0.01], taille: [0.112, 0.12, 0.11], style: 'muet', etat: () => choisies.has(i), action: () => { if (choisies.has(i)) choisies.delete(i); else if (choisies.size < POSE) choisies.add(i); else { son.refus(); h.dire('Trois cartes au plus.'); return; } son.carte(); lever(i); montrer(); } }); });
      if (choisies.size) zones.push({ nom: 'Poser', centre: [0, -0.13, 0.02], taille: [0.30, 0.20, 0.06], style: 'dedans', action: () => finir({ faire: 'poser', i: [...choisies].sort((a, b) => a - b) }) });
      else if (tas) { const m = tas.cartes.reduce((s, c) => s.add(c.o.position), new THREE.Vector3()).divideScalar(tas.cartes.length); zones.push({ nom: 'Menteur', centre: [m.x, -m.z, 0.02], taille: [0.14 + 0.05 * tas.cartes.length, 0.19, 0.05], style: 'dedans', action: () => finir({ faire: 'menteur' }) }); }
      h.ui.poser(zones);
    };
    montrer();
  }

  vivre(_t: number, _dt: number, l: number): void { this.paquet.eclairer(l); }
}
