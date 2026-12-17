// Records unmodified real-time browser output. Software rendering can be slow.
// The route uses frame counts and is intended for the slow software renderer.
// Check the EVENT log before using a recording as evidence.
import { chromium } from "playwright";
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ["--enable-unsafe-swiftshader"],
  });
  try {
    const p = await b.newPage({
      viewport: { width: 320, height: 480 },
      hasTouch: true,
      isMobile: true,
      recordVideo: {
        dir: process.env.CAPTURE_DIR || "screenshots/garden-video",
        size: { width: 320, height: 480 },
      },
    });
    p.on("pageerror", (e) => console.log("ERROR", e.message));
    p.on("console", (e) => {
      if (e.type() === "error" || e.text().startsWith("EVENT")) console.log(e.text().slice(0, 420));
    });
    p.setDefaultTimeout(160000);
    const before = Date.now();
    await p.goto(process.env.GARDEN_URL || "http://127.0.0.1:3000");
    await p.waitForSelector("#garden canvas");
    await p.waitForFunction(() => !document.body.innerText.includes("Preparing explorer"));
    await p.waitForTimeout(1200);
    console.log("start delay", (Date.now() - before) / 1000);
    console.log(
      await p.evaluate(async (route) => {
        const times = [];
        function key(code, down) {
          window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code }));
        }
        let start = performance.now();
        const frames = async (count) => {
          for (let i = 0; i < count; i++) {
            await new Promise((r) => requestAnimationFrame(r));
            const now = performance.now();
            times.push(now - start);
            start = now;
          }
        };
        const event = () =>
          console.log(
            "EVENT",
            times.length,
            document.querySelector("#garden header").innerText.replaceAll("\n", " "),
            document.querySelector(".action").innerText,
          );
        const go = async (code, n) => {
          key(code, true);
          await frames(n);
          key(code, false);
          await frames(4);
          event();
        };
        const tap = async (selector, n) => {
          document.querySelector(selector)?.click();
          await frames(n);
          event();
        };
        key("ShiftLeft", true);
        const required = async (name, n) => {
          if (document.querySelector(".action").innerText !== name) throw Error("Missing " + name);
          await tap(".action", n);
        };
        if (route === "ladder" || route === "tram") {
          const climb = route === "ladder",
            direction = climb ? "KeyA" : "KeyD";
          key(direction, true);
          await frames(3);
          await tap("[aria-label=Jump]", 11);
          key(direction, false);
          await frames(5);
          event();
          await required(climb ? "Climb" : "Board tram", 34);
          await required(climb ? "Descend" : "Leave tram", 32);
        } else if (route === "books") {
          await go("KeyD", 5);
          await go("KeyS", 8);
          await required("Pull books", 26);
          await required("Push books", 26);
        } else if (route === "door") {
          await go("KeyW", 40);
          await go("KeyS", 29);
        } else {
          await tap("[aria-label=Crouch]", 16);
          await tap("[aria-label=Jump]", 10);
          await go("KeyD", 5);
          await go("KeyW", 8);
          if (document.querySelector(".action").innerText === "Sit") {
            await tap(".action", 14);
            await tap(".action", 10);
          }
          await go("KeyS", 8);
          await go("KeyA", 10);
          await go("KeyW", 2);
          if (document.querySelector(".action").innerText === "Lift seeds") {
            await tap(".action", 11);
            await go("KeyD", 9);
            await tap(".action", 6);
            await tap(".return", 2);
            key("ShiftLeft", true);
            await go("KeyW", 19);
            await go("KeyA", 6);
            if (document.querySelector(".action").innerText === "Plant seeds")
              await tap(".action", 13);
            await go("KeyD", 3);
            await go("KeyW", 38);
            await go("KeyS", 28);
          }
        }
        key("ShiftLeft", false);
        const fps = (1000 * times.length) / times.reduce((a, b) => a + b);
        return { fps, n: times.length, seconds: times.length / fps };
      }, process.env.ROUTE),
    );
    await p.close();
    console.log(await p.video().path());
  } finally {
    await b.close();
  }
})();
