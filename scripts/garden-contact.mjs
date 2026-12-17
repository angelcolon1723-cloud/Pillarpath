// Run with node --experimental-transform-types. Use the actual packed skeletons
// and animation solver. Only texture I/O and the HTTP transport are replaced.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as T from "three";
import { loadGuide } from "../src/components/kiddo/game/garden/explorer.ts";
import { threshold } from "../src/components/kiddo/game/garden/threshold.ts";
import { Human, lane, stations, trolley } from "../src/components/kiddo/game/garden/human.ts";
T.TextureLoader.prototype.load = () => new T.Texture();
globalThis.fetch = async (path) => new Response(await readFile("public" + path));
for (let g = 0; g < 3; g++) {
  const model = await loadGuide(g),
    root = new T.Group();
  root.add(model.group);
  const p = root.position;
  const maxima = { door: 0, seeds: 0, ladder: 0, foot: 0, carry: 0, gate: 0, trolley: 0 };
  const counts = {};
  const play = (h, angle = h.facing) => {
    p.y = h.y;
    root.rotation.y = angle;
    model.animate(
      1,
      0,
      0,
      0,
      0,
      [String(g), "0", "#ffffff", "#b58c73", "0", "Ink", "None"],
      0,
      h.pose,
    );
  };
  const check = (key, j, target) => {
    counts[key] = (counts[key] || 0) + 1;
    const v = model.palm(new T.Vector3(), j);
    maxima[key] = Math.max(maxima[key], v.distanceTo(target));
  };
  for (const x of [-0.12, 0, 0.12]) {
    const h = new Human();
    p.set(x, 0, 0.52);
    h.pose.hand = { x: 0.26, y: 1.33, z: 0.09 };
    h.pose.reach = 1;
    h.pose.handles = true;
    play(h, Math.PI);
    for (const j of [0, 1]) check("door", j, { ...h.pose.hand, x: j ? 0.26 : -0.26 });
  }
  for (const a of [0, 1.57, -1.57, Math.PI, 0.8]) {
    const h = new Human();
    p.set(stations[0].x - Math.sin(a) * 1.02, 0, stations[0].z - Math.cos(a) * 1.02);
    h.use(p);
    for (let n = 0; n < 50; n++) {
      h.step(p, 0.04);
      play(h);
      for (const j of [0, 1]) {
        const s = j ? -1 : 1;
        if (h.pose.reach === 1)
          check("seeds", j, {
            x: stations[0].x + s * 0.093 * Math.cos(a),
            y: 0.97,
            z: stations[0].z - s * 0.093 * Math.sin(a),
          });
        if (n > 40)
          check("carry", j, new T.Vector3(s * 0.093, 1.07, 0.36).applyMatrix4(root.matrixWorld));
      }
    }
  }
  const h = new Human();
  p.set(-4.3, 0, lane);
  h.use(p);
  for (let n = 0; n < 62; n++) {
    h.step(p, 0.04);
    play(h);
    if (h.pose.reach === 1)
      for (const j of [0, 1]) {
        check("ladder", j, h.pose.hands[j]);
        maxima.foot = Math.max(
          maxima.foot,
          model.foot(new T.Vector3(), j).distanceTo(h.pose.feet[j]),
        );
      }
  }
  for (const [x, z, key] of [
    [4.23, lane, "gate"],
    [trolley.x, trolley.z - 1, "trolley"],
  ]) {
    const visitor = new Human();
    p.set(x, 0, z);
    for (let i = 0; i < 2; i++) {
      visitor.use(p);
      for (let n = 0; n < 180; n++) {
        visitor.step(p, 1 / 60);
        play(visitor);
        if (visitor.pose.reach === 1) for (const j of [0, 1]) check(key, j, visitor.pose.hands[j]);
      }
    }
  }
  for (const key of ["gate", "trolley", "ladder", "seeds", "door", "carry"])
    assert.ok(counts[key] > 0, key);
  const mesh = new T.MeshBasicMaterial();
  const door = threshold(new T.Scene(), mesh, mesh, mesh, "Academy of Tomorrow");
  for (let n = 0; n < 60; n++) door.step(0, 0.52, 1 / 30, n / 30, 0, false, false);
  assert.equal(door.handle.z, 0.09, "centre leaf moved before contact");
  const visitor = new Human();
  p.set(0, 0, 0.52);
  visitor.pose.hand = door.handle;
  visitor.pose.handles = true;
  let opened = false;
  for (let n = 0; n < 45; n++) {
    visitor.pose.reach = door.grasp;
    play(visitor, Math.PI);
    const touching = [0, 1].every(
      (j) =>
        model
          .palm(new T.Vector3(), j)
          .distanceTo({ ...door.handle, x: (j ? 1 : -1) * Math.abs(door.handle.x) }) < 0.035,
    );
    opened = door.step(0, 0.52, 1 / 30, n / 30, 0, false, touching);
  }
  assert.ok(opened, "closed after contact");
  door.dispose();
  mesh.dispose();
  model.dispose();
  console.log(g, maxima);
  for (const error of Object.values(maxima)) assert.ok(error < 0.001, "contact drift");
}
