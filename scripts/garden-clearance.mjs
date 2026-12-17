import assert from "node:assert/strict";
import * as T from "three";
import { arcade } from "../src/components/kiddo/game/garden/arcade.ts";
import { overlaps, ground } from "../src/components/kiddo/game/garden/human.ts";
import { GardenCamera } from "../src/components/kiddo/game/garden/camera.ts";
// Only texture and canvas loading are stubbed. Build the actual Court geometry and door bounds.
globalThis.document = {
  createElement: () => ({ getContext: () => ({ fillRect() {}, strokeRect() {}, fillText() {} }) }),
};
T.TextureLoader.prototype.load = () => new T.Texture();
const g = arcade(new T.Scene(), "Academy of Tomorrow");
let n = 0,
  collisions = 0,
  small = 0,
  min = 99,
  under = 0,
  worst;
for (const open of [false, true]) {
  for (let i = 0; i < 11; i++) g.doors.step(0, open ? 0.5 : 7, 0.1, 1, 0, false, true);
  for (let x = -6.6; x <= 6.62; x += 0.32)
    for (let z = -9.1; z <= 11.49; z += 0.32) {
      const p = { x, z };
      if ([...g.walls, ...g.doors.leaves].some((w) => overlaps(p, w))) continue;
      for (let i = 0; i < 8; i++) {
        const c = new GardenCamera();
        c.yaw = c.orbit = (i * Math.PI) / 4;
        c.focus += ground(p);
        const eye = c.follow(p, c.yaw, -0.042, 4.26, 0.033, g.sight);
        n++;
        if (c.radius < min) {
          min = c.radius;
          worst = { x, z, i, eye };
        }
        if (c.radius < 1.65) small++;
        if (c.radius < 0.74) under++;
        if (
          g.sight.some(
            (w) =>
              eye.y < w.height + 0.14 && eye.y > (w.bottom ?? 0) - 0.14 && overlaps(eye, w, 0.14),
          )
        )
          collisions++;
      }
    }
}
console.log({ n, collisions, small, under, min, worst });

assert.equal(collisions, 0);
assert.equal(small, 0);
