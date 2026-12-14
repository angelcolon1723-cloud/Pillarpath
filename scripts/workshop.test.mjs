import assert from "node:assert/strict";
import test from "node:test";
import { activities, PracticeActivity } from "../src/components/kiddo/game/practiceActivities.ts";
import { DoorMotion } from "../src/components/kiddo/game/doorMotion.ts";
import { LivingEnvironment } from "../src/components/kiddo/game/livingEnvironment.ts";
import { adventures } from "../src/components/kiddo/game/adventures.ts";
import { gate, lands, themes } from "../src/components/kiddo/game/garden/fieldwork.ts";
for (const world of lands)
  test(world + " requires proximity and ordered zero-Unit actions", () => {
    const lesson = new PracticeActivity(world);
    const steps = activities[world];
    const q = adventures.find((q) => q.world === world);
    assert.ok(q?.choices[q.correct]);
    assert.equal(themes[world].length, 4);
    assert.equal(lesson.perform(steps[1], true).accepted, false);
    for (const a of steps) {
      assert.equal(lesson.perform(a, false).accepted, false);
      const result = lesson.perform(a, true);
      assert.equal(result.units, 0);
      assert.ok(result.accepted);
    }
    assert.ok(lesson.state().completed);
    assert.equal(lesson.perform(steps[2], true).accepted, false);
    assert.equal(lesson.reset().progress, 0);
  });
test("Practice cannot substitute for real-world gates", () => {
  assert.equal(lands.length, 8);
  for (const v of [NaN, Infinity, -1, 0, 2])
    assert.equal(lands.filter((l) => gate(l, v, v)).length, 2);
  assert.ok(gate("Vault Mountain", 49, 100));
  assert.equal(gate("Vault Mountain", 50, 0), "");
  assert.equal(gate("Market Harbor", 0, 3), "");
});
test("Door does not close on player", () => {
  const door = new DoorMotion(0.5);
  door.open();
  for (let n = 0; n < 6; n++) door.step(0.1);
  door.close(true);
  assert.ok(door.step(0.1, true).passable);
  door.close(false);
  assert.ok(!door.step(0.1).passable);
  assert.ok(door.step(0.1, true).passable);
});
test("Rain builds gradually and respects reduced motion", () => {
  const sky = new LivingEnvironment();
  sky.setWeather("rain");
  assert.ok(sky.step(0.1).rain < 0.01);
  for (let i = 0; i < 600; i++) sky.step(0.1);
  assert.ok(sky.step(0.1).rain > 0.7);
  assert.equal(sky.step(0.1, true).particleIntensity, 0);
});
