// Cinq Doigts à plusieurs : un gobelet devant chacun, une seule annonce au milieu.
import * as THREE from 'three';
import { v, type P3 } from '../cuisson';
import type { Objet as Zone } from '../interface';
import { enJeu, refusAnnonce, type Etat, type Evenement } from '../multi/doigts';
import { Ardoise, DE, fabriquerDe, facesDeDe, type Touche } from '../doigts/pieces';
import { compter, monte, type Annonce } from '../doigts/regles';
import type { PlanDoigts } from '../doigts/table';
import type { Acteur } from '../gestes';
import type { Membre } from '../membres';
import type { Morceau } from '../plateau';
import { son } from '../son';
import { Salle, type Ligne } from './salle';

const NOMBRES = ['', 'Un', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept', 'Huit', 'Neuf', 'Dix', 'Onze', 'Douze'];
const enMots = ({ nombre, face }: Annonce) => `${NOMBRES[nombre]} dé${nombre > 1 ? 's' : ''} de ${face}`;
const PLANCHE: P3 = [0, 0.02, 0.05];
interface Os extends Morceau { valeur: number }

export class TableDoigts extends Salle<Etat> {
  protected readonly source = { nom: 'doigts', groupes: ['gobelet', 'doigt', 'hachoir'], gains: { doigt: 3.4, hachoir: 3.2, gobelet: 2 }, pieces: ['ardoise', 'sonnette'] };
  private atelier!: PlanDoigts;
  private ardoise!: Ardoise;
  private readonly faces = facesDeDe();
  private readonly hachoir = new THREE.Group();
  private gobelets: Morceau[] = [];
  private des: Os[][] = [];
  private doigts: Morceau[][] = [];
  /** Pendant qu'on compte, l'écran montre le compte. */
  private annonce: (Annonce & { de: number }) | null = null;
  private compte: string | null = null;

  protected monter(plan: PlanDoigts): void {
    this.atelier = plan; this.graine = 5;
    for (const x of ['gobelet', 'doigt']) this.objets[x].removeFromParent();
    this.grouper(this.hachoir, v(...plan.hachoir, 0.05), this.objets['hachoir']); this.hachoir.add(this.creerOmbre(0.26, 0.05, -0.05)); this.hachoir.position.copy(v(...PLANCHE)); this.scene.add(this.hachoir);
    this.ardoise = new Ardoise(this.plan.ardoise); this.scene.add(this.ardoise.mesh);
  }

  // ---------- état
  debut(e: Etat): void { this.poserTout({ ...e, doigts: e.doigts.map(() => e.max), des: e.des.map(() => []), annonce: null }); }
  remettre(e: Etat): void { this.poserTout(e); for (const m of this.des[this.moi]) m.o.visible = m.ombre.visible = true; const l = this.des[this.moi]; l.forEach((m, i) => this.placer(m, this.placeDe(this.moi, i, l.length))); if (l.length) this.placer(this.gobelets[this.moi], this.cote(this.moi)); }
  private poserTout(e: Etat): void {
    for (const l of [this.gobelets, ...this.des, ...this.doigts]) for (const m of l) this.retirer(m);
    this.annonce = e.annonce; this.compte = null; this.des = e.des.map((l, s) => this.cacher(s, l.length ? l : []));
    this.gobelets = e.doigts.map((n, s) => { const [x, y, r] = this.atelier.gobelet, m = this.morceau('gobelet', [x, y], r * 2.5); this.placer(m, this.centre(s)); m.o.visible = m.ombre.visible = n > 0; if (s !== this.moi) m.o.scale.setScalar(0.92); return m; });
    this.doigts = e.doigts.map((n, s) => Array.from({ length: n }, (_, i) => { const m = this.doigt(s, i); this.placer(m, this.placeDoigt(s, i, e.max)); return m; }));
    e.doigts.forEach((n, s) => this.mutiler(s, e.max - n)); this.max = e.max; this.ardoise.ecrire(null, this.annonce ? enMots(this.annonce) : '', [], false);
  }
  private max = 5;
  /** La main sur laquelle le hachoir tombe : toujours la même. */
  private condamnee(s: number): { a: Acteur; b: Membre } { const a: Acteur = s === this.moi ? this.nous : this.invites.get(s)!; return { a, b: s === this.moi ? a.bras[1] : this.mainPour(a, this.placeDoigt(s, 4, 5)) }; }
  private mutiler(s: number, perdus: number): void { if (s === this.moi || this.invites.has(s)) this.condamnee(s).b.doigte.perdus = Math.max(0, perdus); }
  private centre(s: number): THREE.Vector3 { return v(...(s === this.moi ? [-0.05, -0.42, 0] as P3 : this.pt(s, 0, 0.45))); }
  private cote(s: number): THREE.Vector3 { return v(...(s === this.moi ? [-0.33, -0.27, 0] as P3 : this.pt(s, 0.235, 0.50))); }
  private placeDe(s: number, i: number, n: number): THREE.Vector3 { const k = (i - (n - 1) / 2) * (DE + (s === this.moi ? 0.026 : 0.014)); return v(...(s === this.moi ? [-0.05 + k, -0.42, DE / 2 + 0.001] as P3 : this.pt(s, -k, 0.44, DE / 2 + 0.001))); }
  private placeDoigt(s: number, i: number, max: number): THREE.Vector3 { return v(...(s === this.moi ? [-0.64 + i * 0.066, -0.47 - i * 0.012, 0] as P3 : this.pt(s, (i - (max - 1) / 2) * 0.056, 0.635))); }
  private doigt(s: number, i: number): Morceau { const m = this.morceau('doigt', this.atelier.doigt, 0.035, 0.095); m.o.rotation.y = (i - 2) * -0.10 + this.face(s); return m; }
  private os(valeur: number): Os { const o = fabriquerDe(this.faces, valeur), ombre = this.creerOmbre(DE * 1.35, DE * 1.35); this.scene.add(o, ombre); return { o, ombre, valeur }; }
  /** Les dés de quelqu'un, encore sous son gobelet. */
  private cacher(s: number, valeurs: number[]): Os[] { const c = this.centre(s); return valeurs.map((x, i) => { const m = this.os(x); this.placer(m, new THREE.Vector3(c.x + (i - (valeurs.length - 1) / 2) * 0.022, DE / 2, c.z)); m.o.visible = m.ombre.visible = false; return m; }); }

  titre(e: Etat): [string, string] { return this.compte !== null ? ['On compte', this.compte] : this.annonce ? [`${this.nom(this.annonce.de)} : ${this.annonce.nombre} dé${this.annonce.nombre > 1 ? 's' : ''} de ${this.annonce.face}`, ''] : [`${enJeu(e)} dés sur la table`, '']; }
  ligne(e: Etat, s: number): Ligne { return { reste: e.doigts[s], max: e.max, mort: !e.doigts[s] }; }

  // ---------- mise en scène
  async jouer(brut: { quoi: string }, e: Etat): Promise<void> {
    const ev = brut as Evenement, moi = this.moi;
    switch (ev.quoi) {
      case 'lance': {
        this.annonce = null; this.compte = null; this.ardoise.ecrire(null, '', [], false); this.attention(null);
        for (const l of this.des) for (const m of l.splice(0)) this.retirer(m);
        const la = ev.doigts.flatMap((n, s) => (n ? [s] : []));
        await Promise.all(la.map(s => this.voler(this.gobelets[s], this.centre(s), 0.42, 0.10, 0, false)));
        for (const s of la) if (s !== moi) this.tendre(s, this.sur(s));
        await this.attendre(0.25); son.gobelet();
        await this.regie.animer(1.05, k => { for (const s of la) { const g = this.gobelets[s].o, c = this.centre(s), a = Math.sin(Math.PI * k); g.rotation.z = Math.sin(k * 44 + s) * 0.16 * a; g.position.x = c.x + Math.sin(k * 38 + s * 2) * 0.035 * a; g.position.y = Math.abs(Math.sin(k * 30 + s)) * 0.02 * a; } });
        son.poser(); for (const s of la) this.tendre(s, null);
        this.des = ev.doigts.map((_, s) => (s === moi ? this.cacher(s, ev.des[s]) : []));
        if (ev.doigts[moi]) await this.decouvrir(moi);
        this.attention(ev.premier); this.dire(this.phrase(ev.premier, 'Tu parles en premier.', 'parle en premier.'), 2200); await this.attendre(0.6); return;
      }
      case 'annonce':
        this.annonce = { ...ev.annonce, de: ev.de }; son.craie(); this.ardoise.ecrire(null, enMots(ev.annonce), [], false); this.attention(ev.de);
        this.dire(ev.de === moi ? `« ${enMots(ev.annonce)}. »` : `${this.nom(ev.de)} : « ${enMots(ev.annonce)}. »`, 3600); await this.attendre(ev.de === moi ? 0.7 : 1.2); this.attention(ev.a); return;
      case 'verdict': return this.juger(ev);
      case 'mort': { const g = this.gobelets[ev.qui]; for (const m of [...this.doigts[ev.qui].splice(0), ...this.des[ev.qui].splice(0)]) this.retirer(m); g.o.visible = g.ombre.visible = false; if (ev.qui !== moi) await this.affaisser(ev.qui); void e; return; }
    }
  }
  private sur(s: number): P3 { const c = this.centre(s); return [c.x, -c.z, 0.13]; }
  private async decouvrir(s: number): Promise<void> {
    const l = this.des[s]; for (const m of l) m.o.visible = m.ombre.visible = true;
    son.de(); if (s !== this.moi) this.tendre(s, this.sur(s));
    await Promise.all([this.voler(this.gobelets[s], this.cote(s), 0.55, 0.16, 0, false), ...l.map((m, i) => this.voler(m, this.placeDe(s, i, l.length), 0.35, 0.01, (Math.random() - 0.5) * 0.3))]);
    this.tendre(s, null);
  }
  private async juger(ev: Extract<Evenement, { quoi: 'verdict' }>): Promise<void> {
    const moi = this.moi, { nombre, face } = ev.annonce, rouge = document.querySelector<HTMLElement>('#rouge')!;
    this.attention(ev.sur);
    if (ev.exact) { if (ev.de !== moi) { this.tendre(ev.de, [...this.plan.sonnette, 0.05]); await this.attendre(0.4); this.tendre(ev.de, null); } son.sonnette(); this.dire(this.phrase(ev.de, '« Exactement. »', 'fait sonner la cloche. « Exactement. »'), 2600); }
    else this.dire(ev.de === moi ? '« Menteur. »' : `${this.nom(ev.de)} : « Menteur. »`, 2400);
    await this.attendre(1.2);
    const autres = ev.des.flatMap((l, s) => (l.length && s !== moi ? [s] : []));
    void this.sePencher(true);
    for (const s of autres) { for (const m of this.des[s].splice(0)) this.retirer(m); this.des[s] = this.cacher(s, ev.des[s]); }
    await Promise.all(autres.map((s, i) => this.attendre(i * 0.18).then(() => this.decouvrir(s)))); await this.attendre(0.4);
    this.dire(`Il faut ${ev.exact ? 'pile ' : ''}${nombre} dé${nombre > 1 ? 's' : ''} de ${face}.`, 0); let n = 0; this.compte = '0';
    for (const s of [...autres, moi]) for (const m of this.des[s]) if (compter([m.valeur], face)) { this.compte = `${++n}`; son.de(); await this.voler(m, m.o.position.clone(), 0.26, 0.05); await this.attendre(0.12); m.o.children[0].position.y = 0.012; }
    await this.attendre(0.5); await this.sePencher(false);
    const tot = ev.compte ? `Il y en a ${ev.compte}.` : 'Il n’y en a aucun.', p = ev.perdant;
    if (p === null) {
      this.dire(`${tot} ${ev.regagne !== null ? this.phrase(ev.regagne, 'On te recoud un doigt.', 'récupère un doigt.') : this.phrase(ev.de, 'Tu as déjà tous tes doigts.', 'a déjà tous ses doigts.')}`, 3400);
      if (ev.regagne !== null) { const s = ev.regagne, i = this.doigts[s].length, m = this.doigt(s, i), fin = this.placeDoigt(s, i, this.max); m.o.position.copy(fin).y += 0.35; this.doigts[s].push(m); await this.voler(m, fin, 0.45, 0); son.poser(); this.mutiler(s, this.max - this.doigts[s].length); }
      await this.attendre(1.3); return;
    }
    this.dire(`${tot} ${this.phrase(p, 'Tu as tort. Ne bouge pas.', 'a tort, et tend la main.')}`, 3400); this.attention(p); await this.attendre(1.1);
    await this.couper(p, () => {
      this.regie.trembler(p === moi ? 0.04 : 0.012); if (p !== moi) { this.secouer(p, 0); return; }
      rouge.style.opacity = '.9'; if (!ev.doigts[p]) son.acouphene(); void this.regie.animer(1.6, k => { rouge.style.opacity = String(0.9 * (1 - k)); });
    });
    if (ev.doigts[p]) this.dire(this.phrase(p, `Il t’en reste ${ev.doigts[p]}.`, `en a encore ${ev.doigts[p]}.`), 2400);
  }
  private async couper(s: number, choc: () => void): Promise<void> {
    const m = this.doigts[s].pop(); if (!m) return;
    const h = this.hachoir, base = h.position.clone(), but = m.o.position.clone().add(v(0, 0, 0.055)), haut = but.clone().add(v(0, 0, 0.30)), ombre = h.getObjectByName('ombre')!, r = this.face(s) * 0.5, { a, b } = this.condamnee(s);
    this.offrir(a, b, m.o.position.clone().setY(0)); void this.attendre(0.4).then(() => { m.o.visible = m.ombre.visible = false; });
    son.metal(); ombre.visible = false;
    await this.regie.animer(0.7, k => { const x = k * k * (3 - 2 * k); h.position.lerpVectors(base, haut, x); h.position.y += Math.sin(Math.PI * x) * 0.10; h.rotation.y = r * x; h.rotation.z = 0.25 * x; });
    await this.attendre(0.35); await this.regie.animer(0.09, k => { h.position.lerpVectors(haut, but, k * k); h.rotation.z = 0.25 * (1 - k); });
    son.hacher(); m.o.visible = true; this.mutiler(s, this.max - this.doigts[s].length); choc(); void this.attendre(0.45).then(() => b.vers(null, 0.6, 0.05));
    for (let i = 0; i < 12; i++) this.particule(m.o.position, new THREE.Vector3((Math.random() - 0.5) * 0.7, 0.4 + Math.random() * 0.7, (Math.random() - 0.5) * 0.7), true);
    void this.voler(m, m.o.position.clone().add(v((Math.random() - 0.3) * 0.5, s === this.moi ? -0.5 : 0.7, -0.1)), 0.6, 0.28, 8).then(() => this.retirer(m));
    await this.regie.animer(0.6, k => { h.rotation.z = 0.05 * Math.exp(-7 * k) * Math.sin(45 * k); });
    await this.regie.animer(0.7, k => { const x = k * k * (3 - 2 * k); h.position.lerpVectors(but, base, x); h.position.y += Math.sin(Math.PI * x) * 0.22; h.rotation.y = r * (1 - x); }); son.poser(); ombre.visible = true;
  }

  // ---------- à nous
  choisir(e: Etat, envoyer: (a: unknown) => void): void {
    const { ui, moi } = this, a = e.annonce, finir = (x: unknown): void => { ui.poser([]); this.dire(''); envoyer(x); }, [sx, sy] = this.plan.sonnette;
    const base: Annonce | null = !a ? { nombre: 1, face: 2 } : a.face < 6 ? { nombre: a.nombre, face: a.face + 1 } : a.nombre < enJeu(e) ? { nombre: a.nombre + 1, face: 2 } : null, choix: Annonce = { ...(base ?? { nombre: 1, face: 2 }) };
    const cadrer = async (pres: boolean): Promise<void> => { const [p, c] = pres ? this.ardoise.vue() : this.plan.vues.jeu; this.regie.grosPlan = pres; await this.regie.aller({ par: [p], vers: [c], duree: 0.55, marche: false }, pres ? 58 : 60); };
    const principal = (): void => {
      const [, c] = this.ardoise.vue(), l: Zone[] = [];
      if (base) l.push({ nom: a ? 'Monter' : 'Annoncer', centre: c, taille: [0.42, 0.27, 0.08], style: 'dedans', action: () => void ui.scene(async () => { ui.poser([]); this.dire(''); await cadrer(true); composer(); }) });
      if (a) l.push(
        { nom: 'Menteur', ...this.zone(a.de), style: 'dedans', action: () => finir({ faire: 'contester', exact: false }), survol: k => this.dire(k ? `Menteur : tu crois qu’il y a moins de ${a.nombre} dé${a.nombre > 1 ? 's' : ''} de ${a.face}.` : '', 0) },
        { nom: 'Exact', centre: [sx, sy, 0.025], taille: [0.12, 0.12, 0.07], action: () => finir({ faire: 'contester', exact: true }), survol: k => this.dire(k ? 'Exact : si le compte tombe juste, tu regagnes un doigt. Sinon, tu en perds un.' : '', 0) });
      ui.poser(l);
    };
    const composer = (): void => {
      const avant = a ? `${this.nom(a.de)} : ${enMots(a).toLowerCase()}` : 'À toi de parler', ecrire = () => this.ardoise.ecrire(choix, avant, e.des[moi], !refusAnnonce(e, choix));
      const taper = (t: Touche): void => {
        if (t === 'annoncer') {
          const non = refusAnnonce(e, choix); if (non) { son.refus(); this.dire(non); return; }
          void ui.scene(async () => { ui.poser([]); this.dire(''); await cadrer(false); }).then(() => finir({ faire: 'annoncer', annonce: { ...choix } })); return;
        }
        if (t === 'plus') choix.nombre = Math.min(enJeu(e), choix.nombre + 1); else if (t === 'moins') choix.nombre = Math.max(1, choix.nombre - 1);
        else choix.face = t === 'apres' ? (choix.face === 6 ? 2 : choix.face + 1) : choix.face === 2 ? 6 : choix.face - 1;
        son.craie(); this.dire(monte(choix, a) ? '' : 'Il faut monter : plus de dés, ou une face plus haute.', 0); ecrire();
      };
      ecrire(); const zone = (t: Touche, nom: string, l = 0.075, h = 0.075): Zone => ({ nom, centre: this.ardoise.placeTouche(t), taille: [l, h, 0.004], style: 'muet', action: () => taper(t) });
      ui.poser([zone('moins', 'Un dé de moins'), zone('plus', 'Un dé de plus'), zone('avant', 'Face précédente'), zone('apres', 'Face suivante'), zone('annoncer', 'Annoncer', 0.24, 0.05)],
        { texte: 'Poser la craie', action: () => void ui.scene(async () => { ui.poser([]); this.dire(''); await cadrer(false); this.ardoise.ecrire(null, a ? enMots(a) : '', [], false); principal(); }) });
    };
    principal();
  }

  protected vivre(_t: number, _dt: number, l: number): void {
    for (const m of this.faces) if (m) m.color.setRGB(0.10 + 0.46 * l, 0.09 + 0.40 * l, 0.07 + 0.29 * l);
    this.ardoise.eclairer(l);
  }
}
