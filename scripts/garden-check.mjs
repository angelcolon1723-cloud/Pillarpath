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
    window.requestAnimationFrame = (f) => queue.push(f);
    window.advance = (k) => {
      for (let i = 0; i < k; i++) {
        const q = queue;
        queue = [];
        n += 100;
        q.forEach((f) => f(n));
      }
    };
    for (const key of [
      "drawElements",
      "drawArrays",
      "drawArraysInstanced",
      "drawElementsInstanced",
    ])
      WebGL2RenderingContext.prototype[key] = () => {};
  });
  const step = async (n) => {
    await page.evaluate((k) => window.advance(k), n);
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
    if (category) await page.locator("#garden select").selectOption(category);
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
  assert.deepEqual(choices, ["2", "1", "#efb89a", "#ba8468", "0.6", "Ink", "Gold"]);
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
  await step(32);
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
      await page.locator("#garden select").selectOption(String(i));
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
    await step(37);
    await touch("End");
    await step(5);
    await click("Start mission");
    assert.match(
      await page.locator("#garden section").innerText(),
      width === 320 ? /15 minutes/ : /paper bridge/,
    );
    await click("Return to garden");
  }
  assert.equal(await page.locator("a[href],input,iframe").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "Guide selection, preferences, reload, walk, run, cancellation entry, journal, exit and both solar lesson branches passed.",
  );
} finally {
  await browser.close();
}
