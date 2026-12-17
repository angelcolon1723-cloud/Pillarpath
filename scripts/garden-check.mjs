// Against the served approval APK bundle. Test the real input paths with a
// stepped clock and suppress intermediate draw calls. Never use for profiling.
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
});
const origin = process.env.GARDEN_URL || "http://127.0.0.1:3091";
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("response", (r) => {
  if (r.status() >= 400 || !r.url().startsWith(origin)) errors.push(r.url());
});
try {
  await page.addInitScript(() => {
    let n = 0,
      queue = [];
    // A size assignment after drawing clears the current frame on WebGL.
    let drew = false;
    window.clearedFrames = 0;
    for (const axis of ["width", "height"]) {
      const descriptor = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, axis);
      Object.defineProperty(HTMLCanvasElement.prototype, axis, {
        ...descriptor,
        set(value) {
          if (drew && this.closest("#garden")) window.clearedFrames++;
          descriptor.set.call(this, value);
        },
      });
    }
    window.requestAnimationFrame = (f) => queue.push(f);
    window.advance = (k) => {
      for (let i = 0; i < k; i++) {
        const q = queue;
        queue = [];
        n += 100;
        drew = false;
        q.forEach((f) => f(n));
        drew = false;
      }
    };
    for (const key of [
      "drawElements",
      "drawArrays",
      "drawArraysInstanced",
      "drawElementsInstanced",
    ])
      WebGL2RenderingContext.prototype[key] = () => {
        drew = true;
      };
  });
  const step = async (n) => {
    await page.evaluate((k) => window.advance(k), n);
    assert.equal(await page.evaluate(() => window.clearedFrames), 0, "buffer reset after drawing");
    await page.waitForTimeout(130);
  };
  const click = async (s) => {
    const category = {
      Mei: "0",
      Gold: "6",
      Wide: "4",
      Crop: "1",
      Ink: "5",
      "Outfit 2": "2",
      "Complexion 3": "3",
    }[s];
    if (category) await page.locator("#garden select[aria-label=Category]").selectOption(category);
    await page.evaluate(
      (s) =>
        [...document.querySelectorAll("button")]
          .find((e) => e.textContent === s || e.getAttribute("aria-label") === s)
          .click(),
      s,
    );
    await page.waitForTimeout(120);
  };
  const selected = () => page.evaluate(() => JSON.parse(localStorage.getItem("garden-guides-v1")));
  await page.goto(origin);
  await step(2);
  for (const action of [
    "Menu",
    "Customize explorer",
    "Mei",
    "Gold",
    "Wide",
    "Crop",
    "Ink",
    "Outfit 2",
    "Complexion 3",
    "Return to garden",
  ])
    await click(action);
  const choices = await selected();
  assert.deepEqual(choices, ["2", "1", "#efb89a", "#d4ac94", "0.6", "Ink", "Gold"]);
  await page.reload();
  await step(3);
  assert.deepEqual(await selected(), choices);
  const c = await page.context().newCDPSession(page);
  const touch = (type, y, x = 77) =>
    c.send("Input.dispatchTouchEvent", {
      type: "touch" + type,
      touchPoints: y ? [{ x, y }] : [],
    });
  await touch("Start", 742);
  await step(8);
  await touch("Move", 720);
  await step(51);
  await touch("Cancel");
  await step(6);
  assert.match(await page.locator("body").innerText(), /Explore the Sun/);
  await click("Explore the Sun");
  await click("Soil");
  assert.match(await page.locator("body").innerText(), /minerals/);
  await click("Sunlight");
  assert.match(await page.locator("body").innerText(), /photosynthesis/);
  for (const action of [
    "Set equal water and soil",
    "Compare light and shade",
    "Review the predicted results",
  ])
    await click(action);
  assert.match(await page.locator("body").innerText(), /stamp collected/);
  await click("Return to garden");
  await step(3);
  assert.match(await page.locator("header").innerText(), /Reading Garden/);
  // Leave the centre exhibit for the west reading stand, then retrace
  // the route and leave through the doors without a scene reload.
  const walk = async (key, frames) => {
    await page.keyboard.down("Shift");
    await page.keyboard.down(key);
    await step(frames);
    await page.keyboard.up(key);
    await page.keyboard.up("Shift");
    await step(5);
  };
  await walk("a", 6);
  await click("Read journal");
  await click("12");
  assert.match(await page.locator("#garden section").innerText(), /subtracting/);
  await click("7");
  assert.match(await page.locator("#garden section").innerText(), /Exactly/);
  await click("Return to garden");
  await walk("d", 6);
  await walk("s", 34);
  assert.match(await page.locator("header").innerText(), /Orchard Court/);
  const pinch = (type, span) =>
    c.send("Input.dispatchTouchEvent", {
      type: "touch" + type,
      touchPoints: span
        ? [
            { id: 1, x: 195 - span, y: 300 },
            { id: 2, x: 195 + span, y: 300 },
          ]
        : [],
    });
  await pinch("Start", 32);
  await pinch("Move", 85);
  await pinch("End", 0);
  await step(10);
  await click("Recenter camera");
  await step(20);
  assert.match(await page.locator("header").innerText(), /Orchard Court/);
  for (const [width, height] of [
    [320, 480],
    [320, 504],
    [360, 540],
    [640, 320],
  ]) {
    await page.setViewportSize({ width, height });
    await click("Menu");
    await click("Customize explorer");
    for (let i = 0; i < 7; i++) {
      await page.locator("#garden select[aria-label=Category]").selectOption(String(i));
      assert.ok(
        await page.evaluate(() =>
          [...document.querySelectorAll(".views button,.studio button,.studio select")].every(
            (el) => {
              const r = el.getBoundingClientRect();
              return (
                r.top >= 0 &&
                r.bottom <= innerHeight &&
                r.left >= 0 &&
                r.right <= innerWidth &&
                [r.top + 5, r.bottom - 5].every(
                  (y) => document.elementFromPoint(r.left + r.width / 2, y) === el,
                )
              );
            },
          ),
        ),
        width + " control occluded " + i,
      );
      assert.ok(
        await page
          .locator("#garden section")
          .evaluate(
            (el) => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1,
          ),
        width + "x" + height + " category " + i,
      );
    }
    await click("Return to garden");
  }
  for (const width of [320, 360]) {
    await page.setViewportSize({ width, height: 640 });
    await click("Menu");
    await click("Customize explorer");
    assert.ok(
      await page.locator("#garden section").evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
    );
    await click("Return to garden");
    await click("Menu");
    await click("Explore workshops · 1/8");
    assert.equal(await page.locator("button:disabled").count(), 2);
    assert.ok(
      await page.locator("#garden section").evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
    );
    await click(width === 320 ? "Chore Village" : "Studio Island");
    await step(3);
    assert.match(
      await page.locator("header").innerText(),
      width === 320 ? /Chore Village/ : /Studio Island/,
    );
    const pad = await page.locator(".pad").boundingBox();
    await touch("Start", pad.y + 8, pad.x + pad.width / 2);
    await step(53);
    await touch("End");
    await step(5);
    await click("Start mission");
    assert.match(
      await page.locator("#garden section").innerText(),
      width === 320 ? /15 minutes/ : /paper bridge/,
    );
    await click("Return to garden");
  }
  // Each route begins from a fresh Court. Dispatch touch to real controls.
  for (const width of [320, 360]) {
    await page.setViewportSize({ width, height: width === 320 ? 480 : 640 });
    const reset = async () => {
      await page.reload();
      await page.waitForSelector("#garden canvas");
      await step(3);
    };
    await reset();
    const button = async (name) => {
      const el = page.getByRole("button", { name, exact: true });
      const box = await el.boundingBox();
      assert.ok(
        box &&
          box.x >= 0 &&
          box.y >= 0 &&
          box.x + box.width <= width &&
          box.y + box.height <= page.viewportSize().height,
        name,
      );
      await el.tap({ timeout: 3000, force: true });
      await step(11);
    };
    const stick = async (dx, dy, n) => {
      const pad = await page.locator(".pad").boundingBox();
      await touch("Start", pad.y + pad.height / 2 + dy, pad.x + pad.width / 2 + dx);
      await step(n);
      await touch("End");
      await step(6);
    };
    const action = () => page.locator(".action").innerText();
    await button("Crouch");
    assert.equal(await page.locator("[aria-label=Crouch]").getAttribute("aria-pressed"), "true");
    await button("Jump");
    assert.equal(await page.locator("[aria-label=Crouch]").getAttribute("aria-pressed"), "false");
    await stick(-34, 0, 5);
    await stick(0, -34, 2);
    assert.equal(await action(), "Lift seeds");
    await button("Lift seeds");
    assert.equal(await action(), "Return seeds");
    await stick(34, 0, 9);
    assert.equal(await action(), "Examine seeds");
    await button("Examine seeds");
    assert.match(await page.locator("#garden section").innerText(), /no Units/);
    await button("Return to garden");
    await stick(0, -34, 19);
    await stick(-34, 0, 6);
    assert.equal(await action(), "Plant seeds");
    await button("Plant seeds");
    assert.equal(await action(), "Wave");
    await reset();
    await stick(34, 0, 5);
    await stick(0, -34, 8);
    assert.equal(await action(), "Sit");
    await button("Sit");
    assert.equal(await action(), "Stand");
    await button("Stand");
    assert.equal(await action(), "Sit");
    await stick(0, 34, 8);
    assert.equal(await action(), "Wave");
    await reset();
    await stick(34, 0, 5);
    await stick(0, 34, 8);
    for (const name of ["Pull books", "Push books"]) {
      assert.equal(await action(), name);
      await button(name);
      await step(14);
    }
    assert.equal(await action(), "Pull books");
    for (const [dir, enter, leave] of [
      [-34, "Climb", "Descend"],
      [34, "Board tram", "Leave tram"],
    ]) {
      await reset();
      await stick(dir, 0, 14);
      assert.equal(await action(), enter);
      await button(enter);
      await step(20);
      assert.equal(await action(), leave);
      await button(leave);
      await step(20);
      assert.equal(await action(), enter);
    }
    console.log(
      width,
      "ladder, passenger boarding and exit, touch controls, carry, examine, plant, stairs, sit and stand passed",
    );
  }
  assert.equal(await page.locator("a[href],input,iframe").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "Guide selection, preferences, reload, walk, run, cancellation entry, journal, exit and both solar lesson branches passed.",
  );
} finally {
  await browser.close();
}
