import test from "node:test";
import assert from "node:assert/strict";
import { Human, ground, bench, overlaps } from "../src/components/kiddo/game/garden/human.ts";
import { GardenCamera } from "../src/components/kiddo/game/garden/camera.ts";
import { clearance } from "../src/components/kiddo/game/motion.ts";

test("grounded jump, hop and controlled landing across frame times", () => {
  for (const fps of [10, 30, 60, 120]) {
    for (const running of [false, true]) {
      const h = new Human(),
        p = { x: 0, z: 7 };
      assert.ok(h.jump(running));
      assert.equal(h.jump(running), false);
      let highest = 0,
        impact = 0;
      for (let i = 0; i < fps * 2; i++) {
        h.step(p, 1 / fps);
        highest = Math.max(highest, h.y);
        impact = Math.max(impact, h.pose.landing);
        assert.ok(h.y >= 0);
      }
      assert.ok(Math.abs(highest - (running ? 0.69 : 0.414)) < 0.02);
      assert.ok(impact > 0);
      assert.equal(h.y, 0);
      assert.equal(h.airborne, false);
    }
  }
});
test("step heights, high side edge, controlled sit and stand", () => {
  const h = new Human(),
    p = { x: bench.x, z: 6.6 };
  assert.ok(!h.allowed({ ...p, z: 5.15 }));
  for (const z of [6.44, 6.02, 5.57, 5.14]) {
    p.z = z;
    assert.ok(h.allowed(p));
    h.step(p, 0.1);
    assert.equal(h.y, ground(p));
  }
  assert.equal(h.pose.balance > 0, true);
  h.use(p);
  for (let i = 0; i < 10; i++) h.step(p, 0.1);
  assert.equal(h.nearby(p), "Stand");
  assert.equal(h.pose.seat, 1);
  assert.equal(h.jump(true), false);
  h.use(p);
  for (let i = 0; i < 10; i++) h.step(p, 0.1);
  assert.equal(h.pose.seat, 0);
  assert.equal(h.locked, false);
  assert.ok(!overlaps(p, { left: 1, right: 2, front: 4.13, back: 4.63, height: 0.86 }));
});
test("seed reach, grasp, return and planting require proximity", () => {
  const h = new Human(),
    p = { x: 0, z: 7.45 };
  h.use(p);
  assert.equal(h.action, "");
  p.x = -1.76;
  p.z = 6.99;
  for (const next of [true, false, true]) {
    h.use(p);
    h.step(p, 0.1);
    assert.ok(h.pose.reach > 0);
    for (let i = 0; i < 10; i++) h.step(p, 0.1);
    assert.equal(h.carrying, next);
  }
  assert.equal(h.jump(true), false);
  p.z = 4.42;
  assert.equal(h.nearby(p), "Plant seeds");
  h.use(p);
  for (let i = 0; i < 10; i++) h.step(p, 0.1);
  assert.ok(h.planted && !h.carrying);
  assert.equal(h.nearby(p), "");
});
const obstacles = [
  ["window", 0.42, 3.28, 4.36],
  ["side wall", 0.32, 22, 6],
  ["door leaf", 0.2, 1.96, 3.18],
  ["plant", 2.12, 2.12, 2.18],
  ["bookcase", 1.18, 2.84, 2.22],
  ["desk", 0.82, 1.28, 1.28],
];
for (const [kind, depth, width, height] of obstacles) {
  test("sudden " + kind + " obstruction cannot drive the lens into the guide", () => {
    const wall = { left: -width / 2, right: width / 2, front: 0.315, back: 0.315 + depth, height };
    for (const pitch of [-0.08, 0.12, 0.44])
      for (const fps of [10, 30, 60]) {
        const c = new GardenCamera(),
          p = { x: 0, z: 0 };
        for (let i = 0; i <= fps * 2; i++) {
          const angle = (i / fps) * 3.2;
          const eye = c.follow(p, angle, pitch, 4.26, 1 / fps, [wall]);
          assert.ok(c.radius >= 1.65);
          assert.ok(c.radius <= clearance(p, c.yaw, c.pitch, 4.26, [wall], c.focus, 0.2) + 1e-6);
          assert.ok(!overlaps(eye, wall, 0.14) || eye.y > height + 0.14);
        }
      }
  });
}
test("corner bounded by two walls and a header leaves a clear diagonal", () => {
  const walls = [
    { left: -10, right: 10, front: 0.32, back: 0.62, height: 6 },
    { left: 0.32, right: 0.62, front: -10, back: 10, height: 6 },
    { left: -10, right: 10, front: -3, back: 3, bottom: 3.16, height: 6 },
  ];
  const c = new GardenCamera();
  for (let i = 0; i < 500; i++) {
    const eye = c.follow({ x: 0, z: 0 }, i * 0.03, 0.56, 5.4, 0.033, walls);
    assert.ok(eye.y < 3.16 && eye.x < 0.32 && eye.z < 0.32 && c.radius >= 1.65);
  }
});

test("board behind an open gate, settle into seat and walk out on both timing extremes", () => {
  for (const fps of [10, 30, 60, 120]) {
    const h = new Human(),
      p = { x: 4.3, z: 7.45 };
    for (const action of ["Board tram", "Leave tram"]) {
      h.use(p);
      assert.equal(h.action, action);
      let crossed = false;
      for (let i = 0; i < fps * 3; i++) {
        const x = p.x;
        h.step(p, 1 / fps);
        if ((x - 5.1) * (p.x - 5.1) <= 0) {
          assert.ok(h.gate > 0.97);
          crossed = true;
        }
        if (h.locked) assert.ok(!h.jump(true));
      }
      assert.ok(crossed);
      assert.equal(h.gate, 0);
      assert.equal(h.pose.seat, action === "Board tram" ? 1 : 0);
    }
    assert.equal(h.locked, false);
    assert.equal(h.y, 0);
  }
});
test("climb and descend the same rungs, then release control", () => {
  const h = new Human(),
    p = { x: -4.3, z: 7.45 };
  for (const action of ["Climb", "Descend"]) {
    h.use(p);
    assert.equal(h.action, action);
    for (let i = 0; i < 75; i++) {
      const y = h.y;
      h.step(p, 1 / 30);
      assert.ok(h.y >= 0 && h.y <= 1.02);
      assert.ok(Math.abs(h.y - y) < 0.08);
    }
    assert.equal(h.y, action === "Climb" ? 1.02 : 0);
  }
  assert.equal(h.locked, false);
  assert.equal(h.pose.feet, undefined);
});
test("book trolley travels on the rail with its operator and can be returned", () => {
  const h = new Human(),
    p = { x: 1.43, z: 10 };
  const start = h.cartZ;
  for (const action of ["Pull books", "Push books"]) {
    h.use(p);
    assert.equal(h.action, action);
    for (let i = 0; i < 64; i++) {
      h.step(p, 1 / 30);
      if (h.pose.reach === 1) {
        assert.ok(Math.abs(h.cartZ - p.z - 0.89) < 1e-6);
        for (const hand of h.pose.hands) assert.equal(hand.z, h.cartZ - 0.39);
      }
    }
    assert.equal(h.locked, false);
  }
  assert.equal(h.cartZ, start);
});
