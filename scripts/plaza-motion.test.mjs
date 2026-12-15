import test from "node:test";
import assert from "node:assert/strict";
import { Boom, Motor, clearance, steering } from "../src/components/kiddo/game/motion.ts";

test("idle eye remains identical for 7200 frames and variable frame times", () => {
  const p = { x: 2.1, z: 13.2 },
    boom = new Boom();
  const frame = (dt) => boom.follow(p, 0, 0.31, 9, dt, []);
  const initial = frame(0);
  for (let i = 0; i < 7200; i++) assert.deepEqual(frame(1 / (30 + (i % 91))), initial);
});
test("analog input has a dead zone, correct signs and bounded diagonal speed", () => {
  assert.deepEqual(steering(0.08, 0.05, 0, 7), { x: 0, z: 0 });
  for (const yaw of [0, 1, 2, 3, 4, 5]) {
    const v = steering(-1, 0, yaw, 7);
    assert.ok(v.x * Math.cos(yaw) - v.z * Math.sin(yaw) < -6.99);
    const diag = steering(1, -1, yaw, 7);
    assert.ok(Math.hypot(diag.x, diag.z) <= 7.00001);
  }
  assert.ok(steering(0, -0.5, 0, 7).z > -3.5);
});
test("travel and stopping distance match across frame rates", () => {
  const results = [];
  for (const fps of [15, 24, 30, 60, 90, 120]) {
    const m = new Motor(),
      p = { x: 0, z: 0 };
    for (let i = 0; i < fps * 2; i++) m.step(p, 0, -7, 1 / fps);
    const distance = -p.z;
    for (let i = 0; i < fps; i++) m.step(p, 0, 0, 1 / fps);
    assert.ok(-p.z - distance < 0.31);
    assert.equal(m.vz, 0);
    results.push(-p.z);
  }
  assert.ok(Math.max(...results) - Math.min(...results) < 0.001);
});
test("camera retracts before masonry, clears low walls and recovers without overshoot", () => {
  const p = { x: 0, z: 0 },
    wall = { left: -2, right: 2, front: 3, back: 4, height: 5 };
  const boom = new Boom();
  assert.ok(boom.follow(p, 0, 0.31, 9, 1 / 60, [wall]).z < 3);
  assert.equal(clearance(p, 0, 0.31, 9, [{ ...wall, height: 1 }]), 9);
  assert.equal(clearance(p, Math.PI, 0.31, 9, [wall]), 9);
  for (let i = 0; i < 180; i++) {
    const last = boom.radius;
    boom.follow(p, 0, 0.31, 9, 1 / 60, []);
    assert.ok(boom.radius >= last && boom.radius <= 9);
  }
  assert.equal(boom.radius, 9);
});

import { planRoute } from "../src/components/kiddo/game/motion.ts";
test("outdoor route skirts walls and locked districts", () => {
  const from = { x: 0, z: 0 },
    dest = { x: 0, z: -48 };
  const path = planRoute(
    from,
    dest,
    [{ front: -11, back: -10, left: -5, right: 5, height: 3 }],
    [{ x: 0, z: -23, radius: 12 }],
  );
  assert.deepEqual(path.at(-1), dest);
  let p = from;
  for (const q of path) {
    for (let i = 0; i <= 100; i++) {
      const x = p.x + ((q.x - p.x) * i) / 100,
        z = p.z + ((q.z - p.z) * i) / 100;
      assert.ok(Math.hypot(x, z + 23) >= 12);
      assert.ok(z < -11 || z > -10 || Math.abs(x) > 5);
    }
    p = q;
  }
});

test("focus height and raised lintels constrain the entire sight line", () => {
  const p = { x: 0, z: 0 },
    w = { left: -1, right: 1, front: 1, back: 4, height: 1.3 };
  assert.ok(clearance(p, 0, 0, 4, [w], 1.19) < 1);
  assert.equal(clearance(p, 0, 0, 4, [w], 1.7), 4);
  const beam = { ...w, bottom: 2.2, height: 4 };
  assert.equal(clearance(p, 0, 0, 4, [beam], 1.19), 4);
  assert.ok(clearance(p, 0, 0.48, 4, [beam], 1.19) < 2);
  assert.ok(clearance(p, 0, -0.25, 4, [w], 1.7) < 2);
});
test("tight-wall recovery raises the eye and respects overhead clearance", () => {
  const boom = new Boom(),
    p = { x: 0, z: 0 };
  const wall = { left: -1, right: 1, front: 0.35, back: 0.5, height: 4 };
  const ceiling = { ...wall, front: -1, back: 1, bottom: 2.95 };
  for (let i = 0; i < 90; i++) {
    const eye = boom.follow(p, 0, 0, 4, 1 / 30, [wall, ceiling], 1.19);
    assert.ok(eye.z < 0.35 && eye.y > 2 && eye.y < 2.95);
  }
});
test("recenter crosses the angle seam by the short arc", () => {
  const b = new Boom();
  b.yaw = Math.PI - 0.1;
  for (let i = 0; i < 100; i++) {
    b.follow({ x: 0, z: 0 }, -Math.PI + 0.1, 0, 4, 1 / 60, []);
    assert.ok(b.yaw > 3 && b.yaw < 3.25);
  }
});
