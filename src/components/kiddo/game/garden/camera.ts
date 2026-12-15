import { clamp, clearance, ease, type Point, type Wall } from "../motion.ts";

const arc = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

// Keep the player's orbit separate from the angle needed to see around a prop.
// Only the requested orbit affects a held stick. A camera correction must never
// steer the character into a circle while backing up against the railing.
export class GardenCamera {
  yaw = 0;
  orbit = 0;
  pitch = -0.042;
  radius = 4.26;
  focus = 1.04;
  private previous?: Point;
  private moving = false;
  private steeringOffset = 0;

  steeringYaw(active: boolean) {
    if (!this.moving) this.steeringOffset = this.yaw - this.orbit;
    this.moving = active;
    return this.orbit + this.steeringOffset;
  }

  follow(p: Point, yaw: number, pitch: number, length: number, dt: number, walls: Wall[]) {
    dt = clamp(dt, 0, 0.1);
    const input = arc(yaw - this.orbit);
    this.orbit += clamp(ease(0, input, 14, dt), -4 * dt, 4 * dt);
    this.pitch = ease(this.pitch, pitch, 12, dt);
    // Look ahead along actual travel so a corner entering the sight line
    // from the side doesn't take the whole boom away in one frame.
    const lead = dt && this.previous ? Math.min(0.14 / dt, 8) : 0;
    const future = {
      x: p.x + (p.x - (this.previous?.x ?? p.x)) * lead,
      z: p.z + (p.z - (this.previous?.z ?? p.z)) * lead,
    };
    this.previous = { x: p.x, z: p.z };
    // A predicted pivot inside a wall isn't a valid observation.
    const pivot = clearance(future, 0, 0, 1, walls, this.focus) > 0 ? future : p;
    const room = (angle: number, at = p) =>
      clearance(at, angle, this.pitch, length, walls, this.focus, 0.2);
    const framing = Math.min(length, 2.85);
    const stable = Math.min(2.3, framing, room(this.yaw));
    let preferred = this.orbit;
    if (
      Math.abs(arc(this.orbit - this.yaw)) > 0.025 ||
      room(this.orbit) < framing ||
      room(this.orbit, pivot) < framing
    ) {
      // Find the best angle within the *connected* clear arc. Never swing
      // through a blocked sector just because the other side looks better.
      let best = -Infinity;
      const consider = (angle: number) => {
        const now = room(angle);
        if (now + 1e-6 < stable) return false;
        const range = Math.min(framing, now, room(angle, pivot));
        const score =
          range - 0.36 * Math.abs(arc(angle - this.orbit)) - 0.15 * Math.abs(arc(angle - this.yaw));
        if (score > best + 1e-6) {
          best = score;
          preferred = angle;
        }
        return true;
      };
      consider(this.yaw);
      const delta = arc(this.orbit - this.yaw);
      const step = Math.PI / 36;
      // Allow a modest temporary retraction when the full path back to the
      // requested angle is clear. Otherwise two planters can trap recenter.
      let restore =
        Math.abs(delta) > step && room(this.orbit) >= framing && room(this.orbit, pivot) >= framing;
      for (let a = step; restore && a < Math.abs(delta); a += step) {
        const angle = this.yaw + Math.sign(delta) * a;
        restore = room(angle) >= 2.3 && room(angle, pivot) >= 2.3;
      }
      if (restore) preferred = this.orbit;
      else
        for (const sign of [1, -1]) {
          for (let i = 1; i <= 20; i++) {
            if (delta * sign > (i - 1) * step && delta * sign <= i * step) consider(this.orbit);
            if (!consider(this.yaw + sign * i * step)) break;
          }
        }
    }
    const turn = arc(preferred - this.yaw);
    const rate = Math.abs(input) > 0.01 ? 4 : 3.2;
    this.yaw += clamp(ease(0, turn, 18, dt), -rate * dt, rate * dt);
    let limit = room(this.yaw);
    // A narrow aisle, an opening leaf or a sudden reversal can invalidate the
    // whole local arc. Choose a collision-free view on the same frame rather
    // than putting the lens inside the avatar. Prefer the nearest usable angle.
    if (limit < 1.65) {
      let best = limit,
        escape = this.yaw;
      for (let i = 1; i <= 36; i++) {
        for (const sign of [-1, 1]) {
          const candidate = this.yaw + (sign * i * Math.PI) / 36;
          const free = room(candidate);
          if (free > best) {
            best = free;
            escape = candidate;
          }
        }
        if (best >= 2.1) break;
      }
      this.yaw = escape;
      limit = best;
      this.radius = Math.max(this.radius, Math.min(2.1, limit));
    }
    const ahead = room(this.yaw + clamp(turn, -0.24, 0.24), pivot);
    const desired = Math.min(limit, Math.max(framing, ahead));
    this.radius = Math.min(limit, ease(this.radius, desired, desired < this.radius ? 14 : 5, dt));
    const reach = this.radius * Math.cos(this.pitch);
    return {
      x: p.x + Math.sin(this.yaw) * reach,
      y: this.focus + this.radius * Math.sin(this.pitch),
      z: p.z + Math.cos(this.yaw) * reach,
    };
  }
}
