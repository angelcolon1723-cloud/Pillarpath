import * as T from "three";
import { DoorMotion } from "../doorMotion.ts";
import type { ActivityWorld } from "../practiceActivities";
export function threshold(
  scene: T.Scene,
  frame: T.Material,
  metal: T.Material,
  glass: T.Material,
  world: ActivityWorld,
) {
  const door = new DoorMotion(0.82, Math.PI * 0.5);
  const wings = [-1, 1].map((sign) => {
    const leaf = new T.Group();
    leaf.position.set(sign * 1.96, 0, 0);
    scene.add(leaf);
    function rail(x: number, y: number, w: number, h: number, m: T.Material, d = 0.072) {
      const part = new T.Mesh(new T.BoxGeometry(w, h, d), m);
      part.position.set(-sign * x, y, 0);
      part.castShadow = m !== glass;
      leaf.add(part);
    }
    rail(0.98, 1.59, 1.9, 3.12, glass, 0.02);
    for (const x of [0.04, 1.91]) rail(x, 1.59, 0.09, 3.18, frame);
    for (const y of [0.08, 0.68, 2.14, 3.12]) rail(0.98, y, 1.95, 0.09, frame);
    rail(0.98, 0.36, 1.84, 0.55, frame);
    rail(1.7, 1.33, 0.046, 0.61, metal, 0.2);
    rail(0.98, 1.88, 0.035, 2.41, metal);
    return leaf;
  });
  // Short boxes follow each leaf, avoiding a single diagonal bounding box
  // across the doorway. Allocate once and update in place.
  const leaves = Array.from({ length: 16 }, () => ({
    left: 0,
    right: 0,
    front: 0,
    back: 0,
    height: 3.18,
  }));
  const rain = new T.BufferGeometry(),
    drops = new Float32Array(420 * 6);
  for (let i = 0; i < drops.length; i += 6) {
    drops[i] = drops[i + 3] = Math.random() * 14 - 7;
    drops[i + 1] = Math.random() * 11;
    drops[i + 4] = drops[i + 1] + 0.14;
    drops[i + 2] = drops[i + 5] = 0.3 + Math.random() * 11;
  }
  rain.setAttribute("position", new T.BufferAttribute(drops, 3));
  const water = new T.LineSegments(
    rain,
    new T.LineBasicMaterial({ transparent: true, color: 0xc2eaff, depthWrite: false }),
  );
  water.frustumCulled = false;
  scene.add(water);
  const group = new T.Group();
  scene.add(group);
  group.position.set(0, 1.45, -6.3);
  const enamel = new T.MeshStandardMaterial({ color: 0x55a675 });
  function detail(g: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0) {
    const item = new T.Mesh(g, m);
    item.position.set(x, y, z);
    item.castShadow = true;
    group.add(item);
    return item;
  }
  switch (world) {
    case "Chore Village":
    case "Give Grove": {
      detail(new T.CylinderGeometry(0.36, 0.23, 0.5, 32), frame, 0, -0.47);
      for (let j = 0; j < 11; j++) {
        const a = j * 2.4,
          r = 0.22 + 0.025 * j;
        const leaf = detail(
          new T.SphereGeometry(1, 14, 10),
          j % 4 ? enamel : metal,
          r * Math.cos(a),
          j * 0.047 - 0.08,
          r * Math.sin(a),
        );
        leaf.scale.set(0.12, 0.36, 0.065);
        leaf.rotation.set(0, -a, -0.97);
      }
      break;
    }
    case "Vault Mountain":
      for (let j = 0; j < 8; j++)
        detail(new T.CylinderGeometry(0.41, 0.41, 0.11, 40), metal, 0, j * 0.118 - 0.48);
      detail(new T.TorusGeometry(0.46, 0.03, 8, 44), frame, 0, 0.55).rotation.x = 1.57;
      break;
    case "Studio Island":
      for (const z of [-0.25, 0.25]) {
        detail(new T.BoxGeometry(1.65, 0.09, 0.09), frame, 0, -0.25, z);
        for (let i = 0; i < 6; i++)
          detail(new T.BoxGeometry(0.045, 0.56, 0.045), metal, (i - 2.5) * 0.265, 0, z).rotation.z =
            (i % 2 ? 1 : -1) * 0.5;
      }
      detail(new T.BoxGeometry(1.85, 0.09, 0.63), metal, 0, 0.26);
      break;
    case "Market Harbor":
      detail(new T.CylinderGeometry(0.05, 0.05, 1.48), metal);
      detail(new T.BoxGeometry(1.4, 0.055, 0.055), frame, 0, 0.53);
      for (const x of [-0.59, 0.59]) {
        detail(new T.CylinderGeometry(0.014, 0.014, 0.69), metal, x, 0.2);
        detail(
          new T.SphereGeometry(0.31, 22, 12, 0, Math.PI * 2, Math.PI / 2),
          metal,
          x,
          -0.11,
        ).scale.y = 0.4;
      }
      break;
    case "Learning Lagoon":
      for (let i = 0; i < 4; i++) {
        const x = i % 2 ? 0.23 : -0.23,
          y = (i - 1.5) * 0.31;
        detail(new T.SphereGeometry(0.22, 20, 12), i % 2 ? metal : enamel, x, y).scale.set(
          1.55,
          0.7,
          0.56,
        );
        detail(new T.ConeGeometry(0.17, 0.26, 3), frame, x - 0.35, y).rotation.z = -Math.PI / 2;
      }
      break;
    case "Showcase Gallery":
      detail(new T.OctahedronGeometry(0.62), metal);
      for (let i = 0; i < 3; i++)
        detail(new T.TorusGeometry(0.75, 0.021, 6, 48), frame).rotation.y = i * 1.05;
      break;
  }
  let grasp = 0,
    contact = 0;
  const handle = { x: 0, y: 1.33, z: 0 };
  return {
    leaves,
    handle,
    get grasp() {
      return grasp;
    },
    step(
      x: number,
      z: number,
      dt: number,
      t: number,
      intensity: number,
      cameraInDoorway: boolean,
      touching = false,
      assisted = false,
    ) {
      const occupied = Math.abs(x) < 2.6 && Math.abs(z) < 2.6;
      // Outside, reach the centre handles before the automatic assist starts.
      // Keep the inward swing clear when approaching from inside.
      const centred = Math.abs(x) < 0.13 && !assisted;
      const atHandle = z >= 0 && z <= 0.58 && centred;
      contact = atHandle ? Math.min(0.4, contact + dt) : 0;
      if (
        (contact >= 0.3 && touching) ||
        (Math.abs(x) < 2.45 && z < 1.1 && z > -3.55 && (z < 0 || !centred))
      )
        door.open();
      else door.close(occupied || cameraInDoorway);
      const state = door.step(dt, occupied);
      const side = x >= 0 ? 1 : -1;
      handle.x = side * (1.96 - 1.7 * Math.cos(state.angle));
      handle.z = 0.09 * Math.cos(state.angle) - 1.7 * Math.sin(state.angle);
      handle.x -= side * 0.09 * Math.sin(state.angle);
      grasp += ((atHandle && state.angle < 0.14 ? 1 : 0) - grasp) * -Math.expm1(-22 * dt);
      wings[0].rotation.y = state.angle;
      wings[1].rotation.y = -state.angle;
      const dx = (Math.cos(state.angle) * 1.96) / 8,
        dz = (Math.sin(state.angle) * 1.96) / 8;
      leaves.forEach((w, i) => {
        const sign = i < 8 ? -1 : 1,
          j = i % 8;
        const cx = sign * (1.96 - (j + 0.5) * dx);
        w.left = cx - dx / 2 - 0.1;
        w.right = cx + dx / 2 + 0.1;
        w.front = -(j + 1) * dz - 0.1;
        w.back = -j * dz + 0.1;
      });
      group.rotation.y = 0.44 * Math.sin(t * 0.65);
      water.visible = intensity > 0.015;
      water.material.opacity = intensity * 0.73;
      if (water.visible) {
        for (let i = 1; i < drops.length; i += 6) {
          drops[i] = (drops[i] + 11 - dt * 7) % 11;
          drops[i + 3] = drops[i] + 0.14;
        }
        rain.attributes.position.needsUpdate = true;
      }
      return state.passable;
    },
    dispose() {
      rain.dispose();
      water.material.dispose();
    },
  };
}
