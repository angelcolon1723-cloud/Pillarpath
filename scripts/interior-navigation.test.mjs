import test from "node:test";
import assert from "node:assert/strict";
import { nearbyEntrance, enterInterior, leaveInterior } from "../src/components/kiddo/game/interiorNavigation.ts";

const door = { id: "reading-room", outside: { x: 4, z: 8 }, inside: { x: 0, z: 2 }, radius: 2 };
test("entrance is contextual and rejects invalid coordinates", () => {
  assert.equal(nearbyEntrance({ x: 4, z: 9 }, [door]), door);
  assert.equal(nearbyEntrance({ x: 4, z: 11 }, [door]), null);
  assert.equal(nearbyEntrance({ x: NaN, z: 8 }, [door]), null);
});
test("entry requires proximity and permission", () => {
  assert.equal(enterInterior(door.outside, null, door, false), null);
  assert.equal(enterInterior({ x: 20, z: 20 }, null, door, true), null);
});
test("entry and return preserve independent spawn coordinates", () => {
  const entered = enterInterior(door.outside, null, door, true);
  assert.deepEqual(entered.position, door.inside);
  assert.notEqual(entered.position, door.inside);
  assert.equal(enterInterior(door.outside, entered.interior, door, true), null);
  assert.deepEqual(leaveInterior(entered.interior), { position: door.outside, interior: null });
  assert.equal(leaveInterior(null), null);
});
test("nearest valid entrance wins", () => {
  const closer = { ...door, id: "closer", outside: { x: 4, z: 9 } };
  assert.equal(nearbyEntrance(closer.outside, [door, closer]), closer);
  assert.equal(nearbyEntrance(door.outside, [{ ...door, radius: Infinity }]), null);
});
