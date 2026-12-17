// Draw the production studio, Court and Garden for each guide and swatch.
// Hold the render loop during selector changes, then draw each colour.
// Only a colour check. Never use the controlled frame interval for timing.
import { chromium } from "playwright";
import { writeFile, mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
const out = process.env.CAPTURE_DIR || "screenshots/lighting";
await mkdir(out, { recursive: true });
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--enable-unsafe-swiftshader"],
});
const errors = [];
try {
  const page = await b.newPage({
    viewport: { width: 320, height: 480 },
    isMobile: true,
    hasTouch: true,
  });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.setDefaultTimeout(120000);
  await page.addInitScript(() => {
    let time = 0,
      queue = [];
    window.requestAnimationFrame = (cb) => queue.push(cb);
    window.drawFrame = () => {
      const callbacks = queue;
      queue = [];
      time += 50;
      for (const cb of callbacks) cb(time);
    };
  });
  const draw = () => page.evaluate(() => window.drawFrame());
  await page.goto(process.env.GARDEN_URL || "http://127.0.0.1:3000");
  await page.waitForSelector("#garden canvas");
  await draw();
  await page.waitForFunction(() => !document.body.innerText.includes("Preparing explorer"), null, {
    polling: 100,
  });
  await page.evaluate(() => document.querySelector("[aria-label=Menu]").click());
  await page.evaluate(() =>
    [...document.querySelectorAll("button")]
      .find((el) => el.innerText === "Customize explorer")
      .click(),
  );
  for (let g = 0; g < 3; g++) {
    await page.locator("[aria-label=Category]").selectOption("0");
    await page.evaluate((i) => document.querySelectorAll(".studio .choices button")[i].click(), g);
    await page.waitForTimeout(200);
    await draw();
    await page.waitForFunction(
      () => !document.body.innerText.includes("Preparing explorer"),
      null,
      { polling: 100 },
    );
    await page.locator("[aria-label=Category]").selectOption("3");
    for (const light of ["Neutral", "Court", "Garden"]) {
      await page.locator('[aria-label="Preview lighting"]').selectOption(light);
      await page.waitForTimeout(300);
      const captures = await page.evaluate(async () => {
        const c = document.querySelector("#garden canvas"),
          shots = [];
        const a = document.createElement("canvas");
        a.width = 120;
        a.height = 146;
        for (let i = 0; i < 9; i++) window.drawFrame();
        for (const btn of document.querySelectorAll(".tones button")) {
          btn.click();
          await new Promise((r) => setTimeout(r, 70));
          window.drawFrame();
          if (btn.getAttribute("aria-pressed") !== "true") throw Error("selection");
          const scale = c.width / 320;
          a.getContext("2d").drawImage(
            c,
            100 * scale,
            88 * scale,
            120 * scale,
            146 * scale,
            0,
            0,
            120,
            146,
          );
          shots.push([btn.style.backgroundColor, a.toDataURL().split(",")[1]]);
        }
        return shots;
      });
      assert.equal(captures.length, 10);
      for (const [i, [, img]] of captures.entries())
        await writeFile(out + "/" + g + "-" + light + "-" + i + ".png", Buffer.from(img, "base64"));
      await writeFile(out + "/palette.json", JSON.stringify(captures.map((s) => s[0])));
      console.log(g, light, captures.length, errors.slice(0, 1));
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
