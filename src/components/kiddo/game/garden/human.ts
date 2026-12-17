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
  ladder?: number;
  feet?: [Target, Target];
  stride: number;
  hands?: [Target, Target];
  hand?: Target;
  reach: number;
  gaze: number;
};
export const neutralPose = (): Pose => ({
  crouch: 0,
  stride: 0,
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
// Both approaches share the clear east-west corridor between planters.
// Progress is reversible. The hatch must clear the passenger before crossing.
export const trolley = { x: 1.44, z: 11.15, travel: 0.94 };
export const lane = 7.56;
export const railX = -5.07;
export const rung = 0.255;
export function ramp(v: number) {
  const t = clamp(v, 0, 1);
  return t * t * (3 - 2 * t);
}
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
  dock: "ladder" | "tram" | "" = "";
  gate = 0;
  cartZ = trolley.z;
  private cartStart = trolley.z;
  action:
    | "Push books"
    | "Pull books"
    | "Climb"
    | "Descend"
    | "Board tram"
    | "Leave tram"
    | "Lift seeds"
    | "Plant seeds"
    | "Sit"
    | "Stand"
    | "Return seeds"
    | "" = "";
  elapsed = 0;
  private start: Point = { x: 0, z: 0 };
  facing = 0;
  get locked() {
    return !!this.action || this.seated || !!this.dock;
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
    if (this.airborne || this.action) return "";
    if (this.dock) return this.dock === "tram" ? "Leave tram" : "Descend";
    if (this.seated) return "Stand";
    if (
      !this.carrying &&
      Math.abs(p.x - trolley.x) < 0.53 &&
      this.cartZ - p.z > 0.54 &&
      this.cartZ - p.z < 1.54
    )
      return this.cartZ < trolley.z ? "Push books" : "Pull books";
    if (
      !this.carrying &&
      Math.abs(p.z - lane) < 0.36 &&
      Math.abs(p.x) > 3.68 &&
      Math.abs(p.x) < 4.98
    )
      return p.x < 0 ? "Climb" : "Board tram";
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
    if (what === "Push books" || what === "Pull books") {
      this.cartStart = this.cartZ;
      this.facing = 0;
      return;
    }
    if (what === "Climb" || what === "Board tram") this.dock = what === "Climb" ? "ladder" : "tram";
    if (this.dock) {
      this.facing = this.dock === "ladder" ? -Math.PI / 2 : Math.PI / 2;
      return;
    }
    const goal = stations[what === "Plant seeds" ? 1 : 0];
    this.facing = what === "Sit" || what === "Stand" ? 0 : Math.atan2(goal.x - p.x, goal.z - p.z);
  }
  private traverse(p: Point, dt: number) {
    const climb = this.dock === "ladder";
    const leaving = this.action === "Descend" || this.action === "Leave tram";
    const duration = climb ? 2.4 : 2.7;
    this.elapsed += dt;
    const u = this.action ? clamp(this.elapsed / duration, 0, 1) : 1;
    const t = leaving ? 1 - u : u;
    const side = climb ? -1 : 1;
    const start = leaving ? { x: side * 4.25, z: lane } : this.start;
    const pose = this.pose;
    const align = ramp(t / (climb ? 0.22 : 0.135));
    const walk = ramp((t - 0.26) / 0.43);
    p.z = start.z + (lane - start.z) * align;
    p.x = start.x + (side * (climb ? 4.75 : 4.72) - start.x) * align;
    pose.stride = 0;
    if (climb) {
      // Opposite hand and foot advance while the other pair holds a rung.
      const steps = 5 * clamp((t - 0.24) / 0.76, 0, 1);
      pose.ladder = steps;

      pose.reach = ramp((t - 0.08) / 0.16);
      // Place the hips over the supporting foot. Each planted foot
      // stays on its rung until the opposite foot finishes transferring.
      const n = Math.min(4, Math.floor(steps));
      const swing = ramp(steps - n);
      const lower = Math.max(0, n - 1);
      const rise = lower + (Math.min(n + 1, 4) - lower) * swing;
      const foot = (left: boolean) => {
        const moving = left === (n % 2 === 0);
        return {
          x: railX + 0.16 + (moving ? 0.085 * Math.sin(Math.PI * swing) : 0),
          y: rung * (moving ? rise : n),
          z: lane + (left ? 0.12 : -0.12),
        };
      };
      pose.feet = [foot(true), foot(false)];
      this.y = Math.min(pose.feet[0].y, pose.feet[1].y);
      const grip = (sign: number, opposite: Target) => ({
        x: railX,
        y: 1.275 + opposite.y,
        z: lane + sign * 0.202,
      });
      pose.hands = [grip(1, pose.feet[1]), grip(-1, pose.feet[0])];
    } else {
      this.gate = ramp((t - 0.145) / 0.14) - ramp((t - 0.83) / 0.17);
      this.y = 0.36 * ramp((t - 0.26) / 0.21);
      p.x += 1.31 * walk;
      pose.stride = Math.sin(Math.PI * walk);
      pose.seat = ramp((t - 0.71) / 0.18);
      this.facing = (0.5 - ramp((t - 0.51) / 0.23)) * Math.PI;
      // The passenger presses the sliding gate's brass release.
      pose.reach = ramp(t / 0.14) * (1 - ramp((t - 0.15) / 0.09));
      if (!leaving && pose.reach > 0)
        pose.hands = [
          { x: 5.07, y: 1.18, z: lane - 0.16 - this.gate * 0.88 },
          { x: 5.07, y: 1.18, z: lane + 0.16 - this.gate * 0.88 },
        ];
      else pose.reach = 0;
    }
    if (u === 1) {
      if (leaving) {
        this.dock = "";
        pose.ladder = undefined;
        pose.hands = undefined;
        pose.feet = undefined;
      }
      this.action = "";
    }
  }
  step(p: Point, dt: number) {
    dt = clamp(dt, 0, 0.1);
    const pose = this.pose;
    pose.hand = undefined;
    pose.hands = undefined;
    pose.handles = false;
    pose.stride = 0;
    pose.reach = 0;
    if (this.dock) {
      pose.crouch = ease(pose.crouch, 0, 12, dt);
      this.traverse(p, dt);
      return;
    }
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
    if (this.action) {
      this.elapsed += dt;
      const t = clamp(this.elapsed / 0.86, 0, 1);
      const f = t * t * (3 - 2 * t);
      if (this.action === "Push books" || this.action === "Pull books") {
        const v = clamp(this.elapsed / 2, 0, 1);
        const approach = ramp(v / 0.25);
        const rolling = ramp((v - 0.28) / 0.49);
        this.cartZ =
          this.cartStart + (this.action === "Push books" ? 1 : -1) * rolling * trolley.travel;
        p.x = this.start.x + (trolley.x - this.start.x) * approach;
        p.z =
          this.start.z +
          (this.cartStart - 0.89 - this.start.z) * approach +
          this.cartZ -
          this.cartStart;
        pose.reach = ramp(v / 0.25) * ramp((1 - v) / 0.21);
        pose.stride = Math.sin(Math.PI * rolling);
        pose.hands = [1, -1].map((s) => ({
          x: trolley.x + s * 0.19,
          y: 1.07,
          z: this.cartZ - 0.39,
        })) as [Target, Target];
        if (v === 1) this.action = "";
        return;
      }
      if (this.action === "Sit" || this.action === "Stand") {
        const down = this.action === "Sit";
        pose.seat = down ? f : 1 - f;
        p.x = this.start.x + ((down ? bench.x : this.start.x) - this.start.x) * f;
        p.z = this.start.z + ((down ? bench.z + 0.13 : 5.14) - this.start.z) * f;
        this.seated = down;
      } else {
        const goal = stations[this.action === "Plant seeds" ? 1 : 0];
        // Step in, close both palms around the packet, then return to
        // the approach mark. Preserve the same pickup frame at low FPS.
        pose.reach = ramp(t / 0.42) * ramp((1 - t) / 0.42);
        const offset = (distance(this.start, goal) - 0.65) * pose.reach;
        p.x = this.start.x + Math.sin(this.facing) * offset;
        p.z = this.start.z + Math.cos(this.facing) * offset;
        pose.hand = { ...goal, y: this.action === "Plant seeds" ? 1.16 : 0.97 };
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
