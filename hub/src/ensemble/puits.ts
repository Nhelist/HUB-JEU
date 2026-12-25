// Le Puits à plusieurs : tout le monde tient la même chaîne, chacun lâche quand il veut.
import * as THREE from 'three';
import { v, type P3 } from '../cuisson';
import type { Etat, Evenement } from '../multi/puits';
import type { Morceau } from '../plateau';
import { BAS, Chaine, SORTI } from '../puits/pieces';
import { DESCENTES, HORREURS, type Horreur } from '../puits/regles';
import type { PlanPuits } from '../puits/table';
import { son } from '../son';
import { Salle, type Ligne } from './salle';

const PREMIERE: Record<Horreur, string> = { main: 'Une main. Elle est encore tiède.', globe: 'Un œil. Il s’est tourné vers vous.', poupee: 'Une poupée. Un prénom est cousu dessus.', cheveux: 'Des cheveux. La chaîne en est pleine.', crane: 'Un crâne. Il lui manque des dents.' };
const DEUXIEME: Record<Horreur, string> = { main: 'L’autre main. Elle attrape tout.', globe: 'Le deuxième œil. Il vous a vus.', poupee: 'Une autre poupée. Elle rit.', cheveux: 'Encore des cheveux. Il y a quelqu’un au bout.', crane: 'Un autre crâne. Celui-là mord.' };
const dents = (n: number) => `${n} dent${n > 1 ? 's' : ''}`;

export class TablePuits extends Salle<Etat> {
  protected readonly source = { nom: 'puits', groupes: ['manivelle', 'dent', 'crochet', ...HORREURS] as string[], gains: { dent: 2, main: 2.4, globe: 2, poupee: 1.7, cheveux: 2.8, crane: 2 }, pieces: ['margelle', 'treuil', 'gamelle'] };
  private fosse!: PlanPuits;
  private chaine!: Chaine;
  private readonly manivelle = new THREE.Group();
  private lueur!: THREE.Sprite;
  private gamelles: Morceau[] = [];
  private tas: Morceau[][] = [];
  private bord: Morceau[] = [];
  private readonly vues = new Map<Horreur, Morceau>();
  private main: number[] = []; private sac: number[] = []; private tient: boolean[] = [];
  private prevenu = false;

  protected monter(plan: PlanPuits): void {
    this.fosse = plan; this.graine = 11; const [tx, ty, tz] = this.plan.treuil;
    for (const n of ['dent', ...HORREURS, 'gamelle']) this.objets[n].removeFromParent();
    // la gueule : un disque noir qui cache tout ce qui descend
    const trou = new THREE.Mesh(new THREE.CircleGeometry(this.plan.puits + 0.012, 48), new THREE.ShaderMaterial({ vertexShader: 'varying vec2 u; void main() { u = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 u; void main() { float r = length(u) * 2.0; gl_FragColor = vec4(vec3(0.020, 0.017, 0.012) * smoothstep(0.72, 1.0, r) + vec3(0.0, 0.004, 0.003) * (1.0 - r), 1.0); }' }));
    trou.rotation.x = -Math.PI / 2; trou.position.y = 0.0075; this.scene.add(trou);
    this.chaine = new Chaine([0, 0, 1.42], this.objets['crochet'], plan.prises.crochet); this.scene.add(this.chaine.crochet, this.chaine.maillons);
    this.grouper(this.manivelle, v(...plan.manivelle), this.objets['manivelle']); this.manivelle.position.copy(v(tx, ty - 0.012, tz)); this.manivelle.scale.setScalar(0.85); this.scene.add(this.manivelle);
    this.halo.material.color.set(0xffa04a); this.lueur = this.creerHalo(0x1c8a6a, 0.34); this.lueur.position.copy(v(0, 0, 0.05));
  }

  // ---------- état
  debut(e: Etat): void { this.poserTout({ ...e, main: e.main.map(() => 0), sac: e.sac.map(() => 0), bord: 0, vues: [], tient: e.tient.map(() => true) }); }
  remettre(e: Etat): void { this.poserTout(e); }
  private poserTout(e: Etat): void {
    for (const l of [this.gamelles, ...this.tas, this.bord, [...this.vues.values()]]) for (const m of l) this.retirer(m);
    this.vues.clear(); this.bord = []; this.main = [...e.main]; this.sac = [...e.sac]; this.tient = [...e.tient];
    this.gamelles = e.sac.map((_, s) => { const m = this.morceau('gamelle', this.plan.gamelle, 0.2), t = s === this.moi ? 1.15 : 0.95; m.o.scale.setScalar(t); m.o.rotation.y = s * 2; this.placer(m, v(...this.gamelle(s))); return m; });
    this.tas = e.main.map((n, s) => Array.from({ length: n }, (_, i) => { const m = this.dent(); this.placer(m, this.placeTas(s, i)); return m; }));
    for (let i = 0; i < e.bord; i++) { const m = this.dent(); this.placer(m, this.placeBord(i)); this.bord.push(m); }
    for (const h of e.vues) { const m = this.horreur(h); this.placer(m, this.placeHorreur(h)); this.vues.set(h, m); }
    this.chaine.pendu.clear(); this.chaine.hauteur = BAS; this.chaine.tendre();
  }
  override oublierJoueur(s: number): void { for (const m of this.tas[s].splice(0)) this.retirer(m); const g = this.gamelles[s]; g.o.visible = g.ombre.visible = false; this.main[s] = 0; this.tient[s] = false; }
  private gamelle(s: number): P3 { return s === this.moi ? [0.42, -0.50, 0] : this.pt(s, 0.17, 0.56); }
  private placeTas(s: number, i: number): THREE.Vector3 { const [x, y] = s === this.moi ? [0.03, -0.55] : this.pt(s, -0.10, 0.47), a = i * 2.4, r = 0.026 * Math.sqrt(i); return v(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8, 0.002 + (i % 3 === 2 ? 0.012 : 0)); }
  private placeBord(i: number): THREE.Vector3 { const a = 0.9 + 0.2 * i, r = this.plan.puits + 0.03; return v(Math.cos(a) * r, Math.sin(a) * r, 0.026); }
  private placeHorreur(h: Horreur): THREE.Vector3 { const a = (HORREURS.indexOf(h) - 2) * 0.62; return v(0.37 * Math.sin(a), -0.37 * Math.cos(a), 0); }
  private dent(): Morceau { const m = this.morceau('dent', this.fosse.prises.dent, 0.038); m.o.scale.setScalar(1.25); m.o.rotation.set((Math.random() - 0.5) * 0.5, Math.random() * 6, (Math.random() - 0.5) * 0.5); return m; }
  private horreur(h: Horreur): Morceau { const m = this.morceau(h, this.fosse.prises[h], 0.16); m.o.scale.setScalar(1.15); return m; }
  private copie(nom: Horreur | 'dent'): THREE.Object3D { const o = new THREE.Group(), m = this.objets[nom].clone(), [x, y] = this.fosse.prises[nom]; m.position.copy(v(-x, -y, 0)); o.add(m); return o; }

  /** Le treuil cache le côté droit : à cette place, le nom passe de l'autre côté. */
  override flanc(): number { return 1; }

  titre(e: Etat): [string, string] { return [`Descente ${Math.max(1, e.descente)} sur ${DESCENTES}`, '']; }
  ligne(e: Etat, s: number): Ligne { return { valeur: `${this.sac[s] ?? 0}`, note: e.parti[s] ? '' : this.tient[s] ? `+ ${this.main[s]}` : 'à l’abri', mort: e.parti[s] }; }

  // ---------- la chaîne
  private async remonter(charge: { or: number } | { horreur: Horreur }, lent: number): Promise<void> {
    const c = this.chaine, qui = this.tient.flatMap((oui, s) => (oui && s !== this.moi ? [s] : [])); c.pendu.clear();
    if ('or' in charge) for (let i = 0; i < Math.min(9, charge.or); i++) { const d = this.copie('dent'), a = i * 2.4; d.position.set(0.03 + Math.cos(a) * 0.022, -0.10 - i * 0.008, Math.sin(a) * 0.022); d.rotation.set(a, a * 2, i); c.pendu.add(d); }
    else { const h = this.copie(charge.horreur); h.position.set(0.035, -0.12, 0.02); h.rotation.x = Math.PI / 2; h.rotation.z = 0.25; h.scale.setScalar(1.35); c.pendu.add(h); }
    for (const s of qui) this.tendre(s, this.pt(s, 0, 0.30, 0.10));               // ceux qui tiennent encore gardent la main sur la margelle
    son.grincer(); const r = this.manivelle.rotation.z, de = c.hauteur, vrille = c.crochet.rotation.y; let cran = 0;
    await this.regie.animer(lent, k => {
      const s = k * k * (3 - 2 * k); c.hauteur = de + (SORTI - de) * s; this.manivelle.rotation.z = r - s * Math.PI * 6; c.crochet.rotation.y = vrille * (1 - s) + Math.sin(k * 9) * 0.5 * Math.sin(Math.PI * k); c.tendre();
      if (Math.floor(s * 9) > cran) { cran = Math.floor(s * 9); son.metal(); }
    });
    for (const s of qui) this.tendre(s, null);
  }
  private async redescendre(): Promise<void> {
    const c = this.chaine, de = c.hauteur, r = this.manivelle.rotation.z; c.pendu.clear();
    await this.regie.animer(0.7, k => { const s = k * k * (3 - 2 * k); c.hauteur = de + (BAS - de) * s; this.manivelle.rotation.z = r + s * Math.PI * 6; c.tendre(); });
  }
  private async lancer(m: Morceau, vers: THREE.Vector3, retard: number): Promise<void> { await this.attendre(retard); await this.voler(m, vers, 0.38, 0.16, 4); if (Math.random() < 0.5) son.dent(); }

  // ---------- mise en scène
  async jouer(brut: { quoi: string }, e: Etat): Promise<void> {
    const ev = brut as Evenement, moi = this.moi, lent = this.tient[moi] ? 1.3 : 0.9;
    switch (ev.quoi) {
      case 'descente': this.tient = this.tient.map((_, s) => ev.joueurs.includes(s)); this.main = this.main.map(() => 0); this.dire(ev.numero === DESCENTES ? 'Dernière descente.' : `Descente ${ev.numero}.`, 1800); await this.attendre(0.9); return;
      case 'or': {
        await this.remonter({ or: ev.valeur }, lent);
        this.dire(ev.part ? `${dents(ev.valeur)} en or.${ev.qui.length > 1 ? ` ${ev.part} chacun${ev.reste ? `, ${ev.reste} au bord` : ''}.` : ''}` : `${dents(ev.valeur)}. Trop peu pour partager : ça reste au bord.`, 2600);
        this.chaine.pendu.clear(); const vols: Promise<void>[] = []; let n = 0;
        const creer = (vers: THREE.Vector3, dans: Morceau[]): void => { const m = this.dent(); this.placer(m, v(0, 0, SORTI - 0.1)); dans.push(m); vols.push(this.lancer(m, vers, n++ * 0.03)); };
        for (let i = 0; i < ev.part; i++) for (const s of ev.qui) creer(this.placeTas(s, this.tas[s].length), this.tas[s]);
        for (let i = 0; i < ev.reste; i++) creer(this.placeBord(this.bord.length), this.bord);
        for (const s of ev.qui) this.main[s] += ev.part;
        await Promise.all(vols); await this.redescendre(); return;
      }
      case 'avertissement': {
        await this.remonter({ horreur: ev.horreur }, lent); son.refus(); this.regie.trembler(0.006);
        this.dire(`${PREMIERE[ev.horreur]}${this.prevenu ? '' : ' Si la même remonte, ceux qui tiennent perdent tout.'}`, this.prevenu ? 2600 : 4800); await this.attendre(this.prevenu ? 0.5 : 2.2); this.prevenu = true;
        this.chaine.pendu.clear(); const m = this.horreur(ev.horreur); this.placer(m, v(0, 0, SORTI - 0.12)); this.vues.set(ev.horreur, m); await this.voler(m, this.placeHorreur(ev.horreur), 0.55, 0.10); son.poser(); await this.redescendre(); return;
      }
      case 'prise': {
        await this.remonter({ horreur: ev.horreur }, lent); this.dire(DEUXIEME[ev.horreur], 3600);
        const trou = v(0, 0, -0.3), autre = this.vues.get(ev.horreur), rouge = document.querySelector<HTMLElement>('#rouge')!;
        this.courant.value = 0.12; son.gresiller(); await this.attendre(0.55); if (autre) { this.vues.delete(ev.horreur); void this.voler(autre, v(0, 0, 0.30), 0.30, 0.2, 9); }
        await this.attendre(0.3); this.courant.value = 1; son.claquer(); for (const s of ev.qui) this.secouer(s, 0);
        if (ev.qui.includes(moi)) { this.regie.trembler(0.04); void this.regie.animer(1.6, k => { rouge.style.opacity = String(0.8 * (1 - k)); }); }
        const l = [...this.tas.flatMap(x => x.splice(0)), ...this.bord.splice(0)];
        await Promise.all([this.redescendre(), ...(autre ? [this.voler(autre, trou, 0.4, 0).then(() => this.retirer(autre))] : []), ...l.map(async (m, i) => { await this.attendre((i % 12) * 0.03); await this.voler(m, trou, 0.45, 0.22, 7); this.retirer(m); })]);
        this.main = this.main.map(() => 0); this.tient = this.tient.map(() => false);
        this.dire(ev.qui.includes(moi) ? (ev.perdu[moi] ? `Tu perds ${dents(ev.perdu[moi])}.` : 'Tu n’avais rien à perdre.') : 'Tu avais lâché à temps.', 2800); await this.attendre(2); return;
      }
      case 'pret': if (ev.qui !== moi) { const p = this.pt(ev.qui, 0.02, 0.60, 0.015); this.tendre(ev.qui, p); void this.attendre(0.28).then(() => { son.poser(); this.tendre(ev.qui, null); }); } return;
      case 'lache': {
        son.dent(); const lui = ev.qui.filter(s => s !== moi).map(s => this.nom(s)), toi = ev.qui.includes(moi);
        this.dire(toi && !lui.length ? `Tu lâches.${ev.gagne ? ` Tu ramasses aussi ${ev.gagne} au bord.` : ''}` : `${[...(toi ? ['Toi'] : []), ...lui].join(' et ')} ${ev.qui.length > 1 ? (toi ? 'lâchez' : 'lâchent') : 'lâche'} la chaîne.`, 2800);
        const vols: Promise<void>[] = []; let n = 0;
        for (const s of ev.qui) { if (s !== moi) this.tendre(s, this.gamelle(s)); const [x, y] = this.gamelle(s); for (const m of [...this.tas[s].splice(0), ...this.bord.splice(0, ev.gagne)]) vols.push(this.lancer(m, v(x, y, 0.05), n++ * 0.03).then(() => this.retirer(m))); this.main[s] = 0; this.tient[s] = false; }
        await Promise.all(vols); this.sac = [...ev.sac]; for (const s of ev.qui) this.tendre(s, null); await this.attendre(0.6); return;
      }
      case 'remontee': {
        const l = [...this.vues.values(), ...this.bord.splice(0)]; this.vues.clear();
        await Promise.all(l.map(async (m, i) => { await this.attendre(i * 0.08); await this.voler(m, v(0, 0, -0.4), 0.5, 0.25, 5); this.retirer(m); })); if (l.length) son.poser(); await this.attendre(0.4); return;
      }
    }
    void e;
  }

  // ---------- à nous
  choisir(e: Etat, envoyer: (a: unknown) => void): void {
    const { ui, moi } = this, [tx, ty, tz] = this.plan.treuil, [gx, gy] = this.gamelle(moi), bilan = `Tu tiens ${dents(e.main[moi])}. À l’abri\u00a0:\u00a0${e.sac[moi]}.`, finir = (a: unknown): void => { ui.poser([]); this.dire('Tu as choisi. On attend les autres.', 0); envoyer(a); };
    this.dire(bilan, 0);
    ui.poser([
      { nom: 'Tourner', centre: [tx - 0.02, ty - 0.03, tz - 0.08], taille: [0.28, 0.2, 0.36], style: 'dessus', action: () => finir({ faire: 'tourner' }), survol: k => this.dire(k ? 'Tourner : rester, et remonter encore quelque chose.' : bilan, 0) },
      { nom: 'Lâcher', centre: [gx, gy, 0.04], taille: [0.25, 0.23, 0.10], style: 'dedans', action: () => finir({ faire: 'lacher' }), survol: k => this.dire(k ? 'Lâcher : mettre ton or à l’abri, et attendre la prochaine descente.' : bilan, 0) },
    ]);
  }

  protected vivre(t: number): void { this.chaine.crochet.rotation.z = Math.sin(t * 1.3) * 0.03; this.lueur.material.opacity = 0.045 + 0.02 * Math.sin(t * 0.8); }
}
