import type { Point } from "./motion";

export type TransitRoute = Readonly<{ id: string; destination: string; seconds: number; stops: readonly Point[] }>;
export class TransitJourney {
  private elapsed = 0;
  private route: TransitRoute | null = null;
  board(route: TransitRoute, permitted: boolean, atStation: boolean): boolean {
    if (this.route || !permitted || !atStation || !route.id || !route.destination ||
        !Number.isFinite(route.seconds) || route.seconds <= 0 || route.stops.length < 2 ||
        route.stops.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.z))) return false;
    this.route = { ...route, stops: route.stops.map(p => ({ ...p })) };
    this.elapsed = 0;
    return true;
  }
  step(dt: number) {
    const route = this.route;
    if (!route) return null;
    this.elapsed = Math.min(route.seconds, this.elapsed + (Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0));
    const progress = this.elapsed / route.seconds;
    const index = Math.min(route.stops.length - 2, Math.floor(progress * (route.stops.length - 1)));
    const t = progress * (route.stops.length - 1) - index;
    const a = route.stops[index], b = route.stops[index + 1];
    return { destination: route.destination, progress, arrived: progress === 1,
      position: { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t } };
  }
  disembark() {
    if (!this.route || this.elapsed < this.route.seconds) return null;
    const destination = this.route.destination;
    this.route = null;
    return destination;
  }
  cancel() { this.route = null; this.elapsed = 0; }
}
