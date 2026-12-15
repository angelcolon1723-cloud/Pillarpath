import { clamp, ease, type Point, type Wall } from "../motion.ts";

// Local movement and prop state. No profile, ledger or network dependency.
export type Target = Point & { y: number };
export type Pose = {
  crouch: number;
  lift: number;
  landing: number;
  seat: number;
  balance: number;
  carry: number;
  handles?: boolean;
  hand?: Target;
  reach: number;
  gaze: number;
};
export const neutralPose = (): Pose => ({
  crouch: 0,
  lift: 0,
  landing: 0,
  seat: 0,
  balance: 0,
  carry: 0,
  reach: 0,
  gaze: 0,
});
export const stations = [
  { x: -1.78, z: 6.2 },
  { x: -1.78, z: 3.65 },
];
export const bench = { x: 1.56, z: 4.38 };
export const risers = [0.12, 0.24, 0.36];
export function ground(p: Point) {
  if (Math.abs(p.x - bench.x) > 0.62 || p.z < 4.03 || p.z > 6.5) return 0;
  return risers[Math.min(2, Math.floor((6.5 - p.z) / 0.46))];
}
export function overlaps(p: Point, w: Wall, pad = 0.31) {
  return p.x > w.left - pad && p.x < w.right + pad && p.z > w.front - pad && p.z < w.back + pad;
}
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
export class Human {
  steps = true;
  pose = neutralPose();
  y = 0;
  private velocity = 0;
  private impact = 0;
  airborne = false;
  crouching = false;
  seated = false;
  carrying = false;
  planted = false;
  action: "Lift seeds" | "Plant seeds" | "Sit" | "Stand" | "Return seeds" | "" = "";
  elapsed = 0;
  private start: Point = { x: 0, z: 0 };
  facing = 0;
  get locked() {
    return !!this.action || this.seated;
  }
  jump(moving: boolean) {
    if (this.locked || this.airborne || this.carrying) return false;
    this.crouching = false;
    this.velocity = moving ? 3.68 : 2.85;
    this.airborne = true;
    return true;
  }
  // Step only onto small changes of height. A jump can clear a high edge.
  allowed(p: Point) {
    return ground(p) <= this.y + 0.135;
  }
  nearby(p: Point): Human["action"] {
    if (this.seated) return "Stand";
    if (this.airborne || this.action) return "";
    if (distance(p, stations[0]) < 1.18 && !this.planted)
      return this.carrying ? "Return seeds" : "Lift seeds";
    if (distance(p, stations[1]) < 1.18 && this.carrying) return "Plant seeds";
    if (!this.carrying && Math.abs(p.x - bench.x) < 0.51 && p.z > 4.83 && p.z < 5.4) return "Sit";
    return "";
  }
  use(p: Point) {
    const what = this.nearby(p);
    if (!what || this.action) return;
    this.action = what;
    this.start = { x: p.x, z: p.z };
    this.crouching = false;
    this.elapsed = 0;
    const goal = stations[what === "Plant seeds" ? 1 : 0];
    this.facing = what === "Sit" || what === "Stand" ? 0 : Math.atan2(goal.x - p.x, goal.z - p.z);
  }
  step(p: Point, dt: number) {
    dt = clamp(dt, 0, 0.1);
    const pose = this.pose;
    const floor = this.steps ? ground(p) : 0;
    if (this.airborne || this.y > floor + 0.14) {
      this.airborne = true;
      this.y += this.velocity * dt - 4.905 * dt * dt;
      this.velocity -= 9.81 * dt;
      if (this.y <= floor && this.velocity <= 0) {
        this.impact = clamp(-this.velocity / 4, 0, 1);
        this.velocity = 0;
        this.airborne = false;
        this.y = floor;
      }
    } else this.y = floor;
    this.impact = ease(this.impact, 0, 10, dt);
    pose.landing = ease(pose.landing, this.impact, 22, dt);
    pose.lift = ease(pose.lift, this.airborne ? clamp((this.y - floor) * 2.4, 0, 1) : 0, 20, dt);
    pose.balance = ease(pose.balance, floor > 0 && !this.locked ? 1 : 0, 10, dt);
    pose.crouch = ease(pose.crouch, this.crouching ? 1 : 0, 12, dt);
    pose.hand = undefined;
    pose.handles = false;
    pose.reach = 0;
    if (this.action) {
      this.elapsed += dt;
      const t = clamp(this.elapsed / 0.86, 0, 1);
      const f = t * t * (3 - 2 * t);
      if (this.action === "Sit" || this.action === "Stand") {
        const down = this.action === "Sit";
        pose.seat = down ? f : 1 - f;
        p.x = this.start.x + ((down ? bench.x : this.start.x) - this.start.x) * f;
        p.z = this.start.z + ((down ? bench.z + 0.13 : 5.14) - this.start.z) * f;
        this.seated = down;
      } else {
        const goal = stations[this.action === "Plant seeds" ? 1 : 0];
        pose.reach = Math.sin(t * Math.PI);
        pose.hand = { ...goal, y: 1.01 };
        if (t >= 0.5) {
          this.carrying = this.action === "Lift seeds";
          if (this.action === "Plant seeds") this.planted = true;
        }
      }
      if (t === 1) this.action = "";
    }
    pose.carry = ease(pose.carry, this.carrying ? 1 : 0, 12, dt);
  }
}
