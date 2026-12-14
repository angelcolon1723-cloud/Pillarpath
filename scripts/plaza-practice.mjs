// Run after serving native-app/dist built with --mode practice on port 3000.
import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  const origin = "http://127.0.0.1:3000";
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin && !url.pathname.startsWith("/api/")) return route.continue();
    errors.push(url.origin + url.pathname);
    return route.abort();
  });
  page.setDefaultTimeout(60000);
  await page.goto(origin);
  const tap = (name) => page.getByRole("button", { name, exact: typeof name === "string" }).tap();
  for (let i = 0; i < 4; i++) await tap("Next");
  await tap("Start exploring!");
  await tap("Explore worlds");
  for (const name of ["Vault Mountain", "Market Harbor"]) {
    await page.getByText(name + " · Locked", { exact: true }).waitFor();
  }
  await tap(/Educational adventures/);
  await tap(/Vault Mountain/);
  await tap(/Chore Village/);
  await tap(/Start a new game/);
  await page.getByText(/Try again/).waitFor();
  await tap(/Water the plant/);
  await page.getByText(/Well done/).waitFor();
  await tap("Close and explore");
  await tap("Settings");
  await page.getByLabel("Weather").selectOption("rain");
  await tap("Done");
  await tap("Avatar studio");
  await page.locator("dialog[open] select").first().selectOption({ index: 1 });
  await tap("Save appearance");
  for (const name of [/Showcase Gallery/, "Give Grove", "Academy of Tomorrow"]) {
    await tap("Explore worlds");
    await tap(name);
    if (typeof name === "string") {
      await tap(/Explore (Planetarium|Community garden)/);
      await tap("Continue exploring");
    }
    await tap("Exit to Pillar Plaza");
  }
  await tap("Explore worlds");
  await tap(/Pillar Transit/);
  await tap("End scenic ride");
  await page.reload();
  await page.getByText("Explore worlds", { exact: true }).waitFor();
  await tap("Avatar studio");
  assert.equal(await page.locator("dialog[open] select").first().inputValue(), "1");
  await tap("Cancel");
  assert.equal(
    await page.evaluate(() => JSON.parse(localStorage.getItem("plaza-preview-v1")).tutorial),
    5,
  );
  assert.deepEqual(errors, []);
  console.log("Plaza practice touch checks passed");
} finally {
  await browser.close();
}
