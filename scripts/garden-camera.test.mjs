import test from "node:test";
import assert from "node:assert/strict";
import { GardenCamera } from "../src/components/kiddo/game/garden/camera.ts";
import { clearance } from "../src/components/kiddo/game/motion.ts";

// Orchard Court bounds and the two rows of planters in arcade.ts.
const walls = [
  { left: -7, right: 7, front: 11.8, back: 12.2, height: 6 },
  { left: 6.94, right: 7.26, front: -10, back: 12, height: 6 },
];
for (const z of [2, 5.8, 9.7])
  for (const x of [-3.62, 3.62])
    walls.push({ left: x - 1.06, right: x + 1.06, front: z - 1.06, back: z + 1.06, height: 2.18 });

for (const fps of [10, 30, 60, 120]) {
  test("Court approaches keep the requested tilt and stay clear at " + fps + " Hz", () => {
    for (const [yaw, startX, startZ, dx, dz] of [
      [0, 0, 7.45, 0, 4], // back up to rear wall
      [Math.PI / 2, 0, 7.45, 6.62, 0], // side railing
      [Math.PI / 2, 0, 5.8, 2.24, 0], // directly into planter
      [0, 0, 7.45, 5.6, 0], // pass sideways along planter edge
    ]) {
      const c = new GardenCamera();
      c.yaw = c.orbit = yaw;
      let last;
      for (let i = 0; i < fps * 5; i++) {
        const t = Math.min(1, (i * 3.22) / (fps * Math.hypot(dx, dz)));
        const p = { x: startX + dx * t, z: startZ + dz * t };
        assert.ok(Math.abs(c.steeringYaw(true) - yaw) < 1e-6);
        const before = c.yaw;
        const eye = c.follow(p, yaw, -0.042, 4.26, 1 / fps, walls);
        const reach = Math.hypot(eye.x - p.x, eye.z - p.z);
        assert.ok(reach > 2.1, "camera collapsed onto the player");
        assert.ok(Math.abs(Math.atan2(eye.y - c.focus, reach) + 0.042) < 1e-6);
        assert.ok(Math.abs(c.yaw - before) <= 3.2 / fps + 1e-6);
        assert.ok(c.radius <= clearance(p, c.yaw, c.pitch, 4.26, walls, c.focus) + 1e-6);
        if (i > fps * 4.8) assert.deepEqual(eye, last);
        last = eye;
      }
      c.steeringYaw(false);
      assert.ok(Math.abs(c.steeringYaw(true) - c.yaw) < 1e-6);
    }
  });
}
test("dragging around a planter avoids the blocked sector and restores the requested view in open space", () => {
  const c = new GardenCamera();
  for (let i = 0; i < 300; i++) {
    const p = { x: 2.23, z: 5.8 };
    c.follow(p, i / 30, 0.12, 4.26, 1 / 60, walls);
    assert.ok(c.radius > 2.4);
  }
  for (let i = 0; i < 240; i++) c.follow({ x: 0, z: 6.45 }, 0, 0.12, 4.26, 1 / 60, walls);
  assert.ok(Math.abs(Math.sin(c.yaw)) < 1e-5 && Math.cos(c.yaw) > 0);
  assert.equal(c.radius, 4.26);
});
