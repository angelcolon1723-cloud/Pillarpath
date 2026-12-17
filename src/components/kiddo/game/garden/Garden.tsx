import { useEffect, useRef, useState } from "react";
import * as T from "three";
import { Human, stations, overlaps, ground, lane } from "./human";
import { GardenCamera } from "./camera";
import { Motor, steering, clamp, ease } from "../motion";
import { tones, guideDefaults, migrateTone } from "./complexion";
import { explorer } from "./explorer";
import { footfall } from "./climate";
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
  ["Complexion", ...tones],
  ["Nose", "0", "-0.5", "0.6"],
  ["Shoes", "Original", "Ink", "Amber", "Pine"],
  ["Glasses", "None", "Gold", "Black", "Silver"],
];
const defaults = options.map((o, i) => (i === 3 ? guideDefaults[0] : o[1]));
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
  const breeze = useRef<{ buffer: AudioBuffer; gain: GainNode; filter: BiquadFilterNode } | null>(
    null,
  );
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
    breeze.current = { buffer, gain, filter };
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
      jump: false,
      crouch: false,
      use: false,
      recenter: false,
      shaded: false,
      colors: defaults,
      light: "Neutral",
    });
  const [light, setLight] = useState("Neutral");
  const [angle, turn] = useState(0),
    [closeup, zoom] = useState(false),
    [message, status] = useState("Preparing explorer…");
  const [sample, setSample] = useState("");
  const [verb, setVerb] = useState("");
  const [stance, setStance] = useState(false);
  const [carried, setCarried] = useState(false);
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
      if (Array.isArray(data)) data[3] = migrateTone(data[3], Number(data[0]));
      if (
        Array.isArray(data) &&
        data.length === options.length &&
        options.every((o, i) => o.slice(1).includes(data?.[i]))
      )
        return data;
    } catch {}
    return defaults;
  });
  useEffect(() => {
    controls.current.light = light;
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
  }, [panel, colors, angle, closeup, light]);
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
    renderer.shadowMap.autoUpdate = false;
    let shadowAge = Infinity;
    renderer.shadowMap.type = T.PCFShadowMap;
    const scene = new T.Scene(),
      cam = new T.PerspectiveCamera(52, 1, 0.045, 90),
      garden = arcade(scene, world),
      hero = explorer(status);
    const studio = new T.Scene();
    studio.background = new T.Color("#64747b");
    const keyLight = new T.DirectionalLight(0xffffff, 2.1);
    keyLight.position.set(-3, 4, 6);
    studio.add(keyLight, new T.HemisphereLight(0xffffff, 0xdadada, 1.85));
    scene.add(hero.root);
    const human = new Human(),
      grip = new T.Vector3();
    human.steps = academy;
    let lastVerb = "",
      carrying = false,
      sprint = false,
      wasStyle = false,
      planted = false;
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
      footPhase = 0,
      dockBlend = 0,
      blend = 0,
      wave = 0,
      close = false,
      indoors = false,
      quality = Math.min(devicePixelRatio, matchMedia("(pointer:coarse)").matches ? 1.15 : 1.6),
      elapsed = 0,
      frames = 0;
    const intervals: number[] = [];
    // Resizing resets the WebGL drawing buffer. Commit size changes only
    // at the beginning of a frame, including orientation and quality changes.
    let resizePending = true;
    function resize() {
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (!w || !h) return;
      resizePending = false;
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
      renderer.setDrawingBufferSize(w, h, controls.current.panel === "style" ? 1.55 : quality);
    }
    const abort = new AbortController(),
      opt = { signal: abort.signal },
      keys = new Set<string>();
    window.addEventListener(
      "resize",
      () => {
        resizePending = true;
      },
      opt,
    );
    window.addEventListener("keydown", (e) => keys.add(e.code), opt);
    window.addEventListener(
      "keydown",
      (e) => {
        if (e.repeat || controls.current.panel || e.target instanceof HTMLButtonElement) return;
        if (e.code === "Space") controls.current.jump = true;
        if (e.code === "KeyC") controls.current.crouch = true;
        if (e.code === "KeyE") controls.current.use = true;
      },
      opt,
    );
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
      sprint = false;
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
      sprint = k > 52;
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
      const point = { x, z };
      return (
        (academy && !human.allowed(point)) ||
        garden.doors.leaves.some((w) => overlaps(point, w)) ||
        garden.walls.some((w) => overlaps(point, w))
      );
    }
    function tick(now: number) {
      const wallTime = previous ? Math.max(0, (now - previous) / 1000) : 0;
      const dt = Math.min(0.1, wallTime);
      previous = now;
      t += dt;
      const c = controls.current,
        style = c.panel === "style";
      if (style !== wasStyle) {
        intervals.length = 0;
        wasStyle = style;
        resizePending = true;
        elapsed = frames = 0;
      }
      if (resizePending) resize();
      if (c.panel) release();
      if (c.use && academy && !c.panel) human.use(p);
      if (c.crouch && !human.locked && !human.airborne && !human.carrying)
        human.crouching = !human.crouching;
      if (c.jump && !c.panel)
        human.jump(Math.hypot(mx, my) > 0.14 || motor.vx !== 0 || motor.vz !== 0);
      if (c.jump || c.crouch || c.use) setStance(human.crouching);
      c.jump = c.crouch = c.use = false;
      if (human.locked) motor.stop();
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
        human.locked
          ? 0
          : human.crouching
            ? 0.96
            : human.carrying
              ? 1.7
              : sprint || keys.has("ShiftRight")
                ? 4.35
                : keys.has("ShiftLeft") || Math.hypot(mx, my) > 0.96
                  ? 3.22
                  : 1.63,
      );
      const x = p.x,
        z = p.z;
      environment.setWeather(effects.current.weatherMode);
      const weather = environment.step(dt, reduced.matches);
      // Keep doors open until both the visitor and the trailing camera clear the swing.
      const cameraInDoorway =
        Math.abs(cam.position.x) < 2.55 &&
        (cam.position.z * z <= 0 || (cam.position.z < 0.55 && cam.position.z > -2.5));
      const open = garden.doors.step(
        x,
        z,
        dt,
        t,
        weather.particleIntensity,
        cameraInDoorway,
        garden.doors.grasp > 0.9 && hero.touched(garden.doors.handle),
        human.carrying || human.airborne || human.crouching,
      );
      if (!human.locked) motor.step(p, v.x, v.z, dt);
      if (!human.locked) {
        if (blocked(p.x, z)) {
          p.x = x;
          motor.vx = 0;
        }
        // A sprint can cross the entire reach band in a dropped frame. Stop
        // within arm's length instead of rejecting the same step indefinitely.
        if (!open && z >= 0.52 && p.z < 0.52 && Math.abs(p.x) < 1.6) p.z = 0.52;
        if (blocked(p.x, p.z) || (!open && Math.abs(p.z) < 0.46 && Math.abs(p.x) < 2.1)) {
          p.z = z;
          motor.vz = 0;
        }
      }
      const walk = Math.hypot(p.x - x, p.z - z);
      human.step(p, dt);
      p.y = human.y;
      const pose = human.pose;
      if (!human.locked && !human.carrying && garden.doors.grasp > 0.01) {
        pose.hand = garden.doors.handle;
        pose.handles = true;
        pose.reach = garden.doors.grasp;
      }
      const nextVerb = academy ? (human.action ? "…" : human.nearby(p)) : "";
      if (nextVerb !== lastVerb) {
        setVerb(nextVerb);
        lastVerb = nextVerb;
      }
      if (carrying !== human.carrying) {
        carrying = human.carrying;
        setCarried(carrying);
      }
      if (human.planted && !planted) {
        planted = true;
        chime();
      }
      pose.gaze = ease(
        pose.gaze,
        close && !human.locked && !c.panel
          ? clamp(
              Math.atan2(
                -p.x * Math.cos(motor.heading) + (p.z + 6.3) * Math.sin(motor.heading),
                -p.x * Math.sin(motor.heading) - (p.z + 6.3) * Math.cos(motor.heading),
              ),
              -0.45,
              0.45,
            )
          : 0,
        6,
        dt,
      );
      run = ease(run, dt ? clamp((walk / dt - 1.75) / 1.3, 0, 1) : 0, 12, dt);
      phase += walk * (4.45 - run * 1.4);
      const strideNumber = Math.floor(phase / Math.PI);
      if (
        footPhase !== strideNumber &&
        !human.airborne &&
        effects.current.sound &&
        music.current &&
        breeze.current &&
        !document.hidden
      )
        footfall(
          music.current,
          breeze.current.buffer,
          p.z < 0 || ground(p) > 0,
          weather.rain,
          strideNumber % 2 ? 1 : -1,
        );
      footPhase = strideNumber;
      blend = ease(blend, dt ? Math.min(1, (walk / dt) * 1.22) : 0, 18, dt);
      if (c.wave) {
        wave = 2.15;
        c.wave = false;
      }
      wave = Math.max(0, wave - dt);
      if (walk > 0.001 || c.panel || human.locked || human.carrying || human.airborne || pose.reach)
        wave = 0;
      const face = style || wave > 0;
      const bookRange =
        academy && !human.carrying && Math.hypot(p.x - garden.desk.x, p.z - garden.desk.z) < 1.52;
      if (byBook !== bookRange) {
        byBook = bookRange;
        setBook(byBook);
      }
      reading = ease(reading, c.panel === "book" ? 1 : 0, 9, dt);
      const heading = human.locked
        ? human.facing
        : garden.doors.grasp > 0.12
          ? Math.PI
          : c.panel === "book"
            ? Math.atan2(garden.desk.x - p.x, garden.desk.z - p.z)
            : motor.heading;
      const diff = (style ? c.angle : face ? boom.yaw : heading) - hero.root.rotation.y;
      hero.root.rotation.y +=
        Math.atan2(Math.sin(diff), Math.cos(diff)) * (dt === 0 ? 1 : 1 - Math.exp(-15 * dt));

      if (style) p.y = 0;
      hero.animate(
        t,
        phase,
        blend,
        Math.min(1, wave * 4, (2.15 - wave) * 4),
        run,
        c.colors,
        reading,
        style ? undefined : pose,
      );
      if (academy) {
        garden.placeCart(human.cartZ);
        garden.volume.visible = reading > 0.1 && !style && !human.carrying;
        if (garden.volume.visible && hero.grip(grip)) {
          garden.volume.position.copy(grip);
          garden.volume.rotation.set(0.53, hero.root.rotation.y, 0, "YXZ");
        }
        garden.gate.position.z = lane - 0.88 * human.gate;
        garden.packet.visible = !human.planted && !style;
        garden.sprout.visible = human.planted;
        if (human.planted) garden.sprout.scale.setScalar(ease(garden.sprout.scale.x, 1, 4, dt));
        else garden.sprout.scale.setScalar(0.01);
        if (!style && human.carrying && hero.grip(grip)) {
          garden.packet.position.copy(grip);
          garden.packet.rotation.y = hero.root.rotation.y;
        } else if (!human.carrying) {
          grip.set(stations[0].x, 0.97, stations[0].z);
          garden.packet.position.lerp(grip, 1 - Math.exp(-14 * dt));
        }
      }
      garden.update(
        t,
        dt,
        c.shaded,
        weather.ambientLight,
        weather.vegetationMotion,
        quality < 1,
        cam.position.z,
        weather.cloud,
        weather.rain,
      );
      indoorBlend = ease(indoorBlend, clamp((1.5 - p.z) / 3, 0, 1), 6, dt);
      if (
        style &&
        canvas.parentElement?.querySelector(".studio") &&
        canvas.parentElement.querySelector(".views")
      ) {
        // Preview on a clear strip of the court even if the explorer is
        // between shelves. Restore the logical position after rendering.

        const w = canvas.clientWidth,
          h = canvas.clientHeight;
        const panel = canvas.parentElement!.querySelector(".studio")!.getBoundingClientRect();
        const toolbar = canvas.parentElement!.querySelector(".views")!.getBoundingClientRect();
        const landscape = w > h && w >= 520;
        const width = landscape ? panel.left : w;
        const top = toolbar.bottom;
        const height = Math.max(1, (landscape ? h : panel.top) - top);
        const focus = c.close ? [1.605, 1.71, 1.535][Number(c.colors[0])] : 0.93;
        const range = c.close
          ? Math.max((0.72 * h) / 480, (0.4 * h) / height, (0.37 * h) / width)
          : Math.max((2.16 * h) / height, (1.16 * h) / width);
        const previewZ = c.light === "Garden" ? -3.85 : 7.45;
        cam.position.set(0, focus, previewZ + range);
        cam.lookAt(0, focus, previewZ);
        cam.setViewOffset(w, h, (w - width) * 0.5, (h - height) * 0.5 - top, w, h);
      } else {
        if (cam.view?.enabled) cam.clearViewOffset();
        boom.focus = ease(
          boom.focus,
          1.04 +
            (human.dock ? human.y : academy ? ground(p) : 0) -
            0.18 * pose.seat -
            0.14 * pose.crouch,
          8,
          dt,
        );
        // The marked boarding bay is inside the tram collider. Keep
        // the lens on the open aisle side throughout the transfer.
        const dock = human.dock;
        // Solve from the aisle while boarding. The avatar goes inside
        // the vehicle, but the orbit pivot stays outside its collision box.
        const pivot = dock ? { x: clamp(p.x, -4.64, 4.64), z: p.z } : p;
        dockBlend = ease(dockBlend, dock ? 1 : 0, 10, dt);
        const eye = boom.follow(
          pivot,
          yaw,
          pitch + 0.12 * indoorBlend,
          distance * (1 - 0.18 * indoorBlend),
          dt,
          garden.sight,
        );
        cam.position.set(eye.x, eye.y, eye.z);
        if (dockBlend > 0.001 && Math.abs(p.z - lane) < 0.45 && Math.abs(p.x) > 3.45) {
          const q = dockBlend;
          cam.position.x += (Math.sign(p.x) * 2.22 - eye.x) * q;
          cam.position.y += (boom.focus + 0.34 - eye.y) * q;
          cam.position.z += (lane + 0.72 - eye.z) * q;
        }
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
      // Refresh moving shadows more often than the slow daylight cycle.
      // Never spend a second geometry pass on every frame of a stationary shot.
      shadowAge += dt;
      const active =
        walk > 0 || blend > 0.04 || human.locked || human.airborne || pose.reach > 0.01 || wave > 0;
      renderer.shadowMap.needsUpdate =
        style || resizePending || shadowAge >= (active ? (quality < 1 ? 1 / 15 : 1 / 30) : 0.2);
      if (renderer.shadowMap.needsUpdate) shadowAge = 0;
      if (style) {
        const actualX = p.x,
          actualZ = p.z;
        const neutral = c.light === "Neutral";
        p.set(0, 0, c.light === "Garden" ? -3.85 : 7.45);
        if (neutral) studio.add(hero.root);
        renderer.render(neutral ? studio : scene, cam);
        if (neutral) scene.add(hero.root);
        p.set(actualX, human.y, actualZ);
      } else renderer.render(scene, cam);
      // Count only uninterrupted gameplay. The owner can read the
      // most recent three-second sample without recording or telemetry.
      if (c.panel || document.hidden || !wallTime) {
        elapsed = frames = intervals.length = 0;
        return;
      }
      frames++;
      elapsed += wallTime;
      intervals.push(wallTime * 1000);
      if (elapsed >= 3) {
        intervals.sort((a, b) => a - b);
        setSample(
          Math.round(frames / elapsed) +
            " FPS · p95 " +
            Math.round(intervals[Math.ceil(frames * 0.95) - 1]) +
            " ms",
        );
        intervals.length = 0;
        const next = clamp(
          quality + (frames / elapsed < 29 ? -0.15 : frames / elapsed > 53 ? 0.08 : 0),
          0.72,
          Math.min(1.6, devicePixelRatio),
        );
        if (next !== quality) {
          quality = next;
          resizePending = true;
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
      garden.air.dispose();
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
      {!panel && !["…", "Stand", "Descend", "Leave tram"].includes(verb) && !carried && (
        <div className="movement">
          <button
            aria-label="Crouch"
            aria-pressed={stance}
            onClick={() => (controls.current.crouch = true)}
          >
            {stance ? "Rise" : "Duck"}
          </button>
          <button aria-label="Jump" onClick={() => (controls.current.jump = true)}>
            Jump
          </button>
        </div>
      )}
      <button
        hidden={verb === "…"}
        className="action"
        onClick={() => {
          if (verb) controls.current.use = true;
          else if (atBook) {
            setAnswer("");
            show("book");
          } else if (near) {
            setAnswer("");
            solve(false);
            controls.current.shaded = false;
            setActivity(practice.current.reset());
            show("learn");
          } else if (carried) show("seeds");
          else controls.current.wave = true;
        }}
      >
        {verb ||
          (atBook
            ? "Read journal"
            : near
              ? academy
                ? "Explore the Sun"
                : "Start mission"
              : carried
                ? "Examine seeds"
                : "Wave")}
      </button>
      {panel === "style" && (
        <div className="views">
          {["Front", "Side", "Rear", "Face"].map((name, i) => (
            <button
              key={name}
              aria-pressed={closeup ? i === 3 : i !== 3 && angle === [0, Math.PI / 2, Math.PI][i]}
              onClick={() => {
                turn([0, Math.PI / 2, Math.PI, 0][i]);
                zoom(i === 3);
              }}
            >
              {name}
            </button>
          ))}
          <button className="return" aria-label="Return to garden" onClick={() => show("")}>
            Done
          </button>
        </div>
      )}
      {panel && (
        <section className={panel === "style" ? "studio" : ""}>
          <h2>
            {panel === "seeds"
              ? "Seed packet"
              : panel === "menu"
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
          {panel === "seeds" ? (
            <p>
              Carry the packet to the empty pot by the doors. The Garden journal shows how to save
              for seeds before spending on pots. This practice earns no Units.
            </p>
          ) : panel === "book" ? (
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
              <small>
                Push past the ring to sprint. Jump while still to hop.{" "}
                {sample && "Last 3 s · " + sample}
              </small>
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
              <div className="category">
                {category !== 3 && "Customize"}
                <select
                  aria-label="Category"
                  value={category}
                  onChange={(event) => {
                    const n = Number(event.target.value);
                    chooseCategory(n);
                    if (n === 3) {
                      turn(0);
                      zoom(true);
                    }
                  }}
                >
                  {options.map(([name], index) => (
                    <option key={name} value={index}>
                      {name}
                    </option>
                  ))}
                </select>
                {category === 3 && (
                  <select
                    aria-label="Preview lighting"
                    value={light}
                    onChange={(e) => setLight(e.target.value)}
                  >
                    {["Neutral", "Court", "Garden"].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                )}
              </div>
              {options.map(([label, ...palette], i) =>
                i !== category ? null : (
                  <div className="row" key={label}>
                    <div className={i === 3 ? "choices tones" : "choices"}>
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
          {panel !== "style" && (
            <button
              className="return"
              onClick={() => {
                controls.current.shaded = false;
                show("");
              }}
            >
              Return to garden
            </button>
          )}
        </section>
      )}
    </div>
  );
}
