import type { Point } from "./motion";

export type Guide = Readonly<{ id: string; position: Point; greeting: string; lesson: string }>;
export type GuidePose = "idle" | "greet" | "listen";
export class CitizenBehavior {
  private active: string | null = null;
  private greeted: string | null = null;
  update(player: Point, guides: readonly Guide[], enabled = true) {
    let nearest: Guide | null = null;
    let distance = 3;
    if (enabled && Number.isFinite(player.x) && Number.isFinite(player.z)) {
      for (const guide of guides) {
        const d = Math.hypot(player.x - guide.position.x, player.z - guide.position.z);
        if (guide.id && d < distance) { nearest = guide; distance = d; }
      }
    }
    if (this.active !== nearest?.id) this.active = null;
    const greet = nearest !== null && this.greeted !== nearest.id;
    this.greeted = nearest?.id ?? null;
    const pose: GuidePose = this.active ? "listen" : greet ? "greet" : "idle";
    return { nearby: nearest?.id ?? null, pose, greeting: greet ? nearest?.greeting : undefined };
  }
  interact(id: string, player: Point, guides: readonly Guide[], enabled = true) {
    const state = this.update(player, guides, enabled);
    if (state.nearby !== id) return null;
    const guide = guides.find(g => g.id === id);
    if (!guide) return null;
    this.active = id;
    return guide.lesson;
  }
  dismiss() { this.active = null; }
}
