/** Renderer-independent sensory mix. Consumers apply gains to user-enabled audio only. */
export type AmbientMix = { outdoor: number; indoor: number; exposure: number; reverb: number };
export class AmbientTransition {
  private blend = 0;
  step(indoors: boolean, dt: number, soundEnabled: boolean): AmbientMix {
    const seconds = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0;
    const target = indoors ? 1 : 0;
    this.blend += (target - this.blend) * -Math.expm1(-3 * seconds);
    const p = this.blend;
    return {
      outdoor: soundEnabled ? Math.cos(p * Math.PI / 2) : 0,
      indoor: soundEnabled ? Math.sin(p * Math.PI / 2) : 0,
      exposure: 1 - 0.18 * p,
      reverb: soundEnabled ? 0.25 * p : 0,
    };
  }
}
