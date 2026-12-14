import type { Point } from "./motion";

export type Entrance = Readonly<{ id: string; outside: Point; inside: Point; radius: number }>;
export type InteriorState = Readonly<{ room: string; returnPoint: Point }>;
export type Transition = { position: Point; interior: InteriorState | null };

const valid = (p: Point) => Number.isFinite(p.x) && Number.isFinite(p.z);
const copy = (p: Point): Point => ({ x: p.x, z: p.z });

/** Select only a reachable entrance. Ties retain registry order. */
export function nearbyEntrance(position: Point, entrances: readonly Entrance[]): Entrance | null {
  if (!valid(position)) return null;
  let nearest: Entrance | null = null;
  let distance = Infinity;
  for (const entrance of entrances) {
    if (!entrance.id || !valid(entrance.outside) || !valid(entrance.inside) ||
        !Number.isFinite(entrance.radius) || entrance.radius <= 0) continue;
    const d = Math.hypot(position.x - entrance.outside.x, position.z - entrance.outside.z);
    if (d <= entrance.radius && d < distance) {
      nearest = entrance;
      distance = d;
    }
  }
  return nearest;
}

/** Caller supplies authored, collision-checked spawn points. No ledger writes. */
export function enterInterior(position: Point, interior: InteriorState | null,
  entrance: Entrance, permitted: boolean): Transition | null {
  if (interior || !permitted || !nearbyEntrance(position, [entrance])) return null;
  return { position: copy(entrance.inside),
    interior: { room: entrance.id, returnPoint: copy(entrance.outside) } };
}

/** Return to the authored outdoor spawn, not an arbitrary interior coordinate. */
export function leaveInterior(interior: InteriorState | null): Transition | null {
  if (!interior || !valid(interior.returnPoint)) return null;
  return { position: copy(interior.returnPoint), interior: null };
}
