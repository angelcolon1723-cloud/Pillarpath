import { useEffect, useRef, useState } from "react";
import * as T from "three";
import { Boom, Motor, steering, clamp, ease } from "../motion";
import { explorer } from "./explorer";
import { arcade } from "./arcade";
import { AmbientTransition } from "../ambientTransition";
import { LivingEnvironment } from "../livingEnvironment";
import { adventures } from "../adventures";
import { themes, lands, gate } from "./fieldwork";
import { type ActivityWorld, PracticeActivity } from "../practiceActivities";
import "./garden.css";

const options = [
  ["Guide", "0", "1", "2"],
  ["Hair", "0", "1", "2"],
  ["Outfit", "#ffffff", "#efb89a", "#9cdaca", "#ef94ba"],
  ["Complexion", "#ffffff", "#e6b6a0", "#ba8468", "#986248"],
  ["Nose", "0", "-0.5", "0.6"],
  ["Shoes", "Original", "Ink", "Amber"],
  ["Glasses", "None", "Gold", "Black"],
];
const labels = [
  ["Amara", "Eli", "Mei"],
  ["Ponytail", "Crop", "Bob"],
  [],
  [],
  ["Natural", "Narrow", "Wide"],
  [],
  [],
];
export type Progress = { scope: string; saved: number; chores: number; goal: number; rank: string };
export function Garden({ exit, progress }: { exit: () => void; progress?: Progress }) {
  const scope = progress?.scope || "practice";
  const key = progress ? "garden-stamps:" + scope : "garden-stamps";
  const [world, travel] = useState<ActivityWorld>("Academy of Tomorrow");
  const [stamps, stamp] = useState<ActivityWorld[]>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(key) || "[]");
      return lands.filter((l) => Array.isArray(raw) && raw.includes(l));
    } catch {
      return [];
    }
  });
  return (
    <Visit
      key={world}
      world={world}
      exit={exit}
      progress={progress}
      travel={travel}
      stamps={stamps}
      earnStamp={() => {
        if (!stamps.includes(world)) {
          const next = [...stamps, world];
          stamp(next);
          try {
            localStorage.setItem(key, JSON.stringify(next));
          } catch {}
        }
      }}
    />
  );
}
function Visit({
  world,
  exit,
  travel,
  stamps,
  earnStamp,
  progress,
}: {
  world: ActivityWorld;
  exit: () => void;
  travel: (w: ActivityWorld) => void;
  stamps: ActivityWorld[];
  earnStamp: () => void;
  progress?: Progress;
}) {
  const academy = world === "Academy of Tomorrow";
  const quiz = adventures.find((a) => a.world === world)!;
  const [weatherMode, setWeather] = useState<"clear" | "rain" | "cloudy">("clear");
  const [sound, toggleSound] = useState(false);
  const music = useRef<AudioContext | null>(null);
  const [buzz, setBuzz] = useState(false);
  const [solved, solve] = useState(false);
  const effects = useRef({ weatherMode, buzz, sound });
  useEffect(() => {
    effects.current = { weatherMode, buzz, sound };
  }, [weatherMode, buzz, sound]);
  const pan = useRef(0);
  function chime() {
    if (effects.current.buzz) navigator.vibrate?.(18);
    const ac = music.current;
    if (!ac || !effects.current.sound) return;
    const o = ac.createOscillator(),
      g = ac.createGain(),
      lr = ac.createStereoPanner();
    lr.pan.value = pan.current;
    o.frequency.value = 523.25;
    o.frequency.setValueAtTime(784, ac.currentTime + 0.105);
    g.gain.setValueAtTime(0.05, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.55);
    o.connect(g).connect(lr).connect(ac.destination);
    o.start();
    o.stop(ac.currentTime + 0.56);
  }

  const view = useRef<HTMLCanvasElement>(null),
    stick = useRef<HTMLDivElement>(null),
    controls = useRef({
      angle: 0,
      close: false,
      panel: "",
      wave: false,
      shaded: false,
      colors: options.map((o) => o[1]),
    });
  const [angle, turn] = useState(0),
    [closeup, zoom] = useState(false),
    [message, status] = useState("Preparing explorer…");
  const [panel, show] = useState(""),
    [near, setNear] = useState(false),
    [inside, setInside] = useState(false),
    [answer, setAnswer] = useState(""),
    [hint, tell] = useState(true);
  const practice = useRef(new PracticeActivity(world));
  const [activity, setActivity] = useState(() => practice.current.state());
  const [colors, change] = useState<string[]>(() => {
    try {
      const data = JSON.parse(
        localStorage.getItem(
          progress ? "garden-guides-v1:" + progress.scope : "garden-guides-v1",
        ) || "null",
      );
      if (
        Array.isArray(data) &&
        data.length === options.length &&
        options.every((o, i) => o.slice(1).includes(data?.[i]))
      )
        return data;
    } catch {}
    return options.map((o) => o[1]);
  });
  useEffect(() => {
    controls.current.panel = panel;
    controls.current.angle = angle;
    controls.current.close = closeup;
    controls.current.colors = colors;
    try {
      localStorage.setItem(
        progress ? "garden-guides-v1:" + progress.scope : "garden-guides-v1",
        JSON.stringify(colors),
      );
    } catch {}
  }, [panel, colors, angle, closeup]);
  useEffect(() => {
    const canvas = view.current!,
      knob = stick.current!,
      pad = knob.parentElement!;
    const renderer = new T.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: "high-performance",
    });
    renderer.toneMapping = T.ACESFilmicToneMapping;
    const ambient = new AmbientTransition();
    const environment = new LivingEnvironment();
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    const scene = new T.Scene(),
      cam = new T.PerspectiveCamera(52, 1, 0.045, 90),
      garden = arcade(scene, world),
      hero = explorer(status);
    scene.add(hero.root);
    const p = hero.root.position,
      boom = new Boom(),
      motor = new Motor();
    p.z = 7.45;
    motor.heading = Math.PI;
    let yaw = 0,
      pitch = -0.042,
      distance = 4.26,
      previous = 0,
      t = 0,
      phase = 0,
      blend = 0,
      wave = 0,
      close = false,
      indoors = false,
      quality = Math.min(devicePixelRatio, 1.6),
      elapsed = 0,
      frames = 0;
    boom.radius = distance;
    boom.pitch = pitch;
    function resize() {
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
      renderer.setPixelRatio(quality);
      renderer.setSize(w, h, false);
    }
    resize();
    const abort = new AbortController(),
      opt = { signal: abort.signal },
      keys = new Set<string>();
    window.addEventListener("resize", resize, opt);
    window.addEventListener("keydown", (e) => keys.add(e.code), opt);
    window.addEventListener("keyup", (e) => keys.delete(e.code), opt);
    let move = -1,
      look = -1,
      mx = 0,
      my = 0,
      lx = 0,
      ly = 0;
    function center() {
      mx = my = 0;
      move = -1;
      knob.style.transform = "";
    }
    function release() {
      center();
      look = -1;
      keys.clear();
      motor.stop();
    }
    window.addEventListener("blur", release, opt);
    document.addEventListener("visibilitychange", release, opt);
    function drag(e: PointerEvent) {
      const r = pad.getBoundingClientRect(),
        x = e.clientX - r.x - r.width / 2,
        y = e.clientY - r.y - r.height / 2,
        k = Math.max(32, Math.hypot(x, y));
      mx = x / k;
      my = y / k;
      knob.style.transform = "translate(" + 32 * mx + "px," + 32 * my + "px)";
    }
    pad.addEventListener(
      "pointerdown",
      (e) => {
        if (move !== -1) return;
        move = e.pointerId;
        pad.setPointerCapture(move);
        drag(e);
        tell(false);
      },
      opt,
    );
    pad.addEventListener(
      "pointermove",
      (e) => {
        if (e.pointerId === move) drag(e);
      },
      opt,
    );
    canvas.addEventListener(
      "pointerdown",
      (e) => {
        if (look !== -1) return;
        look = e.pointerId;
        canvas.setPointerCapture(look);
        lx = e.clientX;
        ly = e.clientY;
        tell(false);
      },
      opt,
    );
    canvas.addEventListener(
      "pointermove",
      (e) => {
        if (e.pointerId !== look) return;
        yaw -= (e.clientX - lx) * 0.008;
        pitch = clamp(pitch + (e.clientY - ly) * 0.005, -0.08, 0.44);
        lx = e.clientX;
        ly = e.clientY;
      },
      opt,
    );
    for (const el of [canvas, pad])
      for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const)
        el.addEventListener(
          type,
          (e) => {
            const id = (e as PointerEvent).pointerId;
            if (move === id) center();
            if (look === id) look = -1;
          },
          opt,
        );
    canvas.addEventListener(
      "wheel",
      (e) => {
        distance = clamp(distance + e.deltaY * 0.003, 2.65, 5.4);
      },
      opt,
    );
    const hintTimer = setTimeout(() => tell(false), 6700);
    function blocked(x: number, z: number) {
      return garden.walls.some(
        (w) => x > w.left - 0.31 && x < w.right + 0.31 && z > w.front - 0.31 && z < w.back + 0.31,
      );
    }
    function tick(now: number) {
      const dt = previous ? Math.min(0.1, (now - previous) / 1000) : 0;
      previous = now;
      t += dt;
      const c = controls.current,
        style = c.panel === "style";
      if (c.panel) release();
      const v = steering(
        mx + Number(keys.has("KeyD")) - Number(keys.has("KeyA")),
        my + Number(keys.has("KeyS")) - Number(keys.has("KeyW")),
        boom.yaw,
        keys.has("ShiftLeft") || Math.hypot(mx, my) > 0.96 ? 3.22 : 1.63,
      );
      const x = p.x,
        z = p.z;
      environment.setWeather(effects.current.weatherMode);
      const weather = environment.step(dt, matchMedia("(prefers-reduced-motion: reduce)").matches);
      const open = garden.doors.step(x, z, dt, t, weather.particleIntensity);
      motor.step(p, v.x, v.z, dt);
      if (blocked(p.x, z)) p.x = x;
      if (blocked(p.x, p.z) || (!open && Math.abs(p.z) < 0.46 && Math.abs(p.x) < 2.1)) p.z = z;
      const walk = Math.hypot(p.x - x, p.z - z);
      const run = dt ? clamp((walk / dt - 1.75) / 1.3, 0, 1) : 0;
      phase += walk * (4.45 - run * 1.4);
      blend = ease(blend, dt ? Math.min(1, (walk / dt) * 1.22) : 0, 18, dt);
      if (c.wave) {
        wave = 2.15;
        c.wave = false;
      }
      wave = Math.max(0, wave - dt);
      const face = style || wave > 0;
      const diff = (face ? boom.yaw + (style ? c.angle : 0) : motor.heading) - hero.root.rotation.y;
      hero.root.rotation.y +=
        Math.atan2(Math.sin(diff), Math.cos(diff)) * (dt === 0 ? 1 : 1 - Math.exp(-15 * dt));

      hero.animate(t, phase, blend, Math.min(1, wave * 4, (2.15 - wave) * 4), run, c.colors);
      garden.update(t, dt, c.shaded);
      const eye = boom.follow(
        p,
        yaw,
        style ? 0 : pitch,
        style ? (c.close ? 0.74 : 3.95) : distance,
        dt,
        garden.walls,
      );
      const target = style ? (c.close ? [1.49, 1.6, 1.43][Number(c.colors[0])] : 0.105) : 1.26;
      cam.position.set(eye.x, eye.y + target - 1.7, eye.z);
      cam.lookAt(p.x, target, p.z);
      hero.root.visible = boom.radius > 0.66;
      if (close !== Math.hypot(p.x, p.z + 6.3) < 2.98) {
        close = !close;
        setNear(close);
        if (close) chime();
      }
      if (indoors !== p.z < 0) {
        indoors = !indoors;
        setInside(indoors);
      }
      const sensory = ambient.step(indoors, dt, effects.current.sound);
      pan.current = clamp(
        (-p.x * Math.cos(boom.yaw) + (p.z + 6.3) * Math.sin(boom.yaw)) / 4,
        -1,
        1,
      );
      renderer.toneMappingExposure = sensory.exposure * (0.85 + 0.15 * weather.ambientLight);
      renderer.render(scene, cam);
      frames++;
      elapsed += dt;
      if (elapsed > 3) {
        const next = clamp(
          quality + (frames / elapsed < 25 ? -0.15 : frames / elapsed > 53 ? 0.08 : 0),
          0.82,
          Math.min(1.6, devicePixelRatio),
        );
        if (next !== quality) {
          quality = next;
          resize();
        }
        elapsed = frames = 0;
      }
    }
    renderer.setAnimationLoop(tick);
    return () => {
      clearTimeout(hintTimer);
      abort.abort();
      renderer.setAnimationLoop(null);
      scene.environment?.dispose();
      garden.doors.dispose();
      music.current?.close();
      hero.dispose();
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          o.material.map?.dispose();
          o.material.dispose();
          if (o instanceof T.InstancedMesh) o.dispose();
          if (o instanceof T.SkinnedMesh) o.skeleton.dispose();
        }
        if (o instanceof T.DirectionalLight) o.shadow.dispose();
      });
      renderer.dispose();
    };
  }, []);
  return (
    <div id="garden">
      <canvas ref={view} />
      <header>
        <span>
          <small>PILLAR PLAZA</small>
          {academy ? (inside ? "Reading Garden" : "Orchard Court") : world}
        </span>
        <button onClick={() => show("menu")} aria-label="Menu">
          •••
        </button>
      </header>
      {message && <aside>{message}</aside>}
      {!panel && !message && hint && <aside>Push fully to run · Drag to look</aside>}
      <div className="pad">
        <div ref={stick} />
      </div>
      <button
        className="action"
        onClick={() => {
          if (near) {
            setAnswer("");
            solve(false);
            controls.current.shaded = false;
            setActivity(practice.current.reset());
            show("learn");
          } else controls.current.wave = true;
        }}
      >
        {near ? (academy ? "Explore the Sun" : "Start mission") : "Wave"}
      </button>
      {panel && (
        <section className={panel === "style" ? "studio" : ""}>
          <h2>
            {panel === "menu"
              ? "Pillar Plaza"
              : panel === "style"
                ? "Your explorer"
                : panel === "lands"
                  ? "Choose a workshop"
                  : academy
                    ? "The solar garden"
                    : world}
          </h2>
          {panel === "menu" ? (
            <>
              <button onClick={() => show("style")}>Customize explorer</button>
              <button onClick={() => show("lands")}>Explore workshops · {stamps.length}/8</button>
              <button
                onClick={() =>
                  setWeather(
                    weatherMode === "clear"
                      ? "cloudy"
                      : weatherMode === "cloudy"
                        ? "rain"
                        : "clear",
                  )
                }
              >
                Weather · {weatherMode}
              </button>
              {typeof AudioContext !== "undefined" && (
                <button
                  onClick={() => {
                    if (!music.current) music.current = new AudioContext();
                    void music.current.resume();
                    effects.current.sound = !sound;
                    toggleSound(!sound);
                    chime();
                  }}
                >
                  Exhibit sound · {sound ? "On" : "Off"}
                </button>
              )}
              {typeof navigator.vibrate === "function" && (
                <button
                  onClick={() => {
                    setBuzz(!buzz);
                    if (!buzz) navigator.vibrate(18);
                  }}
                >
                  Haptics · {buzz ? "On" : "Off"}
                </button>
              )}
              <button onClick={exit}>Go to Pillar Plaza</button>
              <small>Better than yesterday. · The Society of Becoming.</small>
            </>
          ) : panel === "lands" ? (
            <>
              {progress && (
                <p>
                  {progress.rank} · {progress.chores} chores · Vault {progress.saved} /{" "}
                  {progress.goal} Units
                </p>
              )}
              <p>
                Walk through the doors to the exhibit. Practice stamps never earn Units or unlock
                lands.
              </p>
              {lands.map((w) => {
                const lock = gate(w, progress?.saved ?? 0, progress?.chores ?? 0);
                return (
                  <button
                    key={w}
                    disabled={!!lock}
                    onClick={() => {
                      if (!lock) {
                        show("");
                        travel(w);
                      }
                    }}
                  >
                    {stamps.includes(w) ? "✓ " : ""}
                    {w}
                    {lock ? " · " + lock : ""}
                  </button>
                );
              })}
            </>
          ) : panel === "style" ? (
            <>
              <div className="row">
                {["Front", "Side", "Rear", "Face"].map((name, i) => (
                  <button
                    key={name}
                    onClick={() => {
                      turn([0, Math.PI / 2, Math.PI, 0][i]);
                      zoom(i === 3);
                    }}
                  >
                    {name}
                  </button>
                ))}
              </div>
              {options.map(([label, ...palette], i) => (
                <div className="row" key={label}>
                  {label}
                  <div className="choices">
                    {palette.map((color, j) => (
                      <button
                        key={color}
                        aria-label={label + " " + (j + 1)}
                        aria-pressed={colors[i] === color}
                        style={{ background: color.startsWith("#") ? color : undefined }}
                        onClick={() =>
                          change(colors.map((v, k) => (i === k || (!i && k === 1) ? color : v)))
                        }
                      >
                        {labels[i][j] || (!color.startsWith("#") ? color : "")}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </>
          ) : (
            <>
              <p>
                {academy
                  ? "What do the leaves in this garden use to turn water and carbon dioxide into sugar?"
                  : quiz.question}
              </p>
              {(academy ? ["Sunlight", "Soil"] : quiz.choices).map((choice, i) => (
                <button
                  key={choice}
                  onClick={() => {
                    const ok = i === (academy ? 0 : quiz.correct);
                    solve(ok);
                    setAnswer(
                      academy
                        ? ok
                          ? "Yes! Leaves capture light energy through photosynthesis."
                          : "Soil provides minerals. Look up through the glass for another clue."
                        : ok
                          ? quiz.explanation
                          : "Try again. Think about the effect of that choice.",
                    );
                  }}
                >
                  {choice}
                </button>
              ))}
              <p role="status">{answer}</p>
              <h3>{academy ? "Light and plant growth" : "Try it in order"}</h3>
              <p>
                Practice only · No Units awarded · {activity.progress}/{activity.total}
              </p>
              {activity.completed ? (
                <p>
                  {academy
                    ? "With sufficient light, plants can make more sugar than in darkness when other conditions are equal. "
                    : ""}
                  Practice stamp collected.
                </p>
              ) : (
                <button
                  disabled={!near || !solved}
                  onClick={() => {
                    if (activity.next) {
                      const result = practice.current.perform(activity.next, near);
                      if (result.accepted)
                        controls.current.shaded = activity.next === "change-light";
                      if (result.accepted) {
                        chime();
                        if (result.completed) earnStamp();
                      }
                      setActivity(result);
                    }
                  }}
                >
                  {themes[world][activity.progress + 1]}
                </button>
              )}
            </>
          )}
          <button
            onClick={() => {
              controls.current.shaded = false;
              show("");
            }}
          >
            Return to garden
          </button>
        </section>
      )}
    </div>
  );
}
