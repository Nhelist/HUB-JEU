// Chevrotine à plusieurs : le fusil passe de main en main autour de la table.
import * as THREE from 'three';
import { Amorti } from '../amorti';
import { v, type P3 } from '../cuisson';
import type { Objet as Zone } from '../interface';
import { CASES, peutVoler, refus, type Etat, type Evenement } from '../multi/chevrotine';
import { HAUT, type Morceau } from '../plateau';
import type { Acteur } from '../gestes';
import type { Membre, Prise } from '../membres';
import { doux } from '../regie';
import { MOTS_OBJETS, phrase } from '../noms';
import { son } from '../son';
import type { Cartouche, Objet } from '../chevrotine/regles';
import type { PlanDuel } from '../chevrotine/table';
import { Zones } from '../chevrotine/zones';
import { Salle, type Ligne } from './salle';

const OBJETS: Objet[] = ['loupe', 'cigarettes', 'biere', 'scie', 'menottes', 'telephone', 'inverseur', 'adrenaline', 'pilules'];
const accord = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`, type_ = (c?: Cartouche) => (c === 'vive' ? 'vive' : 'blanche');
const tactile = matchMedia('(pointer: coarse)').matches;
/** Rayon et pas des dents, rayon et pas des objets, hauteur d'une case : devant nous, puis devant les autres. */
const MOI = { dents: [0.360, 0.09], objets: [0.505, 0.200], cote: 0.17 }, EUX = { dents: [0.405, 0.062], objets: [0.523, 0.122], cote: 0.125 };
const REPOS: P3 = [0.03, -0.05, 0.03];
/** Où les mains tiennent le fusil, le long du canon : la gauche soutient, la droite serre la poignée. */
const PORTE: [number, number] = [0.10, -0.17], RETOURNE: [number, number] = [0.22, -0.02];
/** Le fusil glisse jusqu'à cette distance du milieu pour qu'on puisse le prendre. */
const PORTEE = 0.40;

export class TableChevrotine extends Salle<Etat> {
  protected readonly source = { nom: 'duel', groupes: ['fusil', 'canon', 'cartVive', 'cartBlanche', 'dent', ...OBJETS], gains: { dent: 2 }, pieces: [] };
  private duel!: PlanDuel;
  private readonly arme = new THREE.Group();
  private readonly appui = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  private tireur: number | null = null;
  private geste = 0; private leve = 0;
  /** Le recul du fusil : ce que le coup lui donne, et ce qu'on en voit. */
  private elan = 0; private recul = 0; private readonly saute = new Amorti();
  private flamme!: THREE.Sprite;
  private dents: Morceau[][] = [];
  private poses: (Morceau | null)[][] = [];
  private readonly menottes = new Map<number, Morceau>();
  private cartouches: Morceau[] = [];
  private zones!: Zones;

  protected monter(plan: PlanDuel): void {
    this.duel = plan;
    this.grouper(this.arme, v(...plan.fusil), this.objets['fusil'], this.objets['canon']); this.arme.add(this.creerOmbre(0.62, 0.10, -plan.fusil[2])); this.scene.add(this.arme);
    this.appui.p.copy(v(...REPOS)); this.zones = new Zones(this.mats['plateau'], this.plan.rayon, matchMedia('(pointer: coarse)').matches);
    this.flamme = this.creerHalo(0xffe2a8, 0.01); this.flamme.visible = false;
    for (const x of ['cartVive', 'cartBlanche', 'dent', ...OBJETS]) this.objets[x].removeFromParent();
  }

  // ---------- état
  debut(e: Etat): void { this.poserTout({ ...e, vies: e.vies.map(() => e.viesMax), objets: e.objets.map(() => Array<null>(CASES).fill(null)), scie: false, menotte: e.menotte.map(() => false) }); }
  remettre(e: Etat): void { this.poserTout(e); }
  private poserTout(e: Etat): void {
    for (const l of [...this.dents, ...this.poses, this.cartouches, [...this.menottes.values()]]) for (const m of l) if (m) this.retirer(m);
    this.nettoyer(); this.cartouches = []; this.menottes.clear(); this.geste++; this.tireur = null; this.leve = 0; this.appui.p.copy(v(...REPOS)); this.appui.q.identity();
    this.dents = e.vies.map((n, s) => Array.from({ length: n }, (_, i) => { const m = this.dent(s, i); this.placer(m, this.placeDent(s, i, e.viesMax)); return m; }));
    this.poses = e.objets.map((l, s) => l.map((o, i) => { if (!o) return null; const m = this.objet(s, o); this.placer(m, this.placeObjet(s, i)); return m; }));
    e.menotte.forEach((oui, s) => { if (oui) { const m = this.objet(s, 'menottes'); this.placer(m, this.placeMenottes(s)); this.menottes.set(s, m); } });
    this.objets['canon'].visible = !e.scie; this.max = e.viesMax;
    this.delimiter(e.vies); this.zones.eclairer(null);
  }
  /** Devant chacun : ses dents dans un cadre, ses objets dans quatre cases. Au milieu, le rond du fusil. */
  private delimiter(vies: number[]): void {
    this.zones.tracer(p => {
      p.devant(180, 4); p.fond(0, 0, 0.56, 0.56, 0.28); p.rond(0.300);
      vies.forEach((_, s) => {
        const { dents: [rd, pd], objets: [ro, po], cote } = s === this.moi ? MOI : EUX, l = this.max * pd + 0.03, h = s === this.moi ? 0.09 : 0.074;
        p.devant(this.angle(s), s); p.fond(0, ro, CASES * po, cote + 0.012); p.fond(0, rd, l, h);
        p.cadre(0, rd, l, h); for (let i = 0; i < CASES; i++) p.cadre((i - (CASES - 1) / 2) * po, ro, po - 0.014, cote);
      });
    });
  }
  private max = 4;
  private dent(s: number, i: number): Morceau { const m = this.morceau('dent', [this.duel.dent[0], this.duel.dent[1]], 0.06); m.o.rotation.y = i * 1.9 + s; return m; }
  private objet(s: number, o: Objet): Morceau { const m = this.noter(this.morceau(o, this.duel.objets[o], 0.12), phrase(MOTS_OBJETS[o])); m.o.rotation.y = this.face(s); return m; }
  private placeDent(s: number, i: number, max: number): THREE.Vector3 { const k = i - (max - 1) / 2; return v(...(s === this.moi ? [k * MOI.dents[1], -MOI.dents[0], 0] as P3 : this.pt(s, k * EUX.dents[1], EUX.dents[0]))); }
  private placeObjet(s: number, i: number): THREE.Vector3 { const k = i - (CASES - 1) / 2; return v(...(s === this.moi ? [k * MOI.objets[1], -MOI.objets[0], 0] as P3 : this.pt(s, k * EUX.objets[1], EUX.objets[0]))); }
  private placeMenottes(s: number): THREE.Vector3 { return v(...(s === this.moi ? [0, -0.70, 0.02] as P3 : this.pt(s, 0, 0.68, 0.05))); }

  titre(e: Etat): [string, string] { return [e.scie ? 'Canon scié' : 'Il reste', `${e.reste}`]; }
  ligne(e: Etat, s: number): Ligne { return { reste: e.vies[s], max: e.viesMax, mort: !e.vies[s] }; }

  // ---------- fusil
  private viser(p: THREE.Vector3, vers: THREE.Vector3): { p: THREE.Vector3; q: THREE.Quaternion } {
    const x = vers.clone().sub(p).normalize(), z = x.clone().cross(HAUT).normalize(), y = z.clone().cross(x);
    return { p, q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)) };
  }
  /** `sur` : qui est visé ; sans cible, le fusil est seulement tenu. `de` nul : il est posé. */
  private pose(de: number | null, sur?: number): { p: THREE.Vector3; q: THREE.Quaternion } {
    if (de === null) return { p: v(...REPOS), q: new THREE.Quaternion() };
    const moi = de === this.moi;
    if (sur === undefined) return moi ? this.viser(v(0.10, -0.86, 0.40), v(-0.5, 0.6, 0.62)) : this.viser(v(...this.pt(de, 0.02, 0.86, 0.22)), v(...this.pt(de, -0.8, 0.62, 0.52)));
    if (sur === de) return moi ? this.viser(v(0.04, -0.50, 0.50), this.regie.position.clone().add(new THREE.Vector3(0, -0.05, 0))) : this.contre(de);
    const but = sur === this.moi ? this.regie.position.clone().add(new THREE.Vector3(0.06, -0.30, 0)) : this.tete(sur);
    if (moi) return this.viser(v(0.09, -0.98, 0.64), but);
    const pivot = v(...this.pt(de, 0.08, 1.06, 0.24)), vers = but.clone().sub(pivot).normalize();       // la crosse contre lui, le canon devant
    return this.viser(pivot.addScaledVector(vers, 0.24), but);
  }
  /** Le canon devant son propre visage, la crosse au-dessus du tapis. */
  private contre(s: number): { p: THREE.Vector3; q: THREE.Quaternion } {
    const t = v(...this.pt(s, 0, 1.24, 0.52)), vers = t.clone().sub(v(...this.pt(s, 0.10, 0.4, 0)).setY(t.y)).normalize().multiplyScalar(0.93).add(new THREE.Vector3(0, 0.36, 0)).normalize();
    return this.viser(t.clone().addScaledVector(vers, -(this.duel.canon[0] + 0.15)), t);
  }
  /** Le fusil posé à portée de main de `s`. */
  private devant(s: number): { p: THREE.Vector3; q: THREE.Quaternion } { return { p: v(...this.pt(s, 0.02, PORTEE, REPOS[2])), q: new THREE.Quaternion().setFromAxisAngle(HAUT, -THREE.MathUtils.degToRad(this.angle(s))) }; }
  /** À 1, il tient le fusil retourné contre lui. */
  private retourne = 0;
  private readonly prises: [number, number] = [...PORTE];
  private saisie(k: 0 | 1): (b: Membre) => Prise {
    return b => {
      const a = this.arme, dir = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyQuaternion(a.quaternion), s = this.tireur ?? 0, leve = Math.min(1, this.leve * 1.4);
      const devant = v(...this.pt(s, 0, 0, 0)).sub(v(...this.pt(s, 0, 1, 0))), axe = dir(1, 0, 0), vers = devant.addScaledVector(axe, -0.7 * devant.dot(axe));
      // posé, il l'attrape par-dessus ; levé, la gauche passe dessous et la droite serre par le côté
      const bas = b.orienter(vers, dir(0, -1, 0)), haut = k ? b.orienter(axe.clone().add(new THREE.Vector3(0, -0.35, 0)), dir(0, 0, -1)) : b.orienter(axe.clone().multiplyScalar(0.55).add(dir(0, 0, 0.8)), dir(0, 1, 0));
      const p = new THREE.Vector3(this.prises[k], 0.035, 0).lerp(k ? new THREE.Vector3(this.prises[k], -0.02, 0.030) : new THREE.Vector3(this.prises[k], -0.040, 0), leve);
      p.applyQuaternion(a.quaternion).add(a.position); const q = bas.slerp(haut, leve), i = this.invites.get(s);
      if (this.retourne > 0 && i) {                          // canon contre lui : les mains arrivent par-dessous, dans le prolongement des bras
        const epaule = (x: Membre): THREE.Vector3 => i.corps.localToWorld(x.s.epaule.clone().sub(i.hanche)), moi = epaule(b), g = new THREE.Vector3(this.prises[k], -0.012, 0).applyQuaternion(a.quaternion).add(a.position);
        const f = g.clone().sub(moi).normalize().addScaledVector(epaule(i.bras[k ? 0 : 1]).sub(moi).normalize(), 0.75), n = axe.clone().cross(f).normalize(); if (n.y < 0) n.negate();
        f.addScaledVector(n, -f.dot(n)); q.slerp(b.orienter(f.normalize(), n), this.retourne); p.lerp(g.addScaledVector(n, -0.032), this.retourne);
      }
      return { p, q, plie: 0.9, d: this.doigtsFusil(b, { p, q }, a, k === 1, `${this.prises[k].toFixed(1)},${leve.toFixed(1)},${this.retourne.toFixed(1)}`, Math.min(1, this.recul * 1.5)) };
    };
  }
  async bouger(de: number | null, sur?: number, duree = 0.6): Promise<void> {
    const n = ++this.geste, ombre = this.arme.getObjectByName('ombre')!, avant = this.tireur;
    if (de !== null && avant !== null && avant !== de) { if (avant === this.moi) this.lacherFusil(this.nous); this.lacherPrise(avant); }
    if (de !== null && de !== this.moi && avant !== de) {            // il pose d'abord les mains dessus, puis il le lève
      const { p, q } = this.appui, dp = p.clone(), dq = q.clone(), b = this.devant(de); this.tireur = de; this.prises.splice(0, 2, ...PORTE);
      this.arme.getObjectByName('ombre')!.visible = true; this.tenir(de, [this.saisie(0), this.saisie(1)], 0.55);
      await this.regie.animer(0.6, k => { if (n === this.geste) { p.lerpVectors(dp, b.p, doux(k)); q.slerpQuaternions(dq, b.q, doux(k)); } });
      if (n !== this.geste) return;
    } else if (de === this.moi) { this.tireur = de; if (avant !== de) { this.prendreFusil(this.nous, this.arme, () => this.leve, () => this.recul); await this.attendre(0.26); if (n !== this.geste) return; } }
    const autre = de !== null && de !== this.moi, pr = [...this.prises], pv = sur === de ? RETOURNE : PORTE;
    if (autre) { this.tourner(de, sur !== undefined && sur !== de ? 0.6 : 0.22, sur === de); this.regarder(de, sur === undefined || sur === de ? null : this.tete(sur).clone()); }
    if (de === null) this.mettreEnJoue(null);
    if (de === null && avant !== null && avant !== this.moi && this.invites.has(avant)) {   // il le repose devant lui, puis le pousse vers le milieu
      const r0 = this.retourne; if (r0) void this.regie.animer(0.4, k => { if (n === this.geste) this.retourne = r0 * (1 - k); });
      await this.amener(n, this.devant(avant), 0.5, 0); if (n !== this.geste) return;
      son.poser(); this.lacherPrise(avant); this.tireur = null;
      await this.amener(n, this.pose(null), 0.45, 0); return;
    }
    this.mettreEnJoue(sur !== undefined && sur !== de ? sur : null);
    const { p, q } = this.appui, dp = p.clone(), dq = q.clone(), b = this.pose(de, sur), leve = this.leve, r0 = this.retourne, bosse = Math.min(0.06, dp.distanceTo(b.p) * 0.12);
    let pose = false;
    await this.regie.animer(duree, k => {
      if (n !== this.geste) return;
      const s = doux(k);
      p.lerpVectors(dp, b.p, s); p.y += Math.sin(Math.PI * s) * bosse; q.slerpQuaternions(dq, b.q, s);
      this.retourne = r0 + ((sur !== undefined && sur === de ? 1 : 0) - r0) * s;
      if (autre) this.prises.forEach((_, i) => { this.prises[i] = pr[i] + (pv[i] - pr[i]) * s; });
      this.leve = leve + ((de === null ? 0 : 1) - leve) * s; ombre.visible = de === null && s > 0.9;
      if (de === null && !pose && s > 0.97) { pose = true; son.poser(); }
    });
    if (n === this.geste && de === null) { if (avant === this.moi) this.lacherFusil(this.nous); if (avant !== null) this.lacherPrise(avant); this.tireur = null; }
  }
  private async amener(n: number, b: { p: THREE.Vector3; q: THREE.Quaternion }, duree: number, haut: number): Promise<void> {
    const { p, q } = this.appui, dp = p.clone(), dq = q.clone(), leve = this.leve, ombre = this.arme.getObjectByName('ombre')!;
    await this.regie.animer(duree, k => { if (n !== this.geste) return; const s = doux(k); p.lerpVectors(dp, b.p, s); q.slerpQuaternions(dq, b.q, s); this.leve = leve + (haut - leve) * s; ombre.visible = this.leve < 0.1; });
  }
  private feu(): void {
    son.tir(); this.eclat = 1; this.elan = 1; this.sursauter(this.tireur);
    const [l, court, z] = this.duel.canon, p = new THREE.Vector3(this.objets['canon'].visible ? l : court, z, 0).applyQuaternion(this.arme.quaternion).add(this.arme.position), d = new THREE.Vector3(1, 0, 0).applyQuaternion(this.arme.quaternion);
    this.flamme.position.copy(p); this.flamme.visible = true;
    for (let i = 0; i < 9; i++) this.particule(p, d.clone().multiplyScalar(0.5 + Math.random() * 0.8).add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.15 + Math.random() * 0.2, (Math.random() - 0.5) * 0.3)), false);
  }
  protected vivre(t: number, dt: number): void {
    const { p, q } = this.appui, a = this.arme, s = this.leve;
    this.elan *= Math.exp(-dt * 8); this.recul = this.saute.suivre(this.elan, dt, 75); a.quaternion.copy(q); a.position.set(-0.13 * this.recul, 0, 0).applyQuaternion(q).add(p);
    a.position.y += Math.sin(t * 1.4) * 0.004 * s; a.rotateZ(0.20 * this.recul + Math.sin(t * 1.1) * 0.006 * s); a.rotateY(Math.sin(t * 0.8) * 0.006 * s);
    this.flamme.visible = this.eclat > 0.05; this.flamme.scale.setScalar(0.35 + 1.3 * this.eclat); this.flamme.material.opacity = this.eclat;
  }

  // ---------- pièces
  private async changerDents(s: number, vies: number): Promise<void> {
    const l = this.dents[s], tout: Promise<void>[] = [];
    while (l.length > vies) { const m = l.pop()!; son.dent(); tout.push(this.voler(m, m.o.position.clone().add(v((Math.random() - 0.5) * 1.1, s === this.moi ? -0.7 : 0.8, 0)), 0.5, 0.35, 9).then(() => this.retirer(m))); }
    while (l.length < vies) { const i = l.length, m = this.dent(s, i), fin = this.placeDent(s, i, this.max); m.o.position.copy(fin).y += 0.35; l.push(m); tout.push(this.voler(m, fin, 0.35, 0).then(() => son.dent())); }
    await Promise.all(tout);
  }
  private cartouche(t: Cartouche): Morceau { const nom = t === 'vive' ? 'cartVive' : 'cartBlanche'; return this.morceau(nom, this.duel.cartouches[nom], 0.04); }
  private async ejecter(t: Cartouche): Promise<void> {
    const m = this.cartouche(t); m.o.position.copy(this.arme.position); m.o.rotation.z = 1.2; son.pompe(); son.douille();
    await this.voler(m, v(this.arme.position.x + 0.10 + Math.random() * 0.12, -0.17 - Math.random() * 0.05, 0.012), 0.45, 0.22, 7);
    void this.attendre(1.6).then(() => this.regie.animer(0.4, k => m.o.scale.setScalar(1 - k))).then(() => this.retirer(m));
  }
  private liberer(s: number): void { const m = this.menottes.get(s); if (m) { this.menottes.delete(s); void this.regie.animer(0.2, k => { m.o.scale.setScalar(1 - k); }).then(() => this.retirer(m)); } }

  // ---------- mise en scène
  async jouer(brut: { quoi: string }, e: Etat): Promise<void> {
    const ev = brut as Evenement;
    switch (ev.quoi) {
      case 'recharge': return this.recharger(ev);
      case 'tir': return this.tirer(ev);
      case 'objet': return this.employer(ev);
      case 'mort': this.poses[ev.qui].forEach((m, i) => { if (m) void this.ranger(m, ev.qui); this.poses[ev.qui][i] = null; }); this.liberer(ev.qui); await this.changerDents(ev.qui, 0); return;
      case 'tour': {
        for (const s of ev.sautes) { this.liberer(s); son.verrou(); this.dire(this.phrase(s, 'Tu tires sur tes chaînes. Tu passes ton tour.', 'tire sur ses chaînes, et passe son tour.'), 2600); await this.attendre(1.3); }
        this.attention(ev.a); this.zones.eclairer(ev.a); void e; return;
      }
    }
  }
  private async recharger(ev: Extract<Evenement, { quoi: 'recharge' }>): Promise<void> {
    this.objets['canon'].visible = true;
    const n = Math.max(...ev.recus.map(l => l.length));
    if (n) {
      this.dire('La boîte s’ouvre. Chacun sa part.', 2600);
      for (let i = 0; i < n; i++) { await Promise.all(ev.recus.map(async (l, s) => { const r = l[i]; if (!r) return; const m = this.objet(s, r.objet); m.o.position.copy(v(0, 0.02, 0.55)); this.poses[s][r.place] = m; await this.attendre(s * 0.06); await this.voler(m, this.placeObjet(s, r.place), 0.36, 0.12); })); son.poser(); }
      await this.attendre(0.3);
    }
    const [p, c] = this.plan.vues.table, [p0, c0] = this.plan.vues.jeu, total = ev.vives + ev.blanches;
    await this.regie.aller({ par: [p], vers: [c], duree: 0.7, marche: false }, 58);
    for (let i = 0; i < total; i++) {
      const m = this.cartouche(i < ev.vives ? 'vive' : 'blanche'), fin = v((i - (total - 1) / 2) * 0.052, -0.19, 0);
      m.o.position.copy(fin).y += 0.16; this.cartouches.push(m); await this.voler(m, fin, 0.13, 0); son.cartouche();
    }
    this.dire(`${accord(ev.vives, 'vive')}. ${accord(ev.blanches, 'blanche')}.`, 3400); await this.attendre(2);
    const entree = this.arme.position.clone().add(new THREE.Vector3(0.02, 0.02, 0));
    for (const m of this.cartouches.splice(0).sort(() => Math.random() - 0.5)) { await this.voler(m, entree, 0.16, 0.10); this.retirer(m); son.cartouche(); }
    son.pompe(); this.dire('Personne ne connaît l’ordre.', 2200);
    await this.regie.aller({ par: [p0], vers: [c0], duree: 0.7, marche: false }, 60);
  }
  private async tirer(ev: Extract<Evenement, { quoi: 'tir' }>): Promise<void> {
    const moi = ev.de === this.moi, rouge = document.querySelector<HTMLElement>('#rouge')!;
    if (!moi && this.tireur !== ev.de) { this.attention(ev.de); await this.bouger(ev.de, undefined, 0.6); await this.attendre(0.35); }
    if (!moi) this.dire(ev.sur === ev.de ? `${this.nom(ev.de)} retourne le canon.` : ev.sur === this.moi ? `${this.nom(ev.de)} te vise.` : `${this.nom(ev.de)} vise ${this.nom(ev.sur)}.`, 2000);
    await this.bouger(ev.de, ev.sur, moi ? 0.45 : 0.65); await this.attendre(moi && ev.sur !== this.moi ? 0.6 : 1.1);
    if (ev.type === 'blanche') { son.clic(); this.dire('Clic.', 1100); await this.attendre(0.8); }
    else {
      this.feu(); this.regie.trembler(ev.sur === this.moi ? 0.035 : 0.022);
      if (ev.sur === this.moi) {
        rouge.style.opacity = '1'; this.regie.noir = 1; son.acouphene(); await this.attendre(ev.vies ? 1.1 : 1.8); rouge.style.opacity = '.75';
        void this.regie.animer(1.6, k => { rouge.style.opacity = String(0.75 * (1 - k)); }); await this.regie.fondu(0, 0.9);
      } else { this.secouer(ev.sur, 26); if (!ev.vies) this.decapiter(ev.sur); await this.attendre(ev.vies ? 0.9 : 1.5); }
    }
    await this.changerDents(ev.sur, ev.vies);
    if (!ev.vies && ev.sur !== this.moi) await this.affaisser(ev.sur);
    await this.bouger(null, undefined, 0.55); await this.ejecter(ev.type); this.objets['canon'].visible = true;
  }
  private async employer(ev: Extract<Evenement, { quoi: 'objet' }>): Promise<void> {
    const moi = ev.de === this.moi, m = this.poses[ev.a][ev.place], { nom } = MOTS_OBJETS[ev.objet], { de } = ev; this.poses[ev.a][ev.place] = null;
    if (!m) return;
    if (!moi) {
      this.attention(de); this.dire(ev.a === de ? `${this.nom(de)} prend : ${nom.toLowerCase()}.` : `${this.nom(de)} vole : ${nom.toLowerCase()}, à ${ev.a === this.moi ? 'toi' : this.nom(ev.a)}.`, 2400);
    } else this.dire('');
    const a: Acteur = moi ? this.nous : this.invites.get(de)!, voix = moi ? '' : this.nom(de), { geste } = this, outil = ev.objet === 'scie' || ev.objet === 'inverseur';
    if (!this.atteint(de, [m.o.position.x, -m.o.position.z, 0])) await this.voler(m, v(...(moi ? [0.10, -0.55, 0] as P3 : this.pt(de, 0.05, 0.62))), 0.4, 0.03);        // trop loin : la chose glisse jusqu'à lui
    if (ev.objet === 'menottes') {
      const c = ev.cible!, b = this.mainPour(a, m.o.position), but = this.placeMenottes(c), p = v(...this.pt(de, 0, 0.62, 0.16)).lerp(but, 0.35).setY(0.16);
      await this.cueillir(b, m, ev.objet, but.clone().sub(m.o.position).setY(0).normalize(), 0.42); const { q, d } = b.ici;
      b.vers(() => ({ p, q, plie: 0.5, d }), 0.4, 0.06); await this.attendre(0.4); b.vers(() => ({ p, q, plie: 0.15 }), 0.2, 0);
      await this.voler(m, but, 0.35, 0.10, 3); b.vers(null, 0.45); son.verrou(); this.liberer(c); this.menottes.set(c, m);
      this.dire(c === this.moi ? 'Clac. Tu passeras ton prochain tour.' : `Clac. ${this.nom(c)} passera son prochain tour.`, 2400); await this.attendre(0.8); return;
    }
    if (outil && !moi) await this.amener(geste, this.devant(de), 0.35, 0);
    const pt = (x: number, y: number): THREE.Vector3 => new THREE.Vector3(x, y, 0).applyQuaternion(this.arme.quaternion).add(this.arme.position);
    await this.servir(a, m, ev.objet, async () => {
      switch (ev.objet) {
        case 'loupe':
          if (moi) { son.pompe(); this.dire(`Elle est ${type_(ev.vu)}.`, 2600); const c = this.cartouche(ev.vu!); c.o.position.copy(this.arme.position); c.o.rotation.z = 0.5; c.o.scale.multiplyScalar(1.5); await this.voler(c, this.sousLaLoupe.clone(), 0.5, 0.1, 2); await this.attendre(1.3); await this.voler(c, this.arme.position.clone(), 0.35, 0.05); this.retirer(c); }
          else { await this.attendre(0.6); this.dire(`${voix} regarde dans la chambre, et se tait.`, 2400); await this.attendre(1.2); }
          break;
        case 'biere': son.boire(); await this.attendre(0.9); await this.ejecter(ev.vu!); this.dire(`Une ${type_(ev.vu)} roule sur le tapis.`, 2200); await this.attendre(0.6); break;
        case 'scie': {
          son.scier(); await this.attendre(1);
          const bout = this.objets['canon'].clone(); bout.position.applyQuaternion(this.arme.quaternion).add(this.arme.position); bout.quaternion.copy(this.arme.quaternion); this.scene.add(bout); this.objets['canon'].visible = false; const { x, y } = bout.position; son.poser();
          await this.regie.animer(0.35, k => { bout.position.y = y - 0.02 * k * k; bout.position.x = x + 0.08 * k; }); void this.attendre(1.2).then(() => bout.removeFromParent());
          this.dire('Le prochain coup arrache deux dents.', 2200); break;
        }
        case 'telephone': {
          son.sonnerie(); await this.attendre(1);
          this.dire(!moi ? `Une voix parle à ${voix}.` : ev.rang === undefined ? '« Pas de chance… »' : `« La ${ev.rang}ᵉ… ${type_(ev.vu)}. »`, 3400); await this.attendre(moi ? 1.8 : 1); break;
        }
        case 'inverseur': son.levier(); await this.attendre(0.3); son.accord(); this.dire('Ce qui était vif ne l’est plus. Et l’inverse.', 2400); await this.attendre(0.8); break;
        case 'adrenaline': son.piqure(); if (moi) this.regie.trembler(0.01); await this.attendre(0.6); break;
        case 'cigarettes': son.briquet(); await this.attendre(1); if (!ev.soin) this.dire('Rien ne repousse. Aucune dent ne manquait.', 2200); await this.changerDents(de, ev.vies!); break;
        case 'pilules':
          son.dent(); await this.attendre(0.8);
          if (ev.soin === -1) { son.refus(); this.secouer(de, 8); if (moi) { const r = document.querySelector<HTMLElement>('#rouge')!; void this.regie.animer(1.4, k => { r.style.opacity = String(0.7 * (1 - k)); }); } this.dire(moi ? 'Ta bouche a un goût de cuivre. Mauvais lot.' : `${voix} crache. Mauvais lot.`, 2600); }
          else this.dire(!ev.soin ? 'Rien ne se passe.' : moi ? 'Ça repousse. Ça démange.' : `Les dents de ${voix} repoussent.`, 2400);
          await this.changerDents(de, ev.vies!); await this.attendre(0.4); break;
      }
    }, () => ({ canon: pt(0.335, 0.022), axe: new THREE.Vector3(1, 0, 0).applyQuaternion(this.arme.quaternion), crosse: pt(-0.02, 0.012), corps: pt(0, 0.01) }));
    if (outil && !moi && geste === this.geste) await this.amener(geste, this.pose(null), 0.4, 0);
    if (!ev.vies && ev.vies !== undefined && !moi) await this.affaisser(de);
  }
  protected override coin(a: Acteur, nom: Objet, n: number): THREE.Vector3 {
    const s = [...this.invites].find(([, i]) => i === a)?.[0] ?? this.moi, c = this.flanc(s) * (n % 2 ? 1 : -1); return v(...(s === this.moi ? [0.50 * (n % 2 ? 1 : -1), -0.60, 0] as P3 : this.pt(s, (nom === 'cigarettes' ? 0.24 : 0.29) * c, 0.60)));
  }

  // ---------- à nous
  override async renoncer(): Promise<void> { this.touche = ''; if (this.tireur === this.moi) await this.bouger(null, undefined, 0.4); }
  private touche = '';
  choisir(e: Etat, envoyer: (a: unknown) => void): void {
    const { ui } = this, moi = this.moi, finir = (a: unknown): void => { ui.poser([]); this.dire(''); this.touche = ''; envoyer(a); };
    const vises = e.vies.flatMap((x, s) => (x && s !== moi ? [s] : [])), annuler = { texte: 'Annuler', action: (): void => { this.dire(''); principal(); } };
    const objets = (s: number, ok: (i: number) => boolean, f: (i: number) => void): Zone[] => e.objets[s].flatMap((o, i): Zone[] => {
      if (!o || !ok(i)) return [];
      const texte = phrase(MOTS_OBJETS[o]), p = this.placeObjet(s, i), non = s === moi ? refus(e, o) : null;
      return [{ nom: texte, centre: [p.x, -p.z, 0.03], taille: s === moi ? [0.19, 0.18, 0.06] : [0.115, 0.125, 0.06], style: 'muet', survol: k => { const m = this.poses[s][i]; if (m) this.lever(m, k > 0); },
        action: () => {
          if (tactile && this.touche !== `${s}${i}`) { this.touche = `${s}${i}`; this.dire(`${texte} Touche encore pour ${s === moi ? 't’en servir' : 'le voler'}.`, 5000); return; }
          this.touche = ''; if (non) { son.refus(); this.dire(non); } else f(i);
        } }];
    });
    const principal = (): void => ui.poser([
      ...objets(moi, () => true, i => { const o = e.objets[moi][i]; if (o === 'adrenaline') voler(i); else if (o === 'menottes') attacher(i); else finir({ faire: 'utiliser', place: i }); }),
      { nom: 'Prendre le fusil', centre: [REPOS[0] + 0.06, REPOS[1], 0.03], taille: [0.80, 0.13, 0.08], action: () => void ui.scene(async () => { ui.poser([]); this.dire(''); await this.bouger(moi, undefined, 0.5); viser(); }) },
    ]);
    const viser = (): void => {
      this.dire('Sur qui ?', 0);
      ui.poser([
        ...vises.map((s): Zone => ({ nom: this.nom(s), ...this.zone(s), style: 'dedans', action: () => finir({ faire: 'tirer', sur: s }), survol: k => { if (k) void this.bouger(moi, s, 0.3); } })),
        { nom: 'Toi', centre: [0, -0.315, 0.02], taille: [0.62, 0.16, 0.04], style: 'dessus', action: () => finir({ faire: 'tirer', sur: moi }), survol: k => { if (k) void this.bouger(moi, moi, 0.3); } },
      ], { texte: 'Reposer le fusil', action: () => void ui.scene(async () => { ui.poser([]); this.dire(''); await this.bouger(null, undefined, 0.4); principal(); }) });
    };
    const attacher = (place: number): void => {
      const l = vises.filter(s => refus(e, 'menottes', s) === null);
      if (l.length === 1) { finir({ faire: 'utiliser', place, cible: l[0] }); return; }
      this.dire('À qui les menottes ?', 0); ui.poser(l.map(s => ({ nom: this.nom(s), ...this.zone(s), style: 'dedans', action: () => finir({ faire: 'utiliser', place, cible: s }) })), annuler);
    };
    const voler = (place: number): void => { this.dire('Prends quelque chose à quelqu’un.', 0); ui.poser(vises.flatMap(s => objets(s, i => peutVoler(e, s, i), vol => finir({ faire: 'utiliser', place, cible: s, vol }))), annuler); };
    principal();
  }
}
