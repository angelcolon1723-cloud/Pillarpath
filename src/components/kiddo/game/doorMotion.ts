/** Renderer-independent hinged door motion. Angles in radians, time in seconds. */
export class DoorMotion {
  private progress = 0;
  private target = 0;
  constructor(private readonly duration = 0.85, private readonly swing = Math.PI / 2) {
    if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(swing) ||
        Math.abs(swing) < 0.01 || Math.abs(swing) > Math.PI) throw new RangeError("Invalid door motion");
  }
  open() { this.target = 1; }
  close(occupied: boolean) { if (!occupied) this.target = 0; }
  step(dt: number, occupied = false) {
    if (occupied && this.target === 0 && this.progress > 0) this.target = 1;
    const delta = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) / this.duration : 0;
    this.progress += Math.sign(this.target - this.progress) *
      Math.min(Math.abs(this.target - this.progress), delta);
    const p = this.progress;
    return { angle: this.swing * p * p * (3 - 2 * p),
      passable: p === 1, moving: p !== this.target, fullyClosed: p === 0 };
  }
}
