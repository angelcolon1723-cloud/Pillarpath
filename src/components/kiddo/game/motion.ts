export type Point = { x: number; z: number };
export type Wall = { left: number; right: number; front: number; back: number; height: number };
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

// Sweep a padded boom against static architecture. Ignore moving actors and foliage.
export function clearance(p: Point, yaw: number, pitch: number, length: number, walls: Wall[]) {
  const dx = Math.cos(pitch) * Math.sin(yaw),
    dz = Math.cos(pitch) * Math.cos(yaw);
  const ix = 1 / (dx || 1e-9),
    iz = 1 / (dz || 1e-9);
  for (const w of walls) {
    const a = (w.left - p.x) * ix,
      b = (w.right - p.x) * ix,
      c = (w.front - p.z) * iz,
      d = (w.back - p.z) * iz;
    const start = Math.max(Math.min(a, b), Math.min(c, d));
    const end = Math.min(Math.max(a, b), Math.max(c, d));
    if (
      start > 0 &&
      start <= end &&
      start < length &&
      1.7 + start * Math.sin(pitch) < w.height + 0.25
    )
      length = Math.max(0.28, start - 0.22);
  }
  return length;
}
export class Boom {
  yaw = 0;
  pitch = 0.31;
  radius = 9;
  follow(p: Point, yaw: number, pitch: number, length: number, dt: number, walls: Wall[]) {
    this.yaw = ease(this.yaw, yaw, 16, dt);
    this.pitch = ease(this.pitch, pitch, 16, dt);
    const safe = clearance(p, this.yaw, this.pitch, length, walls);
    this.radius = Math.min(safe, ease(this.radius, safe, 7, dt));
    const planar = this.radius * Math.cos(this.pitch);
    return {
      x: p.x + Math.sin(this.yaw) * planar,
      y: 1.7 + Math.sin(this.pitch) * this.radius,
      z: p.z + Math.cos(this.yaw) * planar,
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
        if (Math.abs(x) <= 150 && Math.abs(z) <= 150 && (x - e.x) ** 2 + (z - e.z) ** 2 <= r * r) seen[at(x, z)] = -1;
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
