// La Saignée à plusieurs : un paquet au milieu, un bocal devant chacun.
import * as THREE from 'three';
import { image, v, type P3 } from '../cuisson';
import type { Objet as Zone } from '../interface';
import { refusInstrument, refusTirer, VISE, type Etat, type Evenement } from '../multi/saignee';
import type { Morceau } from '../plateau';
import { Bocal, EP, fabriquerCarte, HC, LC } from '../saignee/pieces';
import { INSTRUMENTS, total, type Instrument } from '../saignee/regles';
import type { PlanSaignee } from '../saignee/table';
import { son } from '../son';
import { Salle, type Ligne } from './salle';

const NOMS: Record<Instrument, [string, string]> = {
  pince: ['Pince', 'ta dernière carte retourne dans le paquet.'], crochet: ['Crochet', 'la dernière carte de quelqu’un retourne dans le paquet.'],
  garrot: ['Garrot', 'si tu perds, tu verses un verre de moins.'], entaille: ['Scalpel', 'quelqu’un verse un verre de plus s’il perd.'],
  miroir: ['Miroir', 'montre la carte cachée de quelqu’un.'], aiguille: ['Seringue', 'tire pour toi la meilleure carte du paquet.'],
  petitPoids: ['Poids de 17', 'la cible devient 17.'], grosPoids: ['Poids de 24', 'la cible devient 24.'],
};
const verres = (n: number) => `${n} verre${n > 1 ? 's' : ''}`, tactile = matchMedia('(pointer: coarse)').matches;
const PAQUET: P3 = [0, 0.02, 0.02], BALANCE: P3 = [-0.52, -0.16, 0.10], CACHE = 0x100;
interface Carte extends Morceau { valeur: number; dos: boolean }

export class TableSaignee extends Salle<Etat> {
  protected readonly source = { nom: 'saignee', groupes: [...INSTRUMENTS] as string[], gains: {}, pieces: [] };
  private infirmerie!: PlanSaignee;
  private planche!: THREE.Texture;
  private readonly matieres: THREE.MeshBasicMaterial[] = [];
  private cartes: Carte[][] = [];
  private poses: Morceau[][] = [];
  private bocaux: { b: Bocal; ombre: THREE.Mesh }[] = [];
  private readonly paquet: THREE.Object3D[] = [];
  /** Ce qu'on sait des mains, au fur et à mesure que les cartes tombent. */
  private vues: number[][] = [];
  private decouvert = false;

  protected async monter(plan: PlanSaignee): Promise<void> {
    this.infirmerie = plan; this.graine = 11; this.planche = await image('saignee/cartes.webp'); this.planche.colorSpace = THREE.SRGBColorSpace;
    for (const x of INSTRUMENTS) this.objets[x].removeFromParent();
    for (let i = 0; i < 14; i++) { const c = this.creer(0); c.position.copy(v(PAQUET[0], PAQUET[1], EP * (i + 0.5))); c.rotation.set(0, Math.sin(i * 5) * 0.05, Math.PI); this.scene.add(c); this.paquet.push(c); }
    this.scene.add(this.creerOmbre(LC * 1.25, HC * 1.2, 0, PAQUET[0], PAQUET[1]));
  }
  private creer(n: number): THREE.Object3D { return fabriquerCarte(this.planche, this.matieres, n); }

  // ---------- état
  debut(e: Etat): void { this.vider(); this.preparerPlaces(e, () => 1); }
  remettre(e: Etat): void {
    this.vider(); this.preparerPlaces(e, s => e.sang[s] / e.sangMax);
    e.instruments.forEach((l, s) => l.forEach((x, i) => { const m = this.instrument(s, x); this.placer(m, this.placeInstrument(s, i)); this.poses[s].push(m); }));
    e.mains.forEach((l, s) => l.forEach((n, i) => { const m = this.carte(n || CACHE); this.cartes[s].push(m); this.placer(m, this.place(s, i, l.length)); this.orienter(m, s); m.dos = !n || (i === 0 && s !== this.moi && !e.voit[this.moi][s]); m.o.rotation.z = m.dos ? Math.PI : 0; }));
    this.vues = e.mains.map(l => l.map(n => n || CACHE));
  }
  private vider(): void {
    for (const l of this.cartes) for (const m of l) this.oublier(m);
    for (const l of this.poses) for (const m of l) this.retirer(m);
    for (const { b, ombre } of this.bocaux) { b.g.removeFromParent(); ombre.removeFromParent(); }
    this.cartes = []; this.poses = []; this.bocaux = []; this.vues = []; this.decouvert = false;
  }
  private preparerPlaces(e: Etat, plein: (s: number) => number): void {
    e.sang.forEach((_, s) => {
      this.cartes.push([]); this.poses.push([]); this.vues.push([]);
      const b = new Bocal(this.infirmerie.bocal), [x, y] = this.placeBocal(s), t = s === this.moi ? 1 : 0.86; b.g.position.copy(v(x, y, 0)); b.g.scale.setScalar(t); b.niveler(plein(s));
      const ombre = this.creerOmbre(0.15 * t, 0.15 * t, 0, x, y); this.scene.add(b.g, ombre); this.bocaux.push({ b, ombre });
    });
  }
  private placeBocal(s: number): [number, number] { const [x, y] = s === this.moi ? [-0.44, -0.47] : this.pt(s, 0.25 * this.flanc(s), 0.50); return [x, y]; }
  private placeInstrument(s: number, i: number): THREE.Vector3 { return v(...(s === this.moi ? [[0.44, -0.30, 0.002], [0.62, -0.32, 0.002], [0.52, -0.50, 0.002]][i] as P3 : this.pt(s, (i - 1) * 0.13, 0.575, 0.002))); }
  private instrument(s: number, x: Instrument): Morceau { const m = this.morceau(x, this.infirmerie.objets[x], 0.12); m.o.rotation.y = this.face(s); if (s !== this.moi) m.o.scale.setScalar(0.85); return m; }

  // ---------- cartes
  private carte(n: number): Carte { const o = this.creer(n === CACHE ? 0 : n), ombre = this.creerOmbre(LC * 1.1, HC * 1.1); this.scene.add(o, ombre); return { o, ombre, valeur: n, dos: true }; }
  private oublier(m: Carte): void { this.retirer(m); m.o.traverse(x => { if (x instanceof THREE.Mesh) { x.geometry.dispose(); x.material.dispose(); this.matieres.splice(this.matieres.indexOf(x.material), 1); } }); }
  /** Les cartes des autres sont tournées à moitié vers nous, pour qu'on puisse les lire. */
  private orienter(m: Carte, s: number): void { m.o.rotation.y = s === this.moi ? 0 : -THREE.MathUtils.degToRad(this.angle(s)) * 0.45; }
  private place(s: number, i: number, n: number): THREE.Vector3 {
    const moi = s === this.moi, pas = Math.min(LC + (moi ? 0.012 : -0.012), (moi ? 0.50 : 0.34) / Math.max(1, n - 1)), k = (i - (n - 1) / 2) * pas - (i ? 0 : 0.012), z = 0.003 + i * 0.0022;
    return v(...(moi ? [0.02 + k, -0.44, z] as P3 : this.pt(s, -k - 0.02, 0.42, z)));
  }
  private async rangee(s: number): Promise<void> { const l = this.cartes[s]; await Promise.all(l.map((m, i) => this.voler(m, this.place(s, i, l.length), 0.22, 0))); }
  private async retourner(m: Carte, dos: boolean, duree = 0.35): Promise<void> {
    if (m.dos === dos) return;
    m.dos = dos; son.carte(); const de = m.o.rotation.z, y = m.o.position.y, vol = m.vol;
    await this.regie.animer(duree, k => { const s = k * k * (3 - 2 * k); m.o.rotation.z = de + ((dos ? Math.PI : 0) - de) * s; if (m.vol === vol) m.o.position.y = y + Math.sin(Math.PI * s) * 0.075; });
  }
  private async distribuer(s: number, valeur: number): Promise<void> {
    const m = this.carte(valeur || CACHE), l = this.cartes[s]; this.placer(m, v(PAQUET[0], PAQUET[1], 0.022)); m.o.rotation.z = Math.PI; this.orienter(m, s); l.push(m); son.carte();
    await Promise.all([this.voler(m, this.place(s, l.length - 1, l.length), 0.34, 0.09, 0, false), ...l.slice(0, -1).map((x, i) => this.voler(x, this.place(s, i, l.length), 0.3, 0))]);
    if (valeur) await this.retourner(m, false, 0.26);
    this.vues[s].push(valeur || CACHE);
  }
  /** On apprend la carte cachée de quelqu'un : on la remplace par la vraie, puis on la retourne. */
  private async devoiler(s: number, valeur: number): Promise<void> {
    const m = this.cartes[s][0]; if (!m) return;
    if (m.valeur !== valeur) { const n = this.carte(valeur); this.placer(n, m.o.position); n.o.rotation.copy(m.o.rotation); this.cartes[s][0] = n; this.oublier(m); }
    this.vues[s][0] = valeur; await this.retourner(this.cartes[s][0], false, 0.45);
  }
  private async ramasser(): Promise<void> {
    const l = this.cartes.flatMap(x => x.splice(0)); this.vues = this.vues.map(() => []); if (!l.length) return; son.carte();
    await Promise.all(l.map(async m => { void this.retourner(m, true, 0.2); await this.voler(m, v(PAQUET[0], PAQUET[1], 0.022), 0.4, 0.06, 0, false); this.oublier(m); }));
  }

  titre(e: Etat): [string, string] { return [e.enjeu > 1 ? `Enjeu ${verres(e.enjeu)}` : 'Enjeu 1 verre', `${e.cible}`]; }
  ligne(e: Etat, s: number): Ligne {
    const l = this.vues[s] ?? [], su = l.filter(n => n !== CACHE), t = total(su), p = e.poids[s] ?? 0;
    return { mort: !e.sang[s], valeur: l.length ? (su.length < l.length ? `? + ${t}` : `${t}`) : '', note: `${e.sang[s]} ♥${p ? ` ${p > 0 ? '+' : '−'}${Math.abs(p)}` : ''}` };
  }

  // ---------- mise en scène
  async jouer(brut: { quoi: string }, e: Etat, suite: { quoi: string }[]): Promise<void> {
    const ev = brut as Evenement, moi = this.moi;
    switch (ev.quoi) {
      case 'donne': {
        await this.ramasser(); this.decouvert = false; this.attention(null);
        this.dire(ev.enjeu > 1 ? `Donne ${ev.donne}. Le perdant verse ${verres(ev.enjeu)}.` : `Donne ${ev.donne}. Un verre pour le perdant.`, 3400);
        for (let i = 0; i < Math.max(...ev.recus.map(l => l.length)); i++) { await Promise.all(ev.recus.map(async (l, s) => { if (l[i]) await this.donner(s, l[i]); })); son.metal(); }
        return;
      }
      case 'carte': {
        const tour = !ev.cachee && !suite.some(x => x.quoi === 'donne') && ev.a !== moi;
        if (tour) { this.tendre(ev.a, PAQUET); if (!ev.choisie) this.dire(`${this.nom(ev.a)} tire.`, 1600); await this.attendre(0.5); this.tendre(ev.a, null); }
        await this.distribuer(ev.a, ev.carte);
        if (ev.a === moi && !ev.cachee && total(this.vues[moi]) > e.cible && !this.decouvert) this.dire('C’est trop. Les autres ne le savent peut-être pas.', 3000);
        return;
      }
      case 'trouve': await this.donner(ev.a, ev.instrument); son.metal(); this.dire(ev.a === moi ? `Sous la carte : ${NOMS[ev.instrument][0].toLowerCase()}.` : `${this.nom(ev.a)} trouve quelque chose sous la carte.`, 2400); await this.attendre(0.5); return;
      case 'reste': if (ev.de !== moi) { const p = this.pt(ev.de, 0, 0.56, 0.02); this.tendre(ev.de, p); await this.attendre(0.3); son.poser(); this.tendre(ev.de, null); this.dire(`${this.nom(ev.de)} reste.`, 1800); await this.attendre(0.7); } return;
      case 'tour': this.attention(ev.a); return;
      case 'instrument': return this.employer(ev, e);
      case 'verdict': return this.juger(ev, e);
      case 'mort': { const l = this.poses[ev.qui].splice(0); for (const m of l) void this.ranger(m, ev.qui); void this.saigner(ev.qui, 0); if (ev.qui !== moi) await this.affaisser(ev.qui); return; }
    }
  }
  private async donner(s: number, x: Instrument): Promise<void> { const m = this.instrument(s, x); m.o.position.copy(v(0, 0.02, 0.55)); this.poses[s].push(m); await this.voler(m, this.placeInstrument(s, this.poses[s].length - 1), 0.36, 0.12); }
  private async saigner(s: number, niveau: number): Promise<void> {
    const { b } = this.bocaux[s], de = b.niveau; if (de === niveau) return;
    son.couler(); await this.regie.animer(1.3, k => b.niveler(de + (niveau - de) * k * k * (3 - 2 * k)));
  }
  private async employer(ev: Extract<Evenement, { quoi: 'instrument' }>, e: Etat): Promise<void> {
    const { de } = ev, moi = de === this.moi, [m] = this.poses[de].splice(ev.rang, 1), [nom] = NOMS[ev.instrument], c = ev.cible ?? de, qui = c === this.moi ? 'toi' : this.nom(c);
    if (!m) return;
    if (!moi) { this.attention(de); this.dire(ev.cible === undefined ? `${this.nom(de)} prend : ${nom.toLowerCase()}.` : `${this.nom(de)} prend : ${nom.toLowerCase()}, contre ${qui}.`, 2600); this.tendre(de, [m.o.position.x, -m.o.position.z, 0.03]); await this.attendre(0.45); this.tendre(de, null); } else this.dire('');
    const main = this.place(c, 1, 2), cartes: P3 = [main.x, -main.z, 0.09], corps: P3 = c === this.moi ? [0.05, -0.72, 0.18] : this.pt(c, 0.1, 0.72, 0.12);
    const vers = { pince: cartes, crochet: cartes, garrot: corps, entaille: corps, miroir: cartes, aiguille: [PAQUET[0], PAQUET[1], 0.07] as P3, petitPoids: BALANCE, grosPoids: BALANCE }[ev.instrument];
    son.metal(); await this.voler(m, v(...vers), 0.5, 0.10);
    switch (ev.instrument) {
      case 'pince': case 'crochet': {
        const x = this.cartes[c].pop(); this.vues[c].pop();
        if (x) { await this.retourner(x, true, 0.25); await this.voler(x, v(PAQUET[0], PAQUET[1], 0.022), 0.35, 0.10, 0, false); this.oublier(x); await this.rangee(c); }
        this.dire(`Le ${ev.carte} retourne dans le paquet.`, 2400); break;
      }
      case 'garrot': this.dire(moi ? 'Ton bras devient froid. Un verre de moins si tu perds.' : `${this.nom(de)} serre son garrot : un verre de moins.`, 2800); await this.attendre(0.8); break;
      case 'entaille': son.piqure(); if (c !== this.moi) this.secouer(c, 5); this.dire(c === this.moi ? 'La lame sur ton poignet. Un verre de plus si tu perds.' : `La lame est prête. Un verre de plus pour ${qui}.`, 2800); await this.attendre(0.8); break;
      case 'miroir':
        if (moi && ev.carte) { await this.devoiler(c, ev.carte); this.dire(`${this.nom(c)} cachait un ${ev.carte}.`, 2800); await this.attendre(0.6); }
        else { this.dire(`${this.nom(de)} regarde ${c === this.moi ? 'ta carte cachée' : `la carte cachée de ${qui}`}.`, 2800); await this.attendre(1.1); } break;
      case 'aiguille': son.piqure(); this.dire(moi ? 'L’aiguille trouve ce qu’il te faut.' : `${this.nom(de)} pique dans le paquet.`, 2400); await this.attendre(0.6); break;
      case 'petitPoids': case 'grosPoids': son.levier(); this.regie.trembler(0.006); this.dire(`La balance bouge. Il faut viser ${e.cible}.`, 3000); await this.attendre(0.9); break;
    }
    await this.ranger(m, de); await Promise.all(this.poses[de].map((x, i) => this.voler(x, this.placeInstrument(de, i), 0.2, 0)));
  }
  private async juger(ev: Extract<Evenement, { quoi: 'verdict' }>, e: Etat): Promise<void> {
    const moi = this.moi, rouge = document.querySelector<HTMLElement>('#rouge')!, noms = (l: number[]) => l.map(s => (s === moi ? 'toi' : this.nom(s))).join(' et ');
    this.attention(null); this.dire('On retourne.', 1400); await this.sePencher(true);
    await Promise.all(ev.mains.map((l, s) => (l.length && s !== moi ? this.devoiler(s, l[0]) : Promise.resolve()))); this.decouvert = true; await this.attendre(1.1); void this.sePencher(false);
    if (!ev.perdants.length) { this.dire('Tout le monde à égalité. Personne ne saigne.', 3000); await this.attendre(2); return; }
    const seul = ev.perdants.length === 1 ? ev.perdants[0] : null;
    this.dire(seul !== null ? this.phrase(seul, `Tu perds, avec ${ev.totaux[seul]}.`, `perd, avec ${ev.totaux[seul]}.`) : `Perdants : ${noms(ev.perdants)}.`, 4000); await this.attendre(1.8);
    const paient = ev.perdants.filter(s => ev.verres[s]);
    if (!paient.length) { this.dire('Le garrot tient. Rien ne coule.', 2600); await this.attendre(1.5); return; }
    if (paient.includes(moi)) { rouge.style.opacity = '.7'; this.regie.trembler(0.014); if (!ev.sang[moi]) son.acouphene(); } else son.gresiller();
    for (const s of paient) if (s !== moi) this.secouer(s, 7);
    await Promise.all(paient.map(s => this.saigner(s, ev.sang[s] / e.sangMax)));
    const p = seul ?? (paient.includes(moi) ? moi : null);
    this.dire(p === null ? `Ça coule pour ${noms(paient)}.` : this.phrase(p, `Tu verses ${verres(ev.verres[p])}. Il t’en reste ${ev.sang[p]}.`, `verse ${verres(ev.verres[p])}. Reste ${ev.sang[p]}.`), 3000);
    const o = Number(rouge.style.opacity); await this.regie.animer(1.3, k => { rouge.style.opacity = String(o * (1 - k)); });
  }

  // ---------- à nous
  private touche = -1;
  choisir(e: Etat, envoyer: (a: unknown) => void): void {
    const { ui, moi } = this, finir = (a: unknown): void => { ui.poser([]); this.dire(''); this.touche = -1; envoyer(a); }, non = refusTirer(e), autres = e.sang.flatMap((x, s) => (x && s !== moi ? [s] : []));
    const principal = (): void => ui.poser([
      ...e.instruments[moi].map((x, i): Zone => {
        const [nom, effet] = NOMS[x], p = this.placeInstrument(moi, i), texte = `${nom} : ${effet}`;
        return { nom: texte, centre: [p.x, -p.z, 0.03], taille: [0.17, 0.17, 0.06], style: 'muet', survol: k => { const m = this.poses[moi][i]; if (m) this.lever(m, k > 0); if (!tactile) this.dire(k ? texte : '', 0); },
          action: () => {
            if (tactile && this.touche !== i) { this.touche = i; this.dire(`${texte} Touche encore pour t’en servir.`, 5000); return; }
            const refus = refusInstrument(e, x); if (refus) { son.refus(); this.dire(refus); return; }
            if (!VISE.includes(x)) { finir({ faire: 'employer', rang: i }); return; }
            const l = autres.filter(s => refusInstrument(e, x, s) === null);
            if (l.length === 1) { finir({ faire: 'employer', rang: i, cible: l[0] }); return; }
            this.dire(`${nom} : contre qui ?`, 0); ui.poser(l.map(s => ({ nom: this.nom(s), ...this.zone(s), style: 'dedans', action: () => finir({ faire: 'employer', rang: i, cible: s }) })), { texte: 'Annuler', action: () => { this.dire(''); principal(); } });
          } };
      }),
      { nom: verres(e.sang[moi]), centre: [...this.placeBocal(moi), 0.1], taille: [0.13, 0.13, 0.2], style: 'dedans', action: () => this.dire('Ton sang. Quand le bocal est vide, c’est fini.', 3200) },
      { nom: 'Tirer', centre: [PAQUET[0], PAQUET[1], 0.01], taille: [0.16, 0.20, 0.03], action: () => { if (non) { son.refus(); this.dire(non); } else finir({ faire: 'tirer' }); } },
      { nom: `Rester à ${total(e.mains[moi])}`, centre: [0.02, -0.44, 0.01], taille: [0.62, 0.17, 0.02], action: () => { son.poser(); finir({ faire: 'rester' }); } },
    ]);
    principal();
  }

  protected vivre(_t: number, _dt: number, l: number): void {
    for (const m of this.matieres) m.color.setRGB(0.10 + 0.40 * l, 0.11 + 0.38 * l, 0.09 + 0.28 * l);
    for (const { b } of this.bocaux) b.matiere.uniforms['vive'].value = l * 0.6;
  }
}
