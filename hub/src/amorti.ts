/** Une valeur qui en rattrape une autre sans jamais sauter : elle part doucement, arrive doucement, et ne dépasse pas. */
export class Amorti {
  x = 0;
  private v = 0;
  /** `vif` : elle a presque rejoint le but au bout de 5 / vif secondes. Exact quelle que soit la durée de l'image. */
  suivre(but: number, dt: number, vif: number): number {
    const e = this.x - but, k = this.v + vif * e, f = Math.exp(-vif * dt);
    this.x = but + (e + k * dt) * f; this.v = (this.v - vif * k * dt) * f;
    return this.x;
  }
  remettre(): void { this.x = this.v = 0; }
}
