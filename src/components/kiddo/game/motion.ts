export type Point = { x: number; z: number };
export type Wall = {
  left: number;
  right: number;
  front: number;
  back: number;
  bottom?: number;
  height: number;
};
export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
export function ease(a: number, b: number, rate: number, dt: number) {
  return Math.abs(a - b) < 0.00001 ? b : b + (a - b) * Math.exp(-rate * dt);
}

// Integrate the exponential velocity curve exactly, including the stopping tail.
export class Motor {
  vx = 0;
  vz = 0;
  phase = 0;
  heading = 0;
  stop() {
    this.vx = this.vz = 0;
  }
  step(p: Point, x: number, z: number, dt: number) {
    if (!Number.isFinite(dt) || dt <= 0) return !!(this.vx || this.vz);
    dt = Math.min(dt, 0.1);
    x = Number.isFinite(x) ? x : 0;
    z = Number.isFinite(z) ? z : 0;
    const rate = x || z ? 13 : 23;
    const vx = ease(this.vx, x, rate, dt),
      vz = ease(this.vz, z, rate, dt);
    const dx = x * dt + (this.vx - vx) / rate,
      dz = z * dt + (this.vz - vz) / rate;
    p.x += dx;
    p.z += dz;
    this.vx = vx;
    this.vz = vz;
    if (Math.hypot(vx, vz) < 0.015) this.stop();
    if (this.vx || this.vz) {
      const diff = Math.atan2(vx, vz) - this.heading;
      this.heading += Math.atan2(Math.sin(diff), Math.cos(diff)) * -Math.expm1(-15 * dt);
    }
    this.phase += Math.hypot(dx, dz) * 1.65;
    return !!(this.vx || this.vz);
  }
}
export function steering(x: number, z: number, yaw: number, speed: number) {
  if (![x, z, yaw, speed].every(Number.isFinite) || speed <= 0) return { x: 0, z: 0 };
  const r = Math.hypot(x, z);
  if (r <= 0.14) return { x: 0, z: 0 };
  const scale = (speed * Math.min(1, (r - 0.14) / 0.86)) / r;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return { x: (x * c + z * s) * scale, z: (z * c - x * s) * scale };
}

// Sweep the entire sight line, including the near plane. Raised boxes represent
// headers and ceilings. The pivot is the rendered focus, independent of gait.
export function clearance(
  p: Point,
  yaw: number,
  pitch: number,
  length: number,
  walls: Wall[],
  focus = 1.7,
) {
  const ix = 1 / (Math.sin(yaw) * Math.cos(pitch) || 1e-10);
  const iz = 1 / (Math.cos(yaw) * Math.cos(pitch) || 1e-10);
  const iy = 1 / (Math.sin(pitch) || 1e-10);
  const pad = 0.15;
  for (const w of walls) {
    const a = (w.left - pad - p.x) * ix,
      b = (w.right + pad - p.x) * ix;
    const c = (w.front - pad - p.z) * iz,
      d = (w.back + pad - p.z) * iz;
    const e = ((w.bottom ?? 0) - pad - focus) * iy,
      f = (w.height + pad - focus) * iy;
    const start = Math.max(0, Math.min(a, b), Math.min(c, d), Math.min(e, f));
    const end = Math.min(Math.max(a, b), Math.max(c, d), Math.max(e, f));
    if (start <= end && start < length) length = start;
  }
  return length;
}
export class Boom {
  yaw = 0;
  pitch = 0.31;
  radius = 9;
  follow(
    p: Point,
    yaw: number,
    pitch: number,
    length: number,
    dt: number,
    walls: Wall[],
    focus = 1.7,
  ) {
    const delta = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw));
    this.yaw += clamp(ease(0, delta, 14, dt), -5 * dt, 5 * dt);
    this.pitch = ease(this.pitch, pitch, 14, dt);
    // Look a fraction of a turn ahead to soften corner entry, but always
    // enforce current clearance immediately, even on a dropped frame.
    const limit = clearance(p, this.yaw, this.pitch, length, walls, focus);
    const ahead = clearance(
      p,
      this.yaw + clamp(delta, -0.32, 0.32),
      this.pitch,
      length,
      walls,
      focus,
    );
    const desired = Math.min(limit, ahead);
    this.radius = Math.min(limit, ease(this.radius, desired, desired < this.radius ? 12 : 6, dt));
    // In a tight aisle lift the eye above the shoulders instead of hiding
    // the avatar. Sweep the new diagonal as well (e.g. under a low lintel).
    const tight = clamp(1 - this.radius / 2.65, 0, 1);
    const planar = Math.max(0.001, this.radius * Math.cos(this.pitch));
    const up = this.radius * Math.sin(this.pitch) + 2.25 * tight * tight * (3 - 2 * tight);
    const elevation = Math.atan2(up, planar);
    const range = tight
      ? clearance(p, this.yaw, elevation, Math.hypot(up, planar), walls, focus)
      : this.radius;
    const reach = range * Math.cos(elevation);
    return {
      x: p.x + Math.sin(this.yaw) * reach,
      y: focus + Math.sin(elevation) * range,
      z: p.z + Math.cos(this.yaw) * reach,
    };
  }
}

// Only used for outdoor travel. Rasterize once per destination so the inner
// frame loop follows a short list of corners without running a path search.
export function planRoute(
  start: Point,
  goal: Point,
  walls: Wall[],
  exclusions: (Point & { radius: number })[],
) {
  if (![start.x, start.z, goal.x, goal.z].every(Number.isFinite)) return [];
  if (Math.hypot(start.x, start.z) > 150) return [];
  const n = 307,
    half = 153;
  const at = (x: number, z: number) => (z + half) * n + x + half;
  const point = (i: number) => ({ x: (i % n) - half, z: Math.floor(i / n) - half });
  const seen = new Int32Array(n * n);
  for (const w of walls) {
    for (
      let z = Math.max(-150, Math.ceil(w.front - 0.95));
      z <= Math.min(150, w.back + 0.95);
      z++
    ) {
      const a = Math.max(-150, Math.ceil(w.left - 0.95)),
        b = Math.min(150, Math.floor(w.right + 0.95));
      if (a <= b) seen.fill(-1, at(a, z), at(b, z) + 1);
    }
  }
  for (const e of exclusions) {
    if (![e.x, e.z, e.radius].every(Number.isFinite) || e.radius < 0) continue;
    const r = e.radius + 0.75;
    for (let z = Math.max(-150, Math.ceil(e.z - r)); z <= Math.min(150, e.z + r); z++)
      for (let x = Math.max(-150, Math.ceil(e.x - r)); x <= Math.min(150, e.x + r); x++) {
        if (Math.abs(x) <= 150 && Math.abs(z) <= 150 && (x - e.x) ** 2 + (z - e.z) ** 2 <= r * r)
          seen[at(x, z)] = -1;
      }
  }
  const queue = new Int32Array(n * n);
  const first = at(Math.round(start.x), Math.round(start.z));
  queue[0] = first;
  seen[first] = first;
  let end = 1,
    best = first,
    d2 = Infinity;
  const dirs = [1, -1, n, -n, n + 1, n - 1, -n + 1, -n - 1];
  for (let k = 0; k < end; k++) {
    const id = queue[k],
      p = point(id);
    const d = (p.x - goal.x) ** 2 + (p.z - goal.z) ** 2;
    if (d < d2) {
      best = id;
      d2 = d;
      if (d < 0.51) break;
    }
    for (const delta of dirs) {
      const next = id + delta;
      if (seen[next]) continue;
      if (Math.abs(delta) > 1 && Math.abs(delta) !== n) {
        const row = Math.sign(delta) * n;
        if (seen[id + row] < 0 || seen[next - row] < 0) continue;
      }
      const x = (next % n) - half,
        z = Math.floor(next / n) - half;
      if (x * x + z * z > 150 * 150) continue;
      seen[next] = id;
      queue[end++] = next;
    }
  }
  const corners: Point[] = [];
  let prev = 0;
  for (let i = best; i !== first; i = seen[i]) {
    if (i - seen[i] !== prev) corners.push(point(i));
    prev = i - seen[i];
  }
  if (d2 < 0.51 && corners.length && Math.hypot(goal.x, goal.z) <= 150) corners[0] = goal;
  return corners.reverse();
}
