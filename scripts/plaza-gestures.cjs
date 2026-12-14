// Step the actual controller at 60 Hz and skip GPU work between destination renders.
// Run against the local practice bundle. This does not measure hardware FPS.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ["--enable-unsafe-swiftshader"],
  });
  try {
    const p = await b.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    p.on("pageerror", (e) => console.log("ERROR", e.message));
    await p.addInitScript(() => {
      localStorage.setItem("plaza-preview-v1", '{"tutorial":5}');
      let queue = [],
        n = 0,
        lib;
      window.requestAnimationFrame = (f) => {
        queue.push(f);
        return ++n;
      };
      window.step = (count = 1) => {
        while (count--) {
          let q = queue;
          queue = [];
          q.forEach((f) => f(n * 16.67));
        }
        return window.pose;
      };
      Object.defineProperty(window, "THREE", {
        set: (v) => {
          lib = v;
        },
        get: () => {
          const v = lib;
          if (!v?.WebGLRenderer || v.patched) return v;
          v.patched = true;
          const R = v.WebGLRenderer;
          v.WebGLRenderer = class extends R {
            constructor(...a) {
              super(...a);
              const render = this.render;
              this.render = (scene, camera) => {
                if (window.display || !camera.isPerspectiveCamera)
                  return render.call(this, scene, camera);
                camera.updateMatrixWorld();
                window.pose = [...camera.matrixWorld.elements];
              };
            }
          };
          v.Clock.prototype.getDelta = () => 1 / 60;
          return v;
        },
      });
    });
    await p.goto("http://127.0.0.1:3000/");
    await p.waitForFunction(() => window.pose !== undefined, {}, { polling: 100 });
    const step = (n) => p.evaluate((n) => window.step(n), n);
    const cd = await p.context().newCDPSession(p);
    const touch = (type, pts) =>
      cd.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: pts.map(([x, y], id) => ({ x, y, id })),
      });
    const idle = await step(4);
    assert.deepEqual(idle, await step(300));
    console.log("idle stable");
    await touch("touchStart", [[180, 400]]);
    await touch("touchMove", [[240, 400]]);
    await touch("touchMove", [[181, 400]]);
    await touch("touchEnd", []);
    await step(120);
    const back = await step(1);
    assert.ok(Math.hypot(idle[12] - back[12], idle[14] - back[14]) < 0.1);
    console.log("return drag did not walk");
    await touch("touchStart", [
      [105, 400],
      [210, 400],
    ]);
    await touch("touchMove", [
      [85, 400],
      [240, 400],
    ]);
    await step(30);
    await touch("touchEnd", []);
    const pinched = await step(240);
    assert.deepEqual(pinched, await step(120));
    assert.ok(Math.abs(pinched[14] - back[14]) > 1);
    console.log("pinch zoom settled");
    await touch("touchStart", [[60, 696]]);
    await touch("touchMove", [[60, 662]]);
    await step(10);
    await touch("touchCancel", []);
    const stopped = await step(80);
    assert.deepEqual(stopped, await step(80));
    console.log("joystick cancel settled");
    const click = async (name) =>
      p.evaluate((name) => {
        const button = [...document.querySelectorAll("button")].find(
          (b) => b.offsetWidth && b.textContent.startsWith(name),
        );
        if (!button) throw Error(name);
        button.click();
      }, name);
    for (const name of ["Chore Village", "Studio Island", "Learning Lagoon"]) {
      await click("Explore worlds");
      await click(name);
      let loc = await step(1500);
      assert.deepEqual(loc, await step(120));
      console.log(name, loc.slice(12, 15));
      const [x, z] = {
        "Chore Village": [0, -48],
        "Studio Island": [0, 48],
        "Learning Lagoon": [-41.57, 24],
      }[name];
      assert.ok(Math.hypot(loc[12] - x, loc[14] - z) < 10);
      await p.evaluate(() => {
        window.display = true;
        window.step(2);
      });
      if (process.env.PLAZA_CAPTURE_DIR)
        await p.screenshot({
          path: process.env.PLAZA_CAPTURE_DIR + "/" + name.replace(" ", "-") + ".png",
        });
      await p.evaluate(() => {
        window.display = false;
      });
    }
  } finally {
    await b.close();
  }
})();
