import { useEffect, useRef, useState } from "react";
import * as T from "three";
import { GardenCamera } from "./camera";
import { Motor, steering, clamp, ease } from "../motion";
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
  ["Shoes", "Original", "Ink", "Amber", "Pine"],
  ["Glasses", "None", "Gold", "Black", "Silver"],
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
  const [category, chooseCategory] = useState(0);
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
  const breeze = useRef<{ gain: GainNode; filter: BiquadFilterNode } | null>(null);
  function startAir(ac: AudioContext) {
    const source = ac.createBufferSource(),
      gain = ac.createGain(),
      filter = ac.createBiquadFilter();
    const buffer = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    gain.gain.value = 0;
    filter.type = "lowpass";
    source.buffer = buffer;
    source.loop = true;
    source.connect(filter).connect(gain).connect(ac.destination);
    source.start();
    breeze.current = { gain, filter };
  }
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
      recenter: false,
      shaded: false,
      colors: options.map((o) => o[1]),
    });
  const [angle, turn] = useState(0),
    [closeup, zoom] = useState(false),
    [message, status] = useState("Preparing explorer…");
  const [panel, show] = useState(""),
    [atBook, setBook] = useState(false),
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
      boom = new GardenCamera(),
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
      pinch = -1,
      px = 0,
      py = 0,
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
      pinch = look = -1;
      keys.clear();
      motor.stop();
    }
    window.addEventListener("blur", release, opt);
    document.addEventListener(
      "visibilitychange",
      () => {
        release();
        previous = 0;
        if (document.hidden) void music.current?.suspend();
        else if (effects.current.sound) void music.current?.resume();
      },
      opt,
    );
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
        if (move !== -1 || controls.current.panel) return;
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
        if (controls.current.panel) return;
        if (look !== -1) {
          if (pinch !== -1) return;
          pinch = e.pointerId;
          px = e.clientX;
          py = e.clientY;
          canvas.setPointerCapture(pinch);
          return;
        }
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
        if (pinch !== -1 && (e.pointerId === pinch || e.pointerId === look)) {
          const before = Math.hypot(px - lx, py - ly);
          if (e.pointerId === pinch) {
            px = e.clientX;
            py = e.clientY;
          } else {
            lx = e.clientX;
            ly = e.clientY;
          }
          distance = clamp(distance + (before - Math.hypot(px - lx, py - ly)) * 0.015, 2.65, 5.4);
          return;
        }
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
            if (pinch === id) pinch = -1;
            if (look === id) {
              look = pinch;
              lx = px;
              ly = py;
              pinch = -1;
            }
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
    let byBook = false,
      reading = 0,
      run = 0,
      indoorBlend = 0;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    function blocked(x: number, z: number) {
      return (
        garden.doors.leaves.some(
          (w) => x > w.left - 0.31 && x < w.right + 0.31 && z > w.front - 0.31 && z < w.back + 0.31,
        ) ||
        garden.walls.some(
          (w) => x > w.left - 0.31 && x < w.right + 0.31 && z > w.front - 0.31 && z < w.back + 0.31,
        )
      );
    }
    function tick(now: number) {
      const wallTime = previous ? Math.max(0, (now - previous) / 1000) : 0;
      const dt = Math.min(0.1, wallTime);
      previous = now;
      t += dt;
      const c = controls.current,
        style = c.panel === "style";
      if (c.panel) release();
      if (c.recenter) {
        c.recenter = false;
        yaw = motor.heading - Math.PI;
        pitch = 0.12;
        distance = 4.26;
      }
      const axisX = mx + Number(keys.has("KeyD")) - Number(keys.has("KeyA"));
      const axisZ = my + Number(keys.has("KeyS")) - Number(keys.has("KeyW"));
      const v = steering(
        axisX,
        axisZ,
        boom.steeringYaw(Math.hypot(axisX, axisZ) > 0.14),
        keys.has("ShiftLeft") || Math.hypot(mx, my) > 0.96 ? 3.22 : 1.63,
      );
      const x = p.x,
        z = p.z;
      environment.setWeather(effects.current.weatherMode);
      const weather = environment.step(dt, reduced.matches);
      // Keep doors open until both the visitor and the trailing camera clear the swing.
      const cameraInDoorway =
        Math.abs(cam.position.x) < 2.55 &&
        (cam.position.z * z <= 0 || (cam.position.z < 0.55 && cam.position.z > -2.5));
      const open = garden.doors.step(x, z, dt, t, weather.particleIntensity, cameraInDoorway);
      motor.step(p, v.x, v.z, dt);
      if (blocked(p.x, z)) {
        p.x = x;
        motor.vx = 0;
      }
      if (blocked(p.x, p.z) || (!open && Math.abs(p.z) < 0.46 && Math.abs(p.x) < 2.1)) {
        p.z = z;
        motor.vz = 0;
      }
      const walk = Math.hypot(p.x - x, p.z - z);
      run = ease(run, dt ? clamp((walk / dt - 1.75) / 1.3, 0, 1) : 0, 12, dt);
      phase += walk * (4.45 - run * 1.4);
      blend = ease(blend, dt ? Math.min(1, (walk / dt) * 1.22) : 0, 18, dt);
      if (c.wave) {
        wave = 2.15;
        c.wave = false;
      }
      wave = Math.max(0, wave - dt);
      if (walk > 0.001 || c.panel) wave = 0;
      const face = style || wave > 0;
      const bookRange = academy && Math.hypot(p.x - garden.desk.x, p.z - garden.desk.z) < 1.52;
      if (byBook !== bookRange) {
        byBook = bookRange;
        setBook(byBook);
      }
      reading = ease(reading, c.panel === "book" ? 1 : 0, 9, dt);
      const heading =
        c.panel === "book" ? Math.atan2(garden.desk.x - p.x, garden.desk.z - p.z) : motor.heading;
      const diff = (style ? c.angle : face ? boom.yaw : heading) - hero.root.rotation.y;
      hero.root.rotation.y +=
        Math.atan2(Math.sin(diff), Math.cos(diff)) * (dt === 0 ? 1 : 1 - Math.exp(-15 * dt));

      hero.animate(
        t,
        phase,
        blend,
        Math.min(1, wave * 4, (2.15 - wave) * 4),
        run,
        c.colors,
        reading,
      );
      garden.update(
        t,
        dt,
        c.shaded,
        weather.ambientLight,
        weather.vegetationMotion,
        quality < 1,
        cam.position.z,
      );
      indoorBlend = ease(indoorBlend, clamp((1.5 - p.z) / 3, 0, 1), 6, dt);
      if (style) {
        // Preview on a clear strip of the court even if the explorer is
        // between shelves. Restore the logical position after rendering.

        const landscape = cam.aspect > 1 && canvas.clientWidth >= 520;
        const focus = c.close ? [1.55, 1.66, 1.49][Number(c.colors[0])] : 0.91;
        const range = c.close ? 0.9 : 4.05;
        cam.position.set(0, focus, 7.45 + range);
        cam.lookAt(0, focus, 7.45);
        const w = canvas.clientWidth,
          h = canvas.clientHeight;
        cam.setViewOffset(w, h, landscape ? w * 0.23 : 0, landscape ? 0 : h * 0.22, w, h);
      } else {
        if (cam.view?.enabled) cam.clearViewOffset();
        const eye = boom.follow(
          p,
          yaw,
          pitch + 0.12 * indoorBlend,
          distance * (1 - 0.18 * indoorBlend),
          dt,
          garden.sight,
        );
        cam.position.set(eye.x, eye.y, eye.z);
        cam.lookAt(p.x, boom.focus, p.z);
      }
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
      if (breeze.current && music.current) {
        const ac = music.current;
        breeze.current.gain.gain.setTargetAtTime(
          document.hidden
            ? 0
            : (0.018 + weather.rain * 0.063) * (sensory.outdoor + 0.19 * sensory.indoor),
          ac.currentTime,
          0.09,
        );
        breeze.current.filter.frequency.value =
          410 + weather.rain * 2700 + Math.sin(t * 0.72) * 100;
      }
      pan.current = clamp(
        (-p.x * Math.cos(boom.yaw) + (p.z + 6.3) * Math.sin(boom.yaw)) / 4,
        -1,
        1,
      );
      renderer.toneMappingExposure = sensory.exposure * (0.85 + 0.15 * weather.ambientLight);
      if (style) p.set(0, 0, 7.45);
      renderer.render(scene, cam);
      if (style) p.set(x, 0, z);
      frames++;
      elapsed += wallTime;
      if (elapsed > 3) {
        const next = clamp(
          quality + (frames / elapsed < 29 ? -0.15 : frames / elapsed > 53 ? 0.08 : 0),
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
      music.current = null;
      breeze.current = null;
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
    <div id="garden" data-open={panel || undefined}>
      <canvas ref={view} />
      <header>
        <span>
          <small>PILLAR PLAZA</small>
          {academy ? (inside ? "Reading Garden" : "Orchard Court") : world}
        </span>
        <button
          className="center-view"
          aria-label="Recenter camera"
          onClick={() => {
            controls.current.recenter = true;
          }}
        >
          ◎
        </button>
        <button onClick={() => show("menu")} aria-label="Menu">
          •••
        </button>
      </header>
      {message && <aside>{message}</aside>}
      {!panel && !message && hint && <aside>Drag to look · Pinch to zoom</aside>}
      <div className="pad">
        <div ref={stick} />
      </div>
      <button
        className="action"
        onClick={() => {
          if (atBook) {
            setAnswer("");
            show("book");
          } else if (near) {
            setAnswer("");
            solve(false);
            controls.current.shaded = false;
            setActivity(practice.current.reset());
            show("learn");
          } else controls.current.wave = true;
        }}
      >
        {atBook ? "Read journal" : near ? (academy ? "Explore the Sun" : "Start mission") : "Wave"}
      </button>
      {panel && (
        <section className={panel === "style" ? "studio" : ""}>
          <h2>
            {panel === "menu"
              ? "Pillar Plaza"
              : panel === "book"
                ? "The seed fund"
                : panel === "style"
                  ? "Your explorer"
                  : panel === "lands"
                    ? "Choose a workshop"
                    : academy
                      ? "The solar garden"
                      : world}
          </h2>
          {panel === "book" ? (
            <>
              <p>You have 12 practice Units. Keep 5 for seeds. How many can you spend on pots?</p>
              <div className="choices">
                {[5, 7, 12].map((n) => (
                  <button
                    key={n}
                    onClick={() => {
                      setAnswer(
                        n === 7
                          ? "Exactly! Set 5 aside first. The other 7 can buy pots."
                          : "Try subtracting the seed savings from 12.",
                      );
                      if (n === 7) chime();
                    }}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <p role="status">{answer || "Practice only. Your Vault stays unchanged."}</p>
            </>
          ) : panel === "menu" ? (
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
                    if (!music.current) {
                      music.current = new AudioContext();
                      startAir(music.current);
                    }
                    void music.current.resume();
                    effects.current.sound = !sound;
                    toggleSound(!sound);
                    chime();
                  }}
                >
                  Sound · {sound ? "On" : "Off"}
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
              <label className="category">
                Customize
                <select
                  aria-label="Category"
                  value={category}
                  onChange={(event) => chooseCategory(Number(event.target.value))}
                >
                  {options.map(([name], index) => (
                    <option key={name} value={index}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              {options.map(([label, ...palette], i) =>
                i !== category ? null : (
                  <div className="row" key={label}>
                    <div className="choices">
                      {palette.map((color, j) => (
                        <button
                          key={color}
                          aria-label={
                            labels[i][j] || (color.startsWith("#") ? label + " " + (j + 1) : color)
                          }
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
                ),
              )}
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
            className="return"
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
