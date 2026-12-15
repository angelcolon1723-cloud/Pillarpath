import { landscape, batchSolids } from "./environment";
import { Motor, Boom, clamp, steering, ease, planRoute, type Point, type Wall } from "./motion";
import { adventures } from "./adventures";
import { useEffect, useRef, useState,lazy,Suspense } from "react";
import type {Progress} from "./garden/Garden";
const Workshop=lazy(()=>import("./garden/Garden").then(m=>({default:m.Garden})));
import { useLedger } from "@/store/ledger";
import { rankForScore, societyScore } from "@/components/kiddo/world/WorldMap";
import { EMOTIONS, type Emotion } from "./emotions";
import {
  getPillarpathData,
  getPlazaServerState,
  plazaEarn,
  plazaSpend,
  plazaSaveGame,
  logPlazaEvent,
  getPlazaCrew,
  plazaCrewHelp,
  plazaCrewClaim,
  getPlazaSocial,
  plazaLiveSync,
} from "@/lib/pillarpath-server";
import {
  plazaPassState,
  plazaPassEarn,
  plazaPassSpend,
  plazaPassSaveGame,
  plazaPassEvent,
  plazaPassCrewState,
  plazaPassCrewHelp,
  plazaPassCrewClaim,
  plazaPassLiveSync,
} from "@/lib/plaza-pass-server";
import { scopedStorageKey } from "@/lib/account-scope";

/**
 * PillarPlaza3D — the 3D Pillar Plaza built on the Three.js foundation
 * contributed by King's friend, professionalized and wired into the real
 * PillarPath data: real Units balance, real Society rank, and the
 * non-negotiable real-life gates (Vault Mountain: 50 Units saved,
 * Market Harbor: 3 chores done).
 */

declare global {
  interface Window {
    THREE?: any;
    __pp3d?: any;
  }
}

const THREE_URLS = [
  "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js",
  "https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js",
];

let threePromise: Promise<any> | null = null;
function loadThree(): Promise<any> {
  if (typeof window !== "undefined" && window.THREE) return Promise.resolve(window.THREE);
  if (threePromise) return threePromise;
  threePromise = new Promise((resolve, reject) => {
    const tryLoad = (i: number) => {
      if (i >= THREE_URLS.length) {
        reject(new Error("Could not load the 3D library. Check your connection and reload."));
        return;
      }
      const tag = document.createElement("script");
      tag.src = THREE_URLS[i];
      tag.onload = () => (window.THREE ? resolve(window.THREE) : tryLoad(i + 1));
      tag.onerror = () => tryLoad(i + 1);
      document.head.appendChild(tag);
    };
    tryLoad(0);
  });
  return threePromise;
}

/** Bridge between the 3D plaza and the real PillarPath app state. */
interface PlazaApi {
  visitWorkshops?:()=>void;
  getBalance: () => number;
  spend: (n: number, note: string) => boolean;
  earn: (n: number, note: string, cap?: { key: string; limit: number }) => Promise<boolean>;
  getSaved: () => number;
  getChores: () => number;
  getRank: () => string;
  go: (screen: string) => void;
}

/* ---------------- Tiny WebAudio SFX (no assets, mobile-safe) ---------------- */
function makeSfx() {
  let ctx: AudioContext | null = null;
  let muted = false;
  let volume = 0.65, haptics = false;
  let master: GainNode | null = null;
  let unlocked = false;
  const ac = (): AudioContext | null => {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      } catch {
        return null;
      }
    }
    if (ctx && !master) { master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination); }
    if (ctx && unlocked && ctx.state === "suspended") void ctx.resume().catch(() => {});
    return ctx;
  };
  const tone = (f: number, delay = 0, dur = 0.15, type: OscillatorType = "sine", vol = 0.12) => {
    if (muted || !unlocked || document.hidden) return;
    const c = ac();
    if (!c) return;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.value = f;
    const now = c.currentTime + delay;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(vol, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g);
    g.connect(master!);
    o.start(now);
    o.stop(now + dur + 0.05);
  };
  const buzz = (p: number | number[]) => {
    if (muted || !haptics || document.hidden) return;
    try {
      (navigator as any).vibrate?.(p);
    } catch {
      /* haptics unavailable */
    }
  };
  // --- positional ambience (fountain + water, panned by camera) ---
  let noiseBuf: AudioBuffer | null = null;
  const amb: any[] = [];
  return {
    unlock() {
      unlocked = true; ac();
      if (master) master.gain.value = muted || document.hidden ? 0 : volume;
    },
    setMuted(m: boolean) {
      muted = m;
      if (master) master.gain.value = muted || document.hidden || !unlocked ? 0 : volume;
      if (muted) navigator.vibrate?.(0);
    },
    settings(v: number, h: boolean) {
      volume = Math.max(0, Math.min(1, v)); haptics = h;
      if (master) master.gain.value = muted || document.hidden || !unlocked ? 0 : volume;
      if (!haptics) navigator.vibrate?.(0);
    },
    step() { tone(95 + Math.random()*35, 0, 0.09, "triangle", 0.035); },
    rail() { tone(55, 0, 0.45, "sine", 0.025); },
    buzz,
    click() {
      tone(620, 0, 0.07, "triangle", 0.07);
    },
    build() {
      tone(170, 0, 0.22, "square", 0.09);
      tone(523, 0.08, 0.18, "sine", 0.11);
      tone(784, 0.16, 0.3, "sine", 0.11);
    },
    good() {
      [523, 659, 784].forEach((f, i) => tone(f, i * 0.09, 0.24, "sine", 0.11));
    },
    bad() {
      tone(160, 0, 0.28, "sawtooth", 0.07);
      tone(110, 0.1, 0.32, "sawtooth", 0.07);
    },
    whisper() {
      tone(196, 0, 0.5, "sine", 0.05);
      tone(147, 0.18, 0.6, "sine", 0.04);
      tone(98, 0.36, 0.7, "sine", 0.035);
    },
    locked() {
      tone(220, 0, 0.1, "square", 0.07);
      tone(175, 0.11, 0.14, "square", 0.07);
    },
    reward() {
      [880, 1174, 1568].forEach((f, i) => tone(f, i * 0.07, 0.2, "triangle", 0.09));
    },
    shift() {
      tone(200, 0, 0.28, "sine", 0.06);
      tone(420, 0.14, 0.35, "triangle", 0.05);
    },
    ach() {
      tone(659, 0, 0.09, "sine", 0.1);
      tone(880, 0.09, 0.18, "sine", 0.1);
    },
    bird(pan: number) {
      if (muted || !unlocked) return;
      const c = ac();
      if (!c) return;
      try {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = "sine";
        const t0 = c.currentTime;
        o.frequency.setValueAtTime(2300 + Math.random() * 900, t0);
        o.frequency.exponentialRampToValueAtTime(1700, t0 + 0.12);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.055, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
        o.connect(g);
        if (c.createStereoPanner) {
          const p = c.createStereoPanner();
          p.pan.value = Math.max(-1, Math.min(1, pan));
          g.connect(p);
          p.connect(master!);
        } else {
          g.connect(master!);
        }
        o.start(t0);
        o.stop(t0 + 0.25);
      } catch {
        /* noop */
      }
    },
    startAmbience(spots: { x: number; z: number; kind: string }[]) {
      const c = ac();
      if (!c || amb.length) return;
      try {
        if (!noiseBuf) {
          const len = c.sampleRate * 2;
          noiseBuf = c.createBuffer(1, len, c.sampleRate);
          const d = noiseBuf.getChannelData(0);
          for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        }
        spots.forEach((s) => {
          const src = c.createBufferSource();
          src.buffer = noiseBuf!;
          src.loop = true;
          const f = c.createBiquadFilter();
          f.type = "bandpass";
          f.frequency.value = s.kind === "fountain" ? 1000 : 480;
          f.Q.value = 0.7;
          const g = c.createGain();
          g.gain.value = 0;
          const pan = c.createStereoPanner ? c.createStereoPanner() : null;
          src.connect(f);
          f.connect(g);
          if (pan) {
            g.connect(pan);
            pan.connect(master!);
          } else {
            g.connect(master!);
          }
          src.start();
          amb.push({ src, gain: g, pan, x: s.x, z: s.z, kind: s.kind });
        });
      } catch {
        /* noop */
      }
    },
    updateAmbience(px: number, pz: number, yaw: number, dayF: number) {
      const c = ctx;
      if (!c || !amb.length) return;
      try {
        const t = c.currentTime;
        const fwd = yaw + Math.PI;
        amb.forEach((n) => {
          const dx = n.x - px;
          const dz = n.z - pz;
          const dist = Math.hypot(dx, dz);
          const srcAng = Math.atan2(dx, dz);
          const panV = Math.sin(fwd - srcAng);
          const vol =
            Math.max(0, 1 - dist / 95) *
            (n.kind === "fountain" ? 0.045 : 0.075) *
            (0.35 + 0.65 * dayF);
          n.gain.gain.setTargetAtTime(vol, t, 0.4);
          if (n.pan) n.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, panV)), t, 0.4);
        });
      } catch {
        /* noop */
      }
    },
    stopAmbience() {
      amb.forEach((n) => {
        try {
          n.src.stop();
        } catch {
          /* noop */
        }
      });
      amb.length = 0;
      if (ctx) void ctx.close().catch(() => {});
      ctx = null; master = null;
    },
  };
}

/* ---------------- District + dilemma data ---------------- */
interface Dilemma {
  t: string;
  g: string;
  b: string;
}
interface District {
  n: string;
  e: string;
  v: string;
  c: number;
  gate?: string;
  qs: Dilemma[];
  pq: Dilemma;
}
const DIST: District[] = [
  {
    n: "Chore Village", e: "🏠", v: "work ethic", c: 0xe9a56b,
    qs: [
      { t: "Your neighbour is sick and her garden is full of weeds. You have free time.", g: "Help weed the garden before playing.", b: "Skip it. Not your problem." },
      { t: "You promised to take out the trash, but your show is starting.", g: "Pause the show — a promise is a promise.", b: "Somebody else will do it." },
      { t: "Your room is messy and a friend just invited you over.", g: "Tidy first — it takes ten minutes.", b: "Leave it. Future-you problem." },
      { t: "The trash is overflowing and it smells.", g: "Take it out without being asked.", b: "Wait until someone tells you." },
    ],
    pq: { t: "A whole street needs weeding and the sun is setting.", g: "Organise a quick team and finish before dark.", b: "Pretend you didn't notice." },
  },
  {
    n: "Vault Mountain", e: "🏦", v: "savings", c: 0x8fa6c9,
    gate: "Save 50 Units in real life to open the vault.",
    qs: [
      { t: "A shiny toy costs all your savings. A bigger goal is two weeks away.", g: "Wait and keep saving for the bigger goal.", b: "Spend it all right now." },
      { t: "Jay found a “double your Units” trick from a stranger online.", g: "Tell Jay it sounds like a scam and walk away.", b: "Try the trick — fast Units!" },
      { t: "You want a game everyone at school has.", g: "Save a little each week until you can afford it.", b: "Beg until someone buys it for you." },
      { t: "A friend wants to borrow Units and 'pay back later'.", g: "Lend only what you can afford to lose.", b: "Lend everything — they're your friend." },
    ],
    pq: { t: "A limited-edition item is half-price for one hour only.", g: "Check if it fits your bigger goal first.", b: "Buy it immediately — it's a deal!" },
  },
  {
    n: "Market Harbor", e: "🏪", v: "smart spending", c: 0x5fb8b0,
    gate: "Finish 3 real-life chores to open the market.",
    qs: [
      { t: "A stall sells the same pencil for half the price down the pier.", g: "Compare prices, then buy the cheaper one.", b: "Buy the first one you see." },
      { t: "A merchant offers “one free candy” if you buy three bags.", g: "Do the math — check if it is really a deal.", b: "Free candy! Take it!" },
      { t: "You see a toy you love but you came for groceries.", g: "Stick to the list — the toy waits.", b: "Buy it anyway. Groceries later." },
      { t: "A 'buy one get one free' deal on something you don't need.", g: "Skip it — a deal on junk is still junk.", b: "It's free! Take it!" },
    ],
    pq: { t: "Two stalls claim the same quality. One is 30% more expensive.", g: "Ask questions and choose value over brand.", b: "Grab the expensive one so you look cool." },
  },
  {
    n: "Studio Island", e: "🎨", v: "creativity", c: 0xd98cb3,
    qs: [
      { t: "Your painting looks wrong to you. A friend is watching.", g: "Keep going and try a new colour.", b: "Crumple it up and quit." },
      { t: "Maya says your song needs a weird verse. It feels risky.", g: "Try the weird verse — new sounds grow you.", b: "Play it safe and keep it boring." },
      { t: "Everyone is copying the same popular style.", g: "Make yours different — that's the point.", b: "Copy them so you fit in." },
      { t: "Your first try at the drums sounds terrible.", g: "Practice ten minutes a day.", b: "Quit. You're just not musical." },
    ],
    pq: { t: "You have 10 minutes left and the canvas is still blank.", g: "Start with one bold stroke and see where it leads.", b: "Give up and say you're not creative." },
  },
  {
    n: "Learning Lagoon", e: "📚", v: "knowledge", c: 0x7bb661,
    qs: [
      { t: "A puzzle is hard. A classmate offers to just give you the answer.", g: "Ask for a hint instead and solve it yourself.", b: "Copy the answer." },
      { t: "You got a question wrong in front of everyone.", g: "Ask what you missed so you can learn it.", b: "Laugh it off and never think about it again." },
      { t: "There's a big book you've been avoiding.", g: "Read one chapter a night.", b: "Never open it." },
      { t: "You don't understand the homework.", g: "Ask the teacher tomorrow.", b: "Guess and hope." },
    ],
    pq: { t: "The test is tomorrow and you still don't understand one chapter.", g: "Teach the idea out loud to a toy or sibling.", b: "Hope the question won't appear." },
  },
  {
    n: "Hall of Becoming", e: "🏛️", v: "growth", c: 0xe6c65a,
    qs: [
      { t: "You made a mistake that hurt a friend. Nobody saw it.", g: "Say sorry and make it right.", b: "Stay quiet and hope it passes." },
      { t: "Doubt whispers: “You will never reach Pillar.”", g: "Answer it: “Better than yesterday is enough.”", b: "Believe the whisper and stop trying." },
      { t: "You promised yourself you'd practice, but the couch is comfy.", g: "Keep the promise — that's how pillars are built.", b: "Tomorrow. Definitely tomorrow." },
      { t: "Someone is being picked on and everyone is watching.", g: "Stand with them.", b: "Stay out of it." },
    ],
    pq: { t: "You were blamed for something you only partly caused.", g: "Own your part and help fix the whole thing.", b: "Point the finger at someone else." },
  },
];

const TIERS: [number, string][] = [
  [0, "Settlement"],
  [25, "Village"],
  [60, "Town"],
  [120, "City"],
  [220, "Metropolis"],
  [400, "Dimensional Hub"],
];

const ACH: Record<string, { t: string; d: string }> = {
  firstQuest: { t: "First Step", d: "Complete your first quest" },
  firstBuild: { t: "Builder", d: "Build your first structure" },
  trust5: { t: "Trusted", d: "Reach 5 Trust" },
  family10: { t: "Family Bond", d: "Reach 10 Family Bond" },
  shift1: { t: "Dimensional Traveller", d: "Use Dimensional Shift" },
  allOpen: { t: "Explorer", d: "Open every district" },
  fullDistrict: { t: "City Planner", d: "Fill a district" },
  blightFree: { t: "Healer", d: "Clear all blight from a district" },
  doubt1: { t: "Name It", d: "Face your first Doubtling" },
};

const SHIFT_COST = 1;
const SHIFT_DUR = 45;

interface StructureDef { name: string; icon: string; cost: number; prosperity: number; }
const DIST_IDS = ["chore", "vault", "market", "studio", "learn", "hall"];
const STRUCTURES: Record<string, StructureDef[]> = {
  chore: [
    { name: "Cottage", icon: "🏡", cost: 50, prosperity: 20 },
    { name: "Workshop", icon: "🏭", cost: 120, prosperity: 45 },
    { name: "Town Hall", icon: "🏛️", cost: 250, prosperity: 80 },
  ],
  vault: [
    { name: "Coin Hut", icon: "🛖", cost: 50, prosperity: 20 },
    { name: "Silver Vault", icon: "🏦", cost: 150, prosperity: 50 },
    { name: "Gold Tower", icon: "🗼", cost: 300, prosperity: 90 },
  ],
  market: [
    { name: "Stall", icon: "⛺", cost: 50, prosperity: 20 },
    { name: "Shop", icon: "🏪", cost: 120, prosperity: 45 },
    { name: "Grand Bazaar", icon: "🏬", cost: 250, prosperity: 80 },
  ],
  studio: [
    { name: "Easel", icon: "🎨", cost: 50, prosperity: 20 },
    { name: "Art Studio", icon: "🖌️", cost: 120, prosperity: 45 },
    { name: "Gallery", icon: "🖼️", cost: 250, prosperity: 80 },
  ],
  learn: [
    { name: "Book Nook", icon: "📚", cost: 50, prosperity: 20 },
    { name: "Library", icon: "🏫", cost: 150, prosperity: 50 },
    { name: "University", icon: "🎓", cost: 300, prosperity: 90 },
  ],
  hall: [
    { name: "Shrine", icon: "⛩️", cost: 50, prosperity: 20 },
    { name: "Monument", icon: "🗿", cost: 150, prosperity: 50 },
    { name: "Pillar of Legends", icon: "🏆", cost: 300, prosperity: 90 },
  ],
};

interface NewsItem { icon: string; headline: string; detail: string; time: number; }
interface Daily { date: string; key: string; text: string; need: number; progress: number; done: boolean; }

const NPCS = [
  { name: "Maya", icon: "🌟", district: 0, color: 0xe879f9, x: 6.5, z: 5,
    qs: [
      { t: "A new kid sits alone at lunch. Your friends say not to bother.", g: "Invite them to sit with you.", b: "Stay with your friends." },
      { t: "Maya's little brother broke her favorite paintbrush.", g: "Forgive him — it was an accident.", b: "Stay mad all week." },
    ] },
  { name: "Jay", icon: "⚡", district: 2, color: 0x38bdf8, x: -6.5, z: 5,
    qs: [
      { t: "Jay dares you to take an extra cookie when nobody is looking.", g: "Say no — dares don't make it right.", b: "Take it. Nobody will know." },
      { t: "Jay found a wallet with Units inside.", g: "Turn it in so it finds its owner.", b: "Keep it. Finders keepers." },
    ] },
  { name: "Sam", icon: "🔬", district: 4, color: 0x4ade80, x: 6.5, z: -4,
    qs: [
      { t: "Sam's experiment failed in front of the class.", g: "Write down what went wrong and try again.", b: "Hide the results and pretend it worked." },
      { t: "A friend asks Sam for homework answers.", g: "Offer to study together instead.", b: "Just send the answers." },
    ] },
];
const NPC_PERSONALITIES = [
  { role: "Community artist", day: "I am gathering ideas for a community mural.", night: "I am reflecting on the kindness I saw today.", speed: 1.5 },
  { role: "Adventure captain", day: "I am practicing fair play with my team.", night: "I am planning tomorrow's adventure.", speed: 2.1 },
  { role: "Science explorer", day: "I am observing how the plaza changes in sunlight.", night: "I am recording observations of the night sky.", speed: 1.3 },
];
const R = 48;
const GATE = 15;
// Scoped to the signed-in account (see @/lib/account-scope): on a
// shared device each account's plaza keeps its own local save; the
// server copy stays per-child as before and still wins when newer.

/** Kid-device pass token (issued by a parent from the dashboard). */
const PASS_KEY = "pillar-plaza-pass-v1";
// Local fallback caps — used only when the server is unreachable (offline).
// When online, caps are enforced atomically in Postgres (plaza_reward_caps),
// so clearing storage cannot farm rewards.
function localCapConsume(key: string, limit: number): boolean {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const k = `plaza-cap-${key}`;
    const j = JSON.parse(localStorage.getItem(k) || "{}");
    const n = j.day === today ? j.n || 0 : 0;
    if (n >= limit) return false;
    localStorage.setItem(k, JSON.stringify({ day: today, n: n + 1 }));
    return true;
  } catch {
    return false;
  }
}

const RANK_ORDER = ["Seedling", "Sprout", "Trailblazer", "Luminary", "Pillar"];
const WISDOM = [
  "Wealth is what you don't see.",
  "A small leak sinks a great ship.",
  "Do not save what is left after spending — spend what is left after saving.",
  "The best time to start was yesterday. The next best time is now.",
  "A penny saved is a penny earned.",
];
const NPC_MEMORY: Record<string, { good: string; bad: string }> = {
  Maya: {
    good: "Last time you told me to stand up for my friend. I did — thank you \u{1F49B}",
    bad: "Last time you told me to stay quiet... I've been thinking about it.",
  },
  Jay: {
    good: "Your idea worked — the game was fair AND fun!",
    bad: "I tried what you said... it didn't go great.",
  },
  Sam: {
    good: "I shared my snack like you said. We both smiled!",
    bad: "I kept it all to myself... felt weird after.",
  },
};

/* ---------------- Plaza CSS (cosmic PillarPath theme) ---------------- */
const PLAZA_CSS = `
.pp3d{position:absolute;inset:0;overflow:hidden;font-family:ui-rounded,system-ui,sans-serif;touch-action:none;user-select:none;-webkit-user-select:none}
.pp3d-stick{position:absolute;left:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 100px);width:96px;height:96px;border-radius:50%;border:1px solid #b7e9ef88;background:#102a3b88;z-index:7;touch-action:none;display:none;box-shadow:inset 0 0 20px #0005}.pp3d-stick i{position:absolute;left:29px;top:29px;width:36px;height:36px;border-radius:50%;background:linear-gradient(145deg,#e0f7fa,#438fa5);box-shadow:0 3px 12px #0008;pointer-events:none}@media(pointer:coarse){.pp3d-stick{display:block}.pp3d .pp3d-movehint{bottom:calc(env(safe-area-inset-bottom,0px) + 65px);max-width:85%;white-space:normal;text-align:center}}
.pp3d .pp3d-btn{background:#102e38ed;border:1px solid #bde2d86b;border-radius:13px;min-height:44px;box-shadow:0 3px 12px #07192736;font:600 14px Outfit,system-ui}
.pp3d .pp3d-chip{background:#102531e8;border:1px solid #d3eee84f;box-shadow:none;font:600 11px Outfit,system-ui}
.pp3d .pp3d-hud{gap:4px;padding-right:86px}
.pp3d .pp3d-hud .pp3d-chip:nth-child(2){display:none}
.pp3d.riding > :not(canvas):not(.ride){visibility:hidden}
.pp3d canvas{display:block;width:100%;height:100%}
.pp3d-hud{position:absolute;left:8px;right:8px;top:calc(env(safe-area-inset-top,0px) + 8px);display:flex;flex-wrap:wrap;gap:6px;pointer-events:none;z-index:5;padding-right:100px;box-sizing:border-box}
.pp3d-menubtn{border:1px solid #67e8f9aa !important;box-shadow:0 4px 18px #06b6d488}
.pp3d-chip{background:rgba(15,10,40,.72);border:1px solid rgba(139,92,246,.35);color:#f3efff;border-radius:14px;padding:5px 10px;font-size:12px;font-weight:700;box-shadow:0 2px 10px #0006;backdrop-filter:blur(6px)}
.pp3d-bar{display:inline-block;width:46px;height:7px;border-radius:4px;background:#ffffff22;vertical-align:middle;overflow:hidden;margin-left:4px}
.pp3d-bar i{display:block;height:100%;border-radius:4px}
.pp3d-panel{position:absolute;left:8px;right:8px;bottom:calc(env(safe-area-inset-bottom,0px) + 12px);display:flex;justify-content:center;gap:8px;flex-wrap:wrap;z-index:5}
.pp3d-btn{font:inherit;font-size:14px;font-weight:800;border:0;border-radius:14px;padding:10px 16px;background:linear-gradient(135deg,#06b6d4,#8b5cf6,#d946ef);color:#fff;box-shadow:0 4px 14px #8b5cf680;cursor:pointer}
.pp3d-btn.alt{background:rgba(15,10,40,.78);color:#f3efff;border:1px solid rgba(139,92,246,.4);box-shadow:0 2px 8px #0006}
.pp3d-msg{position:absolute;left:50%;top:24%;transform:translateX(-50%);background:rgba(15,10,40,.85);border:1px solid rgba(139,92,246,.4);color:#f3efff;padding:8px 14px;border-radius:14px;font-size:13px;font-weight:700;text-align:center;max-width:82%;display:none;z-index:6;box-shadow:0 4px 16px #0008}
.pp3d-modal{position:absolute;inset:0;background:#06031299;display:none;align-items:center;justify-content:center;padding:16px;z-index:10}
.pp3d-modal .box{background:linear-gradient(160deg,#1b1040,#0d0728);border:1px solid rgba(139,92,246,.45);color:#f3efff;border-radius:20px;padding:18px;max-width:380px;width:100%;max-height:82%;overflow:auto;box-shadow:0 12px 40px #000c}
.pp3d-modal h3{margin:0 0 8px;font-size:17px}
.pp3d-modal p{font-size:14px;line-height:1.5;color:#d9d2ff}
.pp3d-modal .box .pp3d-btn{display:block;width:100%;margin-top:8px;text-align:left;font-size:14px}
.pp3d-stat{background:#ffffff0d;border-radius:12px;padding:8px 10px;margin:8px 0;font-size:13px;font-weight:700}
.pp3d-track{height:8px;border-radius:5px;background:#ffffff1c;margin-top:6px;overflow:hidden}
.pp3d-track i{display:block;height:100%;border-radius:5px;background:linear-gradient(90deg,#06b6d4,#8b5cf6)}
.pp3d-err{position:absolute;left:8px;right:8px;top:60px;background:#fff;color:#900;padding:8px;font:12px monospace;display:none;z-index:20;border-radius:10px}
.pp3d-dimfx{position:absolute;inset:0;pointer-events:none;z-index:3;opacity:0;transition:opacity .7s;background:radial-gradient(ellipse at 50% 40%, transparent 25%, #6a1b9aaa 100%);mix-blend-mode:screen}
.pp3d-dimfx.on{opacity:.6}
.pp3d-ach{position:absolute;top:calc(env(safe-area-inset-top,0px) + 76px);left:50%;transform:translateX(-50%) translateY(-24px);background:linear-gradient(135deg,#f0d78c,#d4a017);color:#1a1200;padding:10px 18px;border-radius:16px;font-weight:800;font-size:13px;opacity:0;pointer-events:none;transition:.45s;z-index:15;box-shadow:0 8px 28px #0008;white-space:nowrap;max-width:92%;overflow:hidden;text-overflow:ellipsis}
.pp3d-ach.show{opacity:1;transform:translateX(-50%) translateY(0)}
.pp3d-tutdot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#ffffff30;margin:0 3px}
.pp3d-tutdot.on{background:#d4a017}
.pp3d-movehint{position:absolute;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 86px);transform:translateX(-50%);background:#0c1228cc;color:#00e5ffaa;font-size:12px;padding:6px 14px;border-radius:20px;z-index:4;pointer-events:none;border:1px solid #00e5ff33;transition:opacity .4s;white-space:nowrap}
.pp3d-float{position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);font-size:22px;font-weight:800;pointer-events:none;opacity:0;transition:opacity .3s,transform .6s;z-index:12;text-shadow:0 0 14px currentColor;white-space:nowrap}
`;

/* ---------------- The plaza itself (adapted from the contributed foundation) ---------------- */
/* Plaza Crew — other students on the family account who share your plaza. */
interface PlazaCrewMember {
  id: number;
  name: string;
  avatar: string;
  helps: number;
  claimed: boolean;
  hasPlaza: boolean;
  latest: { icon: string; headline: string } | null;
}
interface PlazaCrewState {
  week: string;
  goal: number;
  totalHelps: number;
  you: number;
  members: PlazaCrewMember[];
}
/** A live peer as returned by the server (approved circles only). */
interface PlazaLivePeer {
  childId: number;
  name: string;
  avatar: string;
  x: number;
  z: number;
  face: number;
  action: string;
  actionAt: number;
  kind: string;
}
interface PlazaHooks {
  queueCloudSave: () => void;
  serverEvent: (icon: string, headline: string, detail: string) => void;
  /** Crew members other than the current child (empty in local-only mode). */
  crewRoster: () => PlazaCrewMember[];
  crewState: () => Promise<PlazaCrewState | null>;
  crewHelp: () => void;
  crewClaim: () => Promise<{ ok: boolean; amount?: number; reason?: string }>;
  /** Parent's Live switch for this child, or null in local-only mode. */
  liveEnabled: () => boolean | null;
  liveSync: (p: { x: number; z: number; face: number; action: string; live: boolean }) => Promise<{ liveEnabled: boolean; peers: PlazaLivePeer[] } | null>;
}
function startPlaza(root: HTMLElement, THREE: any, api: PlazaApi, hooks: PlazaHooks, SAVE_KEY: string): () => void {
  const sfx = makeSfx();
  const cleanups: (() => void)[] = [];
  const on = <K extends keyof WindowEventMap>(
    target: Window | Document | HTMLElement,
    type: string,
    fn: (e: any) => void,
    opts?: any,
  ) => {
    target.addEventListener(type, fn as EventListener, opts);
    cleanups.push(() => target.removeEventListener(type, fn as EventListener, opts));
  };

  /* ----- state (plaza-local progress; money & rank are real app data) ----- */
  interface PlazaState {
    trust: number;
    courage: number;
    family: number;
    freeBuild: number;
    famBase: { chores: number; saved: number };
    ach: Record<string, boolean>;
    tutorial: number;
    news: NewsItem[];
    newsSeen: number;
    daily: Daily | null;
    lastRank: number;
    npcMem: Record<string, "good" | "bad">;
    cacheDay: string;
    cacheUnits: number;
    doubts: Record<string, number>;
    powerCleanse: boolean;
    powerAscend: boolean;
    crewWeek: string;
    crewHelps: number;
    crewClaimed: boolean;
    muted: boolean;
    savedAt: number;
    blight: number[];
    built: number[][];
  }
  let S: PlazaState = {
    trust: 0, courage: 0, family: 0, freeBuild: 0,
    famBase: { chores: 0, saved: 0 }, ach: {}, tutorial: 0,
    news: [], newsSeen: 0, daily: null, lastRank: -1, npcMem: {}, cacheDay: "", cacheUnits: 0, doubts: {}, powerCleanse: false, powerAscend: false, crewWeek: "", crewHelps: 0, crewClaimed: false, muted: false, savedAt: 0,
    blight: [0, 0, 0, 0, 0, 0], built: [[], [], [], [], [], []],
  };
  try {
    const j = localStorage.getItem(SAVE_KEY);
    if (j) {
      const loaded = JSON.parse(j);
      if (loaded.built && typeof loaded.built[0] === "number") {
        loaded.built = (loaded.built as number[]).map((n) => Array(Math.min(8, n)).fill(0));
      }
      S = Object.assign(S, loaded);
    }
  } catch {
    /* fresh plaza */
  }
  const save = () => {
    try {
      S.savedAt = Date.now();
      localStorage.setItem(SAVE_KEY, JSON.stringify(S));
      hooks.queueCloudSave();
    } catch {
      /* storage unavailable */
    }
  };
  sfx.setMuted(!!S.muted);
  const isOpen = (i: number) => (i === 1 ? api.getSaved() >= 50 : i === 2 ? api.getChores() >= 3 : true);
  const prosp = () => {
    let p = 0;
    DIST_IDS.forEach((id, i) => {
      (S.built[i] || []).forEach((t) => {
        p += STRUCTURES[id][t]?.prosperity || 0;
      });
    });
    return p + Math.floor(S.trust / 2) + Math.floor(S.family / 3) - S.blight.reduce((a, b) => a + b, 0);
  };
  function pushNews(icon: string, headline: string, detail: string) {
    S.news = [{ icon, headline, detail, time: Date.now() }, ...S.news].slice(0, 30);
    save();
  }
  const rankIdx = () => Math.max(0, RANK_ORDER.indexOf(api.getRank()));

  // --- Dimensional Shift state (runtime only, never saved) ---
  let shiftActive = false, shiftTimer = 0, shiftDistrict = -1;

  // --- Family Bond: derived from REAL chores + savings deltas, never fake-logged ---
  function checkFamilyPowers() {
    if (S.family >= 15 && S.freeBuild < 1) {
      S.freeBuild = 1;
      save();
      showAch("family10");
      pushNews("💜", "Pillar power unlocked!", "Family Bond reached 15 — 1 free build earned.");
      hooks.serverEvent("💜", "Pillar power unlocked!", "Family Bond 15 — free build earned.");
      say("💜 Pillar power unlocked: 1 free build!");
      sfx.reward();
      sfx.buzz([40, 40, 40, 40, 120]);
    } else if (S.family >= 10) {
      showAch("family10");
    }
    if (S.family >= 30 && !S.powerCleanse) {
      S.powerCleanse = true;
      save();
      pushNews("\u{1F6E1}\uFE0F", "Pillar power unlocked!", "Family Bond reached 30 — Blight Cleansing armed.");
      hooks.serverEvent("\u{1F6E1}\uFE0F", "Pillar power unlocked!", "Family Bond 30 — Blight Cleansing armed.");
      say("\u{1F6E1}\uFE0F Pillar power unlocked: Blight Cleansing!");
      sfx.reward();
      sfx.buzz([40, 40, 40, 40, 120]);
    }
    if (S.family >= 50 && !S.powerAscend) {
      S.powerAscend = true;
      save();
      pushNews("\u{1F31F}", "Pillar power unlocked!", "Family Bond reached 50 — Pillar Ascendant armed.");
      hooks.serverEvent("\u{1F31F}", "Pillar power unlocked!", "Family Bond 50 — Pillar Ascendant armed.");
      say("\u{1F31F} Pillar power unlocked: Pillar Ascendant!");
      sfx.reward();
      sfx.buzz([40, 40, 40, 40, 200]);
    }
  }
  function syncFamily() {
    const chores = api.getChores();
    const saved = api.getSaved();
    const dc = Math.max(0, chores - S.famBase.chores);
    const ds = Math.max(0, saved - S.famBase.saved);
    const gain = dc * 2 + Math.floor(ds / 10) * 3;
    if (gain > 0) {
      S.family += gain;
      S.famBase = { chores, saved };
      save();
      checkFamilyPowers();
    } else if (chores !== S.famBase.chores || saved !== S.famBase.saved) {
      S.famBase = { chores, saved };
      save();
    }
  }

  function ensureDaily() {
    const today = new Date().toDateString();
    if (!S.daily || S.daily.date !== today) {
      const goals = [
        { key: "quests", text: "Complete 2 quests with good choices", need: 2 },
        { key: "builds", text: "Build 1 structure", need: 1 },
        { key: "shifts", text: "Use Dimensional Shift once", need: 1 },
        { key: "talks", text: "Talk to 2 friends", need: 2 },
        { key: "face", text: "Face 1 Doubtling with the truth", need: 1 },
      ];
      const g = goals[Math.floor(Math.random() * goals.length)];
      S.daily = { date: today, key: g.key, text: g.text, need: g.need, progress: 0, done: false };
      save();
    }
  }
  /* Crew Quest: every helping action counts for the whole crew. The local
   * mirror powers local-only mode; online, the server pools helps across
   * every student on the family account. */
  function crewWeekKeyClient(): string {
    const now = new Date();
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const dow = (d.getUTCDay() + 6) % 7;
    d.setUTCDate(d.getUTCDate() - dow);
    return d.toISOString().slice(0, 10);
  }
  function crewHelpTick() {
    const wk = crewWeekKeyClient();
    if (S.crewWeek !== wk) { S.crewWeek = wk; S.crewHelps = 0; S.crewClaimed = false; }
    S.crewHelps++;
    save();
    try { hooks.crewHelp(); } catch { /* offline: local mirror only */ }
    // Team-up: helping side by side with a live friend counts double.
    try {
      if (liveOn && livePeers.size) {
        const nowS = performance.now() / 1000;
        let nearPeer = false;
        livePeers.forEach((lp) => {
          if (Math.hypot(P.position.x - lp.g.position.x, P.position.z - lp.g.position.z) < 9) nearPeer = true;
        });
        if (nearPeer && nowS - lastTeamUpAt > 30) {
          lastTeamUpAt = nowS;
          S.crewHelps++;
          save();
          try { hooks.crewHelp(); } catch { /* noop */ }
          floatText("🤝 Team-up help!", "#ffd36e");
          say("🤝 Team-up! Helping side by side counts double for the crew.");
        }
      }
    } catch { /* noop */ }
  }
  async function dailyTick(key: string) {
    const d = S.daily;
    if (!d || d.done || d.key !== key) return;
    d.progress++;
    if (d.progress >= d.need) {
      d.done = true;
      S.courage++;
      const ok = await api.earn(15, "Pillar Plaza daily challenge", { key: "daily", limit: 1 });
      if (ok) {
        floatText("Daily Done! +15 Units", "#ffaa00");
        say("🎯 Daily challenge complete! +15 real Units.");
        pushNews("🎯", "Daily challenge complete!", d.text + " — +15 Units earned.");
        hooks.serverEvent("🎯", "Daily challenge complete!", `${d.text} — +15 Units earned.`);
      } else {
        say("🎯 Challenge done — today's reward was already claimed.");
        pushNews("🎯", "Daily challenge complete!", d.text + ".");
      }
      sfx.ach();
      sfx.buzz([40, 40, 40, 40, 150]);
    }
    save();
    drawHud();
  }
  function floatText(t: string, color?: string) {
    const el = $("pp3d-float");
    if (!el) return;
    el.textContent = t;
    el.style.color = color || "#00e5ff";
    el.style.opacity = "1";
    el.style.transform = "translate(-50%,-80%)";
    window.clearTimeout((el as any)._t);
    (el as any)._t = window.setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translate(-50%,-120%)";
    }, 900);
  }
  let rankCeremonyPending = false;
  function showRankCeremony() {
    const rank = RANK_ORDER[rankIdx()];
    sfx.ach();
    sfx.buzz([60, 60, 60, 60, 200]);
    floatText(`\u{1F451} ${rank}!`, "#ffd36e");
    pushNews("\u{1F451}", `Society rank up: ${rank}!`, "Your real-life effort raised your rank. The whole plaza celebrates you.");
    hooks.serverEvent("\u{1F451}", `Society rank up: ${rank}!`, "Real chores, saving, and good choices raised this rank.");
    modal(
      `<h3>\u{1F451} Rank Up: ${rank}!</h3>` +
        `<p>All your real chores, saving, and good choices added up. The energy core burns brighter because of <b>you</b>.</p>` +
        `<p style="opacity:.8">This is what becoming looks like. Better than yesterday.</p>` +
        `<button class="pp3d-btn" onclick="__pp3d.close()">Celebrate! \u{1F389}</button>`,
    );
  }
  function showAch(key: string) {
    if (S.ach[key]) return;
    const a = ACH[key];
    if (!a) return;
    S.ach[key] = true;
    S.courage++;
    save();
    pushNews("🏆", `Achievement: ${a.t}`, `${a.d} (+1 Courage)`);
    achBox.textContent = `🏆 ${a.t} — ${a.d} · +1 Courage`;
    achBox.classList.add("show");
    sfx.ach();
    sfx.buzz([30, 50, 30, 50, 90]);
    window.setTimeout(() => achBox.classList.remove("show"), 3400);
  }

  /* ----- DOM scaffold ----- */
  const style = document.createElement("style");
  style.textContent = PLAZA_CSS;
  root.appendChild(style);
  const wrap = document.createElement("div");
  wrap.className = "pp3d";
  wrap.innerHTML = `
    <div class="pp3d-hud" id="pp3d-hud"></div>
    <div class="pp3d-msg" id="pp3d-msg"></div>
    <div class="pp3d-ach" id="pp3d-ach"></div>
    <div class="pp3d-float" id="pp3d-float"></div>
    <div class="pp3d-dimfx" id="pp3d-dimfx"></div>
    <div class="pp3d-movehint" id="pp3d-movehint">Tap to walk · Drag to look</div>
    <div class="pp3d-panel" id="pp3d-panel"></div>
    <div class="pp3d-modal" id="pp3d-modal"><div class="box" id="pp3d-mbox"></div></div>
    <div class="pp3d-err" id="pp3d-err"></div>`;
  root.appendChild(wrap);
  const $ = (id: string) => wrap.querySelector<HTMLElement>("#" + id)!;
  const hud = $("pp3d-hud"), panel = $("pp3d-panel"), msgBox = $("pp3d-msg");
  const dimfx = $("pp3d-dimfx"), achBox = $("pp3d-ach");

  /* ----- three.js scene ----- */
  const compactGPU = window.matchMedia("(pointer: coarse)").matches;
  const rd = new THREE.WebGLRenderer({ antialias: !compactGPU, powerPreference: "high-performance" });
  rd.setPixelRatio(Math.min(window.devicePixelRatio || 1, compactGPU ? 1.35 : 2));
  rd.shadowMap.enabled = true;
  rd.shadowMap.type = THREE.PCFSoftShadowMap;
  if (THREE.ACESFilmicToneMapping !== undefined) {
    rd.toneMapping = THREE.ACESFilmicToneMapping;
    rd.toneMappingExposure = 0.78;
  }
  if (THREE.sRGBEncoding !== undefined) rd.outputEncoding = THREE.sRGBEncoding;
  wrap.prepend(rd.domElement);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 500);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x6b8f4e, 0.8);
  const sun = new THREE.DirectionalLight(0xfff1d0, 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(compactGPU ? 1024 : 2048, compactGPU ? 1024 : 2048);
  sun.shadow.normalBias = 0.015;
  sun.shadow.bias = -0.00015;
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -27;
  sc.right = sc.top = 27;
  sc.far = 300;sc.updateProjectionMatrix();
  scene.add(hemi, sun, sun.target);
  const neonViolet = new THREE.PointLight(0x7b2fff, 0.7, 48, 2);
  neonViolet.position.set(30, 9, -20);
  scene.add(neonViolet);
  const neonGreen = new THREE.PointLight(0x00ff9d, 0.5, 42, 2);
  neonGreen.position.set(-25, 7, 25);
  scene.add(neonGreen);
  const bgColor = new THREE.Color(0x9fd8f7);
  scene.background = bgColor;
  scene.fog = new THREE.Fog(0x9fd8f7, 70, 200);

  // Shared, deterministic procedural material maps; no network assets required.
  const materialMaps: any[] = [];
  function surfaceMap(kind: "stone" | "grass" | "water" | "paving", repeat: number) {
    if(kind!=="water"){
      const path={grass:"aerial_grass_rock",paving:"cobblestone_floor_01",stone:"sandstone_blocks_05"}[kind];
      const tex=new THREE.TextureLoader().load("/plaza/"+path+".webp");
      tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(repeat,repeat);
      tex.anisotropy=Math.min(4,rd.capabilities.getMaxAnisotropy());
      materialMaps.push(tex);return tex;
    }
    const canvas = document.createElement("canvas"); canvas.width = canvas.height = 256;
    const ctx = canvas.getContext("2d")!;
    const pixels = ctx.createImageData(256, 256);
    let seed = 1729;
    for (let y=0;y<256;y++) for(let x=0;x<256;x++) {
      seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
      const noise = (seed / 4294967296 - 0.5);
      const wave = Math.sin(x*Math.PI/32 + Math.sin(y*Math.PI/64)*2);
      const v=145+wave*24+noise*12;
      const i=(y*256+x)*4; pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=v; pixels.data[i+3]=255;
    }
    ctx.putImageData(pixels,0,0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS=tex.wrapT=THREE.RepeatWrapping; tex.repeat.set(repeat,repeat);
    tex.anisotropy=Math.min(4,rd.capabilities.getMaxAnisotropy());
    materialMaps.push(tex); return tex;
  }
  const stoneMap=surfaceMap("stone",2), grassMap=surfaceMap("grass",48), pavingMap=surfaceMap("paving",5), rippleMap=surfaceMap("water",3);
  // Baked studio-like sky reflection, not a live reflection of nearby geometry.
  const skyCanvas=document.createElement("canvas"); skyCanvas.width=256;skyCanvas.height=128;
  const skyCtx=skyCanvas.getContext("2d")!;
  const skyGradient=skyCtx.createLinearGradient(0,0,0,128);
  skyGradient.addColorStop(0,"#7899c0");skyGradient.addColorStop(0.48,"#e8e4d6");skyGradient.addColorStop(0.52,"#8c9189");skyGradient.addColorStop(1,"#343d43");
  skyCtx.fillStyle=skyGradient;skyCtx.fillRect(0,0,256,128);
  const skyTexture=new THREE.CanvasTexture(skyCanvas);skyTexture.mapping=THREE.EquirectangularReflectionMapping;skyTexture.encoding=THREE.sRGBEncoding;
  const pmrem=new THREE.PMREMGenerator(rd);const reflection=pmrem.fromEquirectangular(skyTexture);pmrem.dispose();skyTexture.dispose();
  scene.environment=reflection.texture;
  const M = (c: number, o?: any) => new THREE.MeshLambertMaterial(Object.assign({ color: new THREE.Color(c).convertSRGBToLinear() }, o || {}));
  const std = (c: number, o?: any) =>
    new THREE.MeshStandardMaterial(Object.assign({ color: new THREE.Color(c).convertSRGBToLinear(), roughness: 0.75, metalness: 0.05 }, o || {}));
  const glow = (c: number, i = 0.6) =>
    new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, roughness: 0.2, metalness: 0.7 });
  const add = (g: any, m: any, x: number, y: number, z: number, p?: any): any => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    (p || scene).add(o);
    return o;
  };
  function textSprite(text: string, fontPx = 64, scale = 2.2): any {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 128;
    const cx = cv.getContext("2d")!;
    cx.font = `${fontPx}px serif`;
    cx.textAlign = "center";
    cx.textBaseline = "middle";
    cx.fillText(text, 64, 64);
    const tex = new THREE.CanvasTexture(cv);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sp.scale.set(scale, scale, 1);
    return sp;
  }
  function labelSprite(text: string): any {
    const cv = document.createElement("canvas");
    cv.width = 512;
    cv.height = 128;
    const cx = cv.getContext("2d")!;
    cx.fillStyle = "rgba(15,10,40,0.78)";
    if ((cx as any).roundRect) {
      cx.beginPath();
      (cx as any).roundRect(8, 24, 496, 80, 36);
      cx.fill();
    } else {
      cx.fillRect(8, 24, 496, 80);
    }
    cx.font = "bold 44px system-ui, sans-serif";
    cx.textAlign = "center";
    cx.textBaseline = "middle";
    cx.fillStyle = "#f3efff";
    cx.fillText(text, 256, 66,458);
    const tex = new THREE.CanvasTexture(cv);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sp.scale.set(8, 2, 1);
    // Perspective labels fade before they can fill a phone viewport.
    const labelPos=new THREE.Vector3();
    sp.onBeforeRender=(_renderer:any,_scene:any,camera:any)=>{
      labelPos.setFromMatrixPosition(sp.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      const viewWidth=-2*labelPos.z*Math.tan(camera.fov*Math.PI/360)*camera.aspect;
      sp.material.opacity=clamp((viewWidth/sp.scale.x-1.55)*2,0,1);
    };
    return sp;
  }

  // Shared articulated character rig, using mobile-friendly procedural meshes.
  const personSphere = new THREE.SphereGeometry(1, 12, 10);
  const avatarOptions = { skin: [0xf2c9a0,0xd9a174,0xb77b50,0x875438,0x583526], jacket: [0x3d7fd9,0x287e72,0x8b4eb5,0xd08a39,0x344050], hair: [0x29221e,0x543923,0xb98745,0x8b432d], style: [0,1,2], shoes: [0x23303b,0xe5dfd0,0x356c83] };
  type Look = { [K in keyof typeof avatarOptions]: number };
  const lookKey = SAVE_KEY === "plaza-preview-v1" ? "avatar-preview-v1" : scopedStorageKey("pillar-avatar-look-v1");
  const defaults: Look = {skin:0,jacket:0,hair:1,style:0,shoes:0};
  let look = {...defaults};
  try { const saved=JSON.parse(localStorage.getItem(lookKey)||"{}"); for(const k of Object.keys(defaults) as (keyof Look)[]) if(Number.isInteger(saved[k]) && saved[k]>=0 && saved[k]<avatarOptions[k].length) look[k]=saved[k]; } catch {}
  function makePerson(bodyColor: number, skin = 0xf2c9a0, s = 1, custom?: Look): any {
    const grp = new THREE.Group();
    const torso = new THREE.Group(); grp.add(torso);
    const cloth = std(bodyColor, { roughness: 0.85 });
    const trim = std(0x243c50, { roughness: 0.75 });
    const flesh = std(skin, { roughness: 0.85 });
    const hair = std(custom ? avatarOptions.hair[custom.hair] : skin === 0xf2c9a0 ? 0x543923 : 0x29221e);
    const shoe = std(custom ? avatarOptions.shoes[custom.shoes] : 0x23303b);
    const white = std(0xf4f1e9), dark = std(0x222c34);
    function oval(parent:any, mat:any, x:number,y:number,z:number, sx:number,sy:number,sz:number) {
      const mesh = add(personSphere, mat,x,y,z,parent); mesh.scale.set(sx,sy,sz); return mesh;
    }
    oval(torso, cloth,0,1.29,0,0.37,0.46,0.23);
    oval(torso, trim,0,0.92,0,0.31,0.16,0.21);
    oval(torso, flesh,0,1.72,0,0.13,0.18,0.13);
    const h = new THREE.Group(); h.position.y=1.99; torso.add(h);
    oval(h,flesh,0,0,0,0.30,0.35,0.28);
    oval(h,hair,0,0.17,-0.06,0.31,0.22,0.27);
    oval(h,hair,0,0.02,-0.16,0.29,0.27,0.14);
    if(custom?.style===1) for(let i=0;i<7;i++) oval(h,hair,Math.cos(i*0.9)*0.20,0.28,Math.sin(i*0.9)*0.17,0.12,0.13,0.12);
    if(custom?.style===2) oval(h,hair,0,-0.17,-0.25,0.13,0.32,0.12);
    for(const side of [-1,1]) {
      oval(h,flesh,side*0.29,-0.02,0,0.06,0.10,0.07);
      oval(h,white,side*0.105,0.035,0.258,0.061,0.039,0.023);
      oval(h,dark,side*0.105,0.035,0.279,0.026,0.029,0.012);
      oval(h,hair,side*0.105,0.105,0.255,0.065,0.014,0.018);
    }
    oval(h,flesh,0,-0.035,0.28,0.045,0.063,0.055);
    oval(h,std(0x89564b),0,-0.14,0.249,0.075,0.015,0.015);
    add(new THREE.BoxGeometry(0.035,0.48,0.025),trim,0,1.32,0.225,torso);
    oval(torso,glow(0x8ce9ff,0.65),0.17,1.46,0.21,0.06,0.06,0.025);
    const arms:any[] = [], legs:any[] = [], knees:any[] = [];
    for(const side of [-1,1]) {
      const arm=new THREE.Group(); arm.position.set(side*0.35,1.52,0); torso.add(arm); arms.push(arm);
      arm.rotation.z=side*0.12;
      oval(arm,cloth,0,-0.19,0,0.12,0.23,0.12);
      oval(arm,trim,0,-0.42,0,0.10,0.15,0.10);
      oval(arm,flesh,0,-0.56,0,0.085,0.11,0.075);
      const leg=new THREE.Group(); leg.position.set(side*0.17,0.88,0); torso.add(leg); legs.push(leg);
      oval(leg,trim,0,-0.22,0,0.145,0.26,0.14);
      const knee=new THREE.Group(); knee.position.y=-0.43; leg.add(knee); knees.push(knee);
      oval(knee,trim,0,-0.17,0,0.11,0.22,0.11);
      oval(knee,shoe,0,-0.36,0.065,0.14,0.09,0.23);
      oval(knee,white,0,-0.415,0.065,0.14,0.035,0.23);
    }
    const blob = new THREE.Mesh(new THREE.CircleGeometry(0.54,16),new THREE.MeshBasicMaterial({color:0,transparent:true,opacity:0.25,depthWrite:false}));
    blob.rotation.x=-Math.PI/2; blob.position.y=0.03; grp.add(blob);
    grp.userData.personRig={torso,h,arms,legs,knees,blend:0};
    grp.scale.setScalar(s); return grp;
  }
  function animatePerson(g:any, phase:number, moving:boolean, dt:number) {
    const r=g.userData.personRig; if(!r) return;
    r.blend += ((moving?1:0)-r.blend)*Math.min(1,dt*9);
    const b=r.blend;
    for(let i=0;i<2;i++) {
      const wave=Math.sin(phase+i*Math.PI);
      r.legs[i].rotation.x=wave*0.48*b;
      r.knees[i].rotation.x=Math.max(0,-wave)*0.58*b;
      r.arms[i].rotation.x=-wave*0.42*b;
    }
    r.torso.position.y=Math.abs(Math.sin(phase))*0.045*b;
    r.torso.rotation.z=Math.sin(phase)*0.025*b;
    r.h.rotation.y=Math.sin(phase*0.2)*0.04;
  }

  // Ground + central plaza
  add(new THREE.CircleGeometry(170, 48), std(0xaacc88, { roughness: 0.94, metalness: 0.0, map: grassMap }), 0, 0, 0).rotation.x = -Math.PI / 2;
  add(new THREE.CylinderGeometry(15, 15, 0.3, 40), std(0xe1ceb3, { roughness: 0.65, metalness: 0.08, map: pavingMap, bumpMap: pavingMap, bumpScale: 0.035 }), 0, 0.15, 0);

  // Next Generation: architectural plaza paving and landscaped water gardens.
  const stone = std(0xd9d4c4, { roughness: 0.72, map: stoneMap, bumpMap: stoneMap, bumpScale: 0.025 });
  const bronze = std(0xa88a52, { metalness: 0.65, roughness: 0.38 });
  const water = std(0x287d90, { metalness: 0.38, roughness: 0.18, bumpMap: rippleMap, bumpScale: 0.045 });
  const garden = std(0x426b43, { roughness: 0.95 });
  for (let i = 0; i < 6; i++) {
    const a = (i + 0.5) * Math.PI / 3;
    const x = Math.sin(a) * 11, z = Math.cos(a) * 11;
    add(new THREE.CylinderGeometry(2.4, 2.5, 0.22, 32), stone, x, 0.42, z);
    add(new THREE.CylinderGeometry(2.15, 2.15, 0.05, 32), water, x, 0.55, z);
    const rim = add(new THREE.TorusGeometry(2.27, 0.12, 8, 32), bronze, x, 0.58, z);
    rim.rotation.x = Math.PI / 2;
    add(new THREE.CylinderGeometry(0.12, 0.2, 1.1, 10), bronze, x, 1.05, z);
    for (let k = 0; k < 3; k++) {
      const b = a + (k - 1) * 0.12;
      add(new THREE.SphereGeometry(0.55, 10, 8), garden, Math.sin(b)*14, 0.65, Math.cos(b)*14);
    }
  }
  // Architectural skyline: instanced structural details keep draw calls bounded.
  // Scenery only; never grants progress or changes district destinations.
  const facade = std(0xd5d8ce, { metalness: 0.12, roughness: 0.58, map: stoneMap, bumpMap: stoneMap, bumpScale: 0.025 });
  const glazing = std(0x31576b, { metalness: 0.42, roughness: 0.22 });
  const windowLight = glow(0xffd9a0, 0.12);
  const frameMaterial = std(0x43545a, { metalness: 0.55, roughness: 0.35 });
  const batches: { m: any; transforms: any[] }[] = [facade, glazing, bronze, frameMaterial, garden, windowLight].map(m => ({m, transforms: []}));
  const dummy = new THREE.Object3D();
  function architecturalBox(batch: number, x: number, y: number, z: number, w: number, h: number, d: number, angle: number, ox: number, oz: number) {
    dummy.position.set(ox + x*Math.cos(angle) + z*Math.sin(angle), y, oz - x*Math.sin(angle) + z*Math.cos(angle));
    dummy.rotation.set(0, angle, 0);
    dummy.scale.set(w,h,d);
    dummy.updateMatrix();
    batches[batch].transforms.push(dummy.matrix.clone());
  }
  for (let i = 0; i < 18; i++) {
    const a = i * Math.PI * 2 / 18;
    const x = Math.sin(a)*125, z = Math.cos(a)*125;
    const floors = 4 + (i*7 % 8), h = floors*3;
    const box = (m:number, lx:number,y:number,lz:number,w:number,hh:number,d:number) => architecturalBox(m,lx,y,lz,w,hh,d,a,x,z);
    box(0,0,0.45,0,11,0.9,10);
    box(0,0,h/2+0.9,0,7.8,h,6.8);
    for (let f=0; f<floors; f++) {
      const y=0.9+f*3;
      box(0,0,y+0.15,0,8.5,0.3,7.5);
      for (const side of [-1,1]) {
        for (let k=-2;k<=2;k++) {
          box((i+f+k+9)%5===0?5:1,k*1.4,y+1.55,side*3.43,1.12,2.25,0.08);
          box(3,k*1.4+0.67,y+1.55,side*3.55,0.12,2.5,0.24);
        }
        for(let k=-1;k<=1;k++) box(1,side*3.93,y+1.55,k*1.85,0.08,2.25,1.5);
      }
    }
    for(const side of [-1,1]) for(const end of [-1,1]) box(0,side*4,h/2+0.9,end*3.5,0.42,h,0.42);
    box(2,0,h+1.05,0,8.8,0.35,7.8);
    box(0,0,h+2.2,0,4.8,2,4.1);
    box(1,0,h+2.2,-2.08,3.8,1.5,0.1);
    box(4,0,h+1.3,2.8,6.8,0.3,1.1);
    box(4,0,h+1.3,-2.8,6.8,0.3,1.1);
    box(2,0,h+3.3,0,5.1,0.25,4.4);
  }
  const architectureGeometry = new THREE.BoxGeometry(1,1,1);
  for (const batch of batches) {
    const mesh = new THREE.InstancedMesh(architectureGeometry, batch.m, batch.transforms.length);
    batch.transforms.forEach((matrix,index)=>mesh.setMatrixAt(index,matrix));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
  }

  // Scenic elevated transit loop. No teleportation or progression changes.
  const transit = new THREE.Group(); scene.add(transit);
  const railRadius = 43, railHeight = 10;
  const railMat = std(0x52636c, {metalness:0.65, roughness:0.35});
  const trainBody = std(0xe8e7dc, {metalness:0.35, roughness:0.28});
  const trainGlass = std(0x21465c, {metalness:0.5, roughness:0.18});
  const trainLight = glow(0x75eaff, 0.8);
  const transitBox = (parent:any,x:number,y:number,z:number,w:number,h:number,d:number,m:any) => add(new THREE.BoxGeometry(w,h,d),m,x,y,z,parent);
  for(const r of [railRadius-0.65,railRadius+0.65]) {
    const rail=add(new THREE.TorusGeometry(r,0.19,8,96),railMat,0,railHeight,0,transit);
    rail.rotation.x=Math.PI/2;
  }
  for(let i=0;i<16;i++){
    const a=(i+0.5)*Math.PI/8, x=Math.sin(a)*railRadius,z=Math.cos(a)*railRadius;
    transitBox(transit,x,railHeight/2,z,0.75,railHeight,0.75,facade);
    const cross=transitBox(transit,x,railHeight-0.35,z,2.4,0.4,0.65,railMat);cross.rotation.y=a-Math.PI/2;
  }
  const trains:any[]=[];
  for(let j=0;j<2;j++){
    const train=new THREE.Group();transit.add(train);trains.push(train);
    for(let car=0;car<3;car++){
      const z=(car-1)*4.5;
      transitBox(train,0,0.95,z,1.9,1.65,4.2,trainBody);
      transitBox(train,0,1.85,z,1.65,0.2,3.8,trainBody);
      for(const side of [-1,1]){
        for(let w=0;w<3;w++)transitBox(train,side*0.96,1.2,z+(w-1)*1.2,0.035,0.75,0.95,trainGlass);
        transitBox(train,side*0.97,0.45,z,0.04,0.09,3.9,trainLight);
      }
      transitBox(train,0,0.18,z,1.3,0.3,3.7,railMat);
    }
    transitBox(train,0,1.2,6.62,1.45,0.8,0.04,trainGlass);
    transitBox(train,0,0.55,6.65,1.5,0.12,0.04,trainLight);
  }
  // Two elevated scenic station platforms; not boarding points yet.
  for(const a of [Math.PI/4,5*Math.PI/4]){
    const station=new THREE.Group();station.position.set(Math.sin(a)*(railRadius+3),railHeight,Math.cos(a)*(railRadius+3));station.rotation.y=a+Math.PI/2;transit.add(station);
    transitBox(station,0,0,0,3.8,0.4,13,facade);
    transitBox(station,0,3,0,4.2,0.25,13.5,trainGlass);
    for(const z of [-5,5])for(const x of [-1.6,1.6])transitBox(station,x,1.5,z,0.18,3,0.18,railMat);
    const sign=labelSprite("Pillar Transit");sign.position.set(0,3.65,0);station.add(sign);
  }

  // Immersive atmosphere: animated fountain droplets and architectural lighting.
  const fountainCount = 240;
  const fountainPositions = new Float32Array(fountainCount * 3);
  const fountainGeo = new THREE.BufferGeometry();
  fountainGeo.setAttribute("position", new THREE.BufferAttribute(fountainPositions, 3));
  const fountainMat = new THREE.PointsMaterial({ color: 0xbcefff, size: 0.046, transparent: true, opacity: 0.7, depthWrite: false });
  const fountainSpray = new THREE.Points(fountainGeo, fountainMat);
  fountainSpray.frustumCulled = false;
  scene.add(fountainSpray);
  const lanternMat = glow(0xffd9a0, 0.8);
  const lamps:any[]=[];
  for (let i = 0; i < 12; i++) {
    const a = (i + 0.5) * Math.PI / 6;
    const x = Math.sin(a) * 17, z = Math.cos(a) * 17;
    const lamp=new THREE.Group();lamp.position.set(x,0,z);scene.add(lamp);lamps.push(lamp);
    add(new THREE.CylinderGeometry(0.06,0.11,3.2,8),bronze,0,1.6,0,lamp);
    add(new THREE.CylinderGeometry(0.14,0.19,0.48,8),bronze,0,.24,0,lamp);
    add(new THREE.SphereGeometry(0.24, 12, 8), lanternMat,0,3.25,0,lamp);
  }
  // Central Pillar — a neon energy core that grows with the kid's real Society rank
  const mon = new THREE.Group();
  scene.add(mon);
  add(new THREE.CylinderGeometry(3.8, 4.2, 0.9, 24), std(0x1a2a40, { metalness: 0.8, roughness: 0.35 }), 0, 0.55, 0, mon);
  add(new THREE.CylinderGeometry(3.2, 3.2, 0.4, 24), glow(0x00e5ff, 0.5), 0, 1.0, 0, mon);
  const pillarCol = add(new THREE.CylinderGeometry(0.55, 0.7, 7.5, 16), std(0x203040, { metalness: 0.6, roughness: 0.3 }), 0, 4.3, 0, mon);
  const pillarOrb = add(new THREE.SphereGeometry(1.05, 24, 18), glow(0x00e5ff, 1.0), 0, 8.4, 0, mon);
  const orbCore = add(new THREE.SphereGeometry(0.55, 16, 12), glow(0xffffff, 1.5), 0, 8.4, 0, mon);
  const orbMat = pillarOrb.material as any;
  const orbLight = new THREE.PointLight(0x00e5ff, 1.4, 32, 2);
  orbLight.position.set(0, 8.5, 0);
  mon.add(orbLight);
  const shaft=std(0xf3d7ab,{map:stoneMap,roughness:0.68});
  const flutes=new THREE.InstancedMesh(new THREE.CylinderGeometry(.085,.145,6.9,8),shaft,16);
  for(let k=0;k<16;k++){
    const a=k*Math.PI/8;
    flutes.setMatrixAt(k,new THREE.Matrix4().makeTranslation(.69*Math.cos(a),4.42,.69*Math.sin(a)));
  }
  flutes.castShadow=true;mon.add(flutes);
  for(const y of [1.32,1.55,7.7,7.96])add(new THREE.CylinderGeometry(.99,1.07,.16,24),bronze,0,y,0,mon);
  for(let k=0;k<3;k++)add(new THREE.CylinderGeometry(4.35-k*.36,4.45-k*.36,.19,48),shaft,0,.36+.19*k,0,mon);
  // rotating holographic rings around the core
  const holoRings: any[] = [];
  for (let r = 0; r < 3; r++) {
    const hr = add(new THREE.TorusGeometry(1.05 + r * 0.23, 0.025, 8, 40), glow([0x00e5ff, 0x7b2fff, 0x00ff9d][r], 0.7), 0, 3 + r * 1.8, 0, mon);
    hr.rotation.x = Math.PI / 2 + r * 0.15;
    holoRings.push(hr);
  }
  const orbColors = [0x00e5ff, 0x00e5ff, 0x7b2fff, 0x00ff9d, 0xff8ad4];
  function sizeMonument() {
    const h = 7.5 + rankIdx() * 1.6;
    pillarCol.scale.y = h / 7.5;
    pillarCol.position.y = h / 2 + 0.6;
    pillarOrb.position.y = h + 1.5;
    orbCore.position.y = h + 1.5;
    orbMat.color.setHex(orbColors[rankIdx()]);
    orbMat.emissive.setHex(orbColors[rankIdx()]);
  }
  sizeMonument();
  // holographic plaza ring
  const ringMat = glow(0x00e5ff, 0.8);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(15.5, 0.15, 8, 64), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.35;
  scene.add(ring);

  /* ----- districts ----- */
  const zones: { x: number; z: number; a: number }[] = [];
  const slots: { g: any; sl: [number, number][]; meshes: any[]; windows: any[] }[] = [];
  const groundMats: any[] = [];
  const waterMats: any[] = [];
  DIST.forEach((d, i) => {
    const a = (i * Math.PI) / 3;
    const cx = Math.sin(a) * R;
    const cz = -Math.cos(a) * R;
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    scene.add(g);
    const gm = std(d.c, { map:pavingMap, roughness: 0.83, metalness: 0.02 });
    gm.color.multiplyScalar(0.62);
    groundMats.push(gm);
    const dring = add(new THREE.TorusGeometry(14.5, 0.08, 6, 48), glow(0x00e5ff, 0.4), 0, 0.24, 0, g);
    dring.rotation.x = Math.PI / 2;
    add(new THREE.CylinderGeometry(15, 15, 0.2, 32), gm, 0, 0.1, 0, g);
    const wall = M(0xfff4e0), roof = M(0xc0563a);
    if (i === 0) {
      // Chore Village: compact residential courtyards, clear central walking lane.
      const plaster = std(0xf0e3cf), timber = std(0x805b3d), slate = std(0x38545b);
      const glazing = std(0x5793a4, {metalness:0.35, roughness:0.22});
      const soil = std(0x62432e), foliage = std(0x487d42), paving = std(0xc7bca7);
      const box = (x:number,y:number,z:number,w:number,h:number,d:number,m:any) => add(new THREE.BoxGeometry(w,h,d),m,x,y,z,g);
      box(0,0.23,0,2.5,0.08,20,paving);
      box(0,0.24,1,15,0.08,1.8,paving);
      for (const [x,z] of [[-5,-4],[5,-4],[-5,5],[5,5]]) {
        box(x,0.36,z,4.6,0.32,4.6,paving);
        box(x,2.05,z,4,3.1,3.8,plaster);
        box(x,3.7,z,4.45,0.28,4.25,slate);
        box(x,4.05,z-0.6,3.5,0.48,2.6,slate);
        box(x,4.32,z-0.6,3.1,0.08,2.2,glazing);
        for(const dx of [-1.85,1.85]) box(x+dx,2.05,z+1.96,0.18,3.1,0.18,timber);
        box(x,1.45,z+1.96,0.95,1.9,0.16,timber);
        for(const dx of [-1.25,1.25]) {
          box(x+dx,2.15,z+1.96,0.94,1.18,0.15,timber);
          box(x+dx,2.15,z+2.05,0.76,1,0.06,glazing);
          box(x+dx,2.15,z+2.1,0.055,1,0.06,plaster);
          box(x+dx,1.49,z+2.1,1.1,0.16,0.36,timber);
        }
        box(x,0.45,z+2.45,1.7,0.2,1.1,paving);
      }
      for(const x of [-3.2,3.2]) {
        box(x,0.4,-0.7,1.45,0.35,2.4,timber);
        box(x,0.59,-0.7,1.25,0.08,2.2,soil);
        for(let k=0;k<5;k++) for(const dx of [-0.32,0.32]) {
          add(new THREE.SphereGeometry(0.17,6,5),foliage,x+dx,0.78,-1.55+k*0.43,g);
        }
      }
      for(const x of [-7.7,7.7]) {
        box(x,0.8,0,0.22,1.2,0.22,timber);
        add(new THREE.SphereGeometry(0.95,9,7),foliage,x,1.9,0,g);
        box(x,0.67,2,1.5,0.15,0.55,timber);
        for(const dx of [-0.55,0.55]) box(x+dx,0.4,2,0.12,0.5,0.45,slate);
      }
      const gardenLabel=labelSprite("Community gardens");
      gardenLabel.position.set(-3.2,2.1,-0.7);gardenLabel.scale.set(2.75,0.69,1);g.add(gardenLabel);
    }
    if (i === 1) {
      // Vault Mountain: layered alpine terrain and monumental savings academy.
      const rock = std(0x536575, {roughness:0.95});
      const snow = std(0xe6f2f5, {roughness:0.85});
      const stone = std(0xc5c8c5, {roughness:0.65});
      const gold = std(0xc9a34d, {metalness:0.75,roughness:0.28});
      const dark = std(0x26394a, {metalness:0.4,roughness:0.4});
      const glass = std(0x518da5, {metalness:0.45,roughness:0.22});
      const water = M(0x52b8de, {transparent:true,opacity:0.85});
      waterMats.push(water);
      const box = (x:number,y:number,z:number,w:number,h:number,d:number,m:any) => add(new THREE.BoxGeometry(w,h,d),m,x,y,z,g);
      for (const [x,z,r,h] of [[-5,-5,5,11],[0,-7,6,15],[5,-5,5,10]]) {
        const peak=add(new THREE.ConeGeometry(r,h,9),rock,x,h/2,z,g);
        peak.rotation.y=x*0.17;
        const cap=add(new THREE.ConeGeometry(r*0.27,h*0.27,9),snow,x,h*0.865,z,g);
        cap.rotation.y=peak.rotation.y;
      }
      box(0,0.55,1,8,0.7,5,stone);
      box(0,3.1,0,7,4.5,3.4,dark);
      box(0,5.5,0,8,0.35,4.2,stone);
      box(0,5.8,0,6.8,0.25,3.7,gold);
      for(const x of [-3.2,-2.35,2.35,3.2]) {
        add(new THREE.CylinderGeometry(0.23,0.32,4.4,12),stone,x,3.1,1.9,g);
        box(x,5.25,1.9,0.7,0.24,0.7,gold);
      }
      const door=add(new THREE.CylinderGeometry(1.65,1.65,0.24,40),gold,0,2.8,1.85,g);
      door.rotation.x=Math.PI/2;
      add(new THREE.TorusGeometry(1.4,0.12,10,40),dark,0,2.8,2.02,g);
      add(new THREE.TorusGeometry(0.46,0.09,8,24),gold,0,2.8,2.12,g);
      for(let k=0;k<8;k++) {
        const t=k*Math.PI/4;
        add(new THREE.SphereGeometry(0.085,8,6),dark,1.52*Math.cos(t),2.8+1.52*Math.sin(t),2.02,g);
      }
      for(const x of [-6,6]) {
        box(x,0.34,1,2.5,0.3,6,stone);
        box(x,2.9,-1,1.1,5.2,0.24,water);
        box(x,0.52,1.3,2.1,0.08,3.8,water);
        box(x,1.0,3.6,2.6,0.25,1.2,stone);
        for(const dx of [-1.15,1.15]) box(x+dx,1.5,3.6,0.1,0.75,1.2,gold);
        box(x,1.8,5.2,1.6,2.6,1.1,dark);
        box(x,2.0,5.8,1.2,1.6,0.1,glass);
      }
      for(let k=0;k<4;k++) box(0,0.23+k*0.12,5-k*0.55,3.8,0.15,0.65,stone);
      const vaultLabel=labelSprite("Savings Academy");
      vaultLabel.position.set(0,6.5,2);g.add(vaultLabel);
    }
    if (i === 2) {
      // Market Harbor: waterfront promenade and merchant architecture.
      const sea=M(0x258da9,{transparent:true,opacity:0.9});waterMats.push(sea);
      const stone=std(0xe1d8c7), timber=std(0x9b7350), metal=std(0xbfa36a,{metalness:0.65,roughness:0.32});
      const glass=std(0x367d91,{metalness:0.35,roughness:0.24}), white=std(0xf4f5ed), dark=std(0x253b48);
      const box=(x:number,y:number,z:number,w:number,h:number,d:number,m:any)=>add(new THREE.BoxGeometry(w,h,d),m,x,y,z,g);
      box(0,0.28,-5.5,16,0.1,8,sea);
      box(0,0.42,0,17,0.35,2.4,timber);
      for(let k=-8;k<=8;k++) box(k,0.61,0,0.035,0.025,2.35,dark);
      for(const x of [-5,5]) {
        box(x,0.42,-4,1.1,0.35,7,timber);
        for(const z of [-1,-4,-7]) box(x,0.85,z,0.18,1.2,0.18,metal);
        // Layered yacht hull, cabin glazing and railings.
        const hull=add(new THREE.SphereGeometry(1,16,10),white,x+1.8,0.58,-5,g);hull.scale.set(0.95,0.48,2.6);
        box(x+1.8,0.92,-5,1.45,0.22,3.5,white);
        box(x+1.8,1.32,-5.4,1.1,0.62,1.8,glass);
        box(x+1.8,1.69,-5.4,1.3,0.15,2.05,white);
        box(x+1.8,2.0,-5.4,0.06,0.55,0.06,metal);
      }
      for(const [j,x] of [-5.5,0,5.5].entries()) {
        const canopy=std([0x2c777a,0xa65d43,0x365b83][j]);
        box(x,0.38,4.2,4.6,0.25,4.2,stone);
        box(x,1.75,5.8,4,2.7,0.28,stone);
        for(const dx of [-1.85,1.85]) for(const z of [2.6,5.7]) box(x+dx,1.8,z,0.18,2.8,0.18,metal);
        box(x,3.28,4.2,4.6,0.28,3.8,canopy);
        box(x,3.48,4.2,3.9,0.12,3.1,glass);
        box(x,1.02,3.1,3.4,0.95,0.8,timber);
        box(x,1.55,3.1,3.65,0.12,0.95,stone);
        for(let k=0;k<3;k++) box(x-1+k,1.76,3.1,0.48,0.3,0.48,canopy);
        const sign=labelSprite(['Design Market','Trading Academy','Community Goods'][j]);sign.position.set(x,4.1,3.1);g.add(sign);
      }
      for(const x of [-7,-3,3,7]) {
        box(x,1.35,1.05,0.12,2.2,0.12,metal);
        box(x,2.52,1.05,0.42,0.28,0.42,std(0xffe4ad,{emissive:0xffd28a,emissiveIntensity:0.4}));
      }
    }
    if (i === 3) {
      // Studio Island: coastal creative campus, open central promenade.
      const ivory=std(0xf2e4d0), bronze=std(0xb77d48,{metalness:0.65,roughness:0.35});
      const glass=std(0x73cbd2,{transparent:true,opacity:0.38,roughness:0.2,metalness:0.15});
      const teal=std(0x276c77), sand=std(0xd7bc91), leaf=std(0x397e53);
      const sea=M(0x36b6c5,{transparent:true,opacity:0.85}); waterMats.push(sea);
      const box=(x:number,y:number,z:number,w:number,h:number,d:number,m:any)=>add(new THREE.BoxGeometry(w,h,d),m,x,y,z,g);
      box(0,0.24,0,3,0.12,20,sand);
      for(const x of [-5,5]) {
        box(x,0.45,-3,6.5,0.5,6.5,ivory);
        add(new THREE.CylinderGeometry(3,3,2.7,24,1,true),glass,x,1.95,-3,g);
        add(new THREE.SphereGeometry(3,24,12,0,Math.PI*2,0,Math.PI/2),glass,x,3.3,-3,g);
        for(let k=0;k<8;k++) {
          const t=k*Math.PI/4;
          add(new THREE.CylinderGeometry(0.09,0.12,2.7,8),bronze,x+3*Math.cos(t),1.95,-3+3*Math.sin(t),g);
          const rib=add(new THREE.TorusGeometry(3,0.045,6,32,Math.PI),bronze,x,3.3,-3,g);rib.rotation.y=t;
        }
        add(new THREE.TorusGeometry(3,0.09,8,32),bronze,x,3.3,-3,g).rotation.x=Math.PI/2;
        box(x,1.5,-3,2,1.3,0.8,teal);
        const label=labelSprite(x<0?'Art Atelier':'Invention Lab');label.position.set(x,6.7,-3);g.add(label);
        box(x,0.29,4.6,5.4,0.08,3.8,sea);
        box(x,0.45,4.6,0.9,0.22,4.1,ivory);
      }
      for(const x of [-8,8]) for(const z of [0,5]) {
        add(new THREE.CylinderGeometry(0.14,0.25,3.1,9),bronze,x,1.8,z,g);
        for(let k=0;k<6;k++) {
          const t=k*Math.PI/3;
          const frond=add(new THREE.SphereGeometry(1,10,6),leaf,x+0.8*Math.cos(t),3.4,z+0.8*Math.sin(t),g);
          frond.scale.set(1.3,0.13,0.36);frond.rotation.y=-t;
        }
      }
      for(const [x,z] of [[-3.5,7],[3.5,7]]) {
        box(x,0.55,z,1.7,0.65,1.7,ivory);
        const art=add(new THREE.TorusGeometry(0.85,0.18,12,32),bronze,x,1.85,z,g);art.rotation.set(0.35,x*0.2,0.45);
      }
      const garden=labelSprite('Sculpture Garden');garden.position.set(0,2.8,7);g.add(garden);
    }
    if (i === 4) {
      // Learning Lagoon: marine research campus with open central promenade.
      const sea=M(0x197f9e,{transparent:true,opacity:0.88}); waterMats.push(sea);
      const shell=std(0xdcebed,{metalness:0.3,roughness:0.35});
      const frame=std(0x355d72,{metalness:0.65,roughness:0.28});
      const glass=std(0x62cfe7,{transparent:true,opacity:0.24,roughness:0.2,side:THREE.DoubleSide,depthWrite:false});
      const glow=std(0x8df8ed,{emissive:0x39d7cf,emissiveIntensity:0.65});
      const sand=std(0xd6c5a2), coral=std(0xf48b79), kelp=std(0x328b79);
      const box=(x:number,y:number,z:number,w:number,h:number,d:number,m:any)=>add(new THREE.BoxGeometry(w,h,d),m,x,y,z,g);
      for(const x of [-5.6,5.6]) {
        box(x,0.28,-1,7.2,0.12,15,sea);
        box(x,0.45,-5,6.5,0.4,5.5,shell);
        add(new THREE.CylinderGeometry(2.8,2.8,2.2,24,1,true),glass,x,1.75,-5,g);
        add(new THREE.SphereGeometry(2.8,24,12,0,Math.PI*2,0,Math.PI/2),glass,x,2.85,-5,g);
        for(let k=0;k<8;k++) {
          const t=k*Math.PI/4;
          add(new THREE.CylinderGeometry(0.08,0.1,2.2,8),frame,x+2.8*Math.cos(t),1.75,-5+2.8*Math.sin(t),g);
          const rib=add(new THREE.TorusGeometry(2.8,0.05,6,24,Math.PI),frame,x,2.85,-5,g);rib.rotation.y=t;
        }
        add(new THREE.TorusGeometry(2.8,0.09,8,32),glow,x,2.85,-5,g).rotation.x=Math.PI/2;
        box(x,1.2,-5,2.1,1.1,0.7,frame);box(x,1.8,-5,1.8,0.08,0.65,glow);
        const lab=labelSprite(x<0?'Ocean Research Lab':'Discovery Observatory');lab.position.set(x,6.2,-5);g.add(lab);
        // Glass observation tunnel with repeated structural arches.
        box(x,0.55,2.1,2.8,0.25,8.4,shell);
        const tunnel=add(new THREE.CylinderGeometry(1.5,1.5,8,24,1,true,0,Math.PI),glass,x,0.72,2.1,g);tunnel.rotation.set(Math.PI/2,0,Math.PI/2);
        for(let z=-1.8;z<=6.2;z+=1.6) {
          add(new THREE.TorusGeometry(1.5,0.07,8,24,Math.PI),frame,x,0.72,z,g);
          for(const dx of [-1.4,1.4]) box(x+dx,0.76,z,0.12,0.12,0.5,glow);
        }
        for(let k=0;k<5;k++) {
          const px=x+(k%2?2.5:-2.5),z=-0.8+k*1.6;
          add(new THREE.SphereGeometry(0.48,10,6),sand,px,0.35,z,g).scale.y=0.35;
          for(let j=0;j<3;j++) {const branch=add(new THREE.CylinderGeometry(0.045,0.1,0.65+j*0.15,7),k%2?kelp:coral,px+(j-1)*0.18,0.72,z,g);branch.rotation.z=(j-1)*0.35;}
          const fish=add(new THREE.SphereGeometry(0.24,10,6),std(k%2?0xf6b65c:0x57c9db),px,1.2+(k%3)*0.25,z+0.45,g);fish.scale.set(1.5,0.7,0.55);
          const tail=add(new THREE.ConeGeometry(0.13,0.23,3),fish.material,px-0.38,fish.position.y,z+0.45,g);tail.rotation.z=-Math.PI/2;
        }
      }
      box(0,0.3,0,2.8,0.18,19,shell);
      for(const x of [-1.3,1.3]) box(x,0.42,0,0.06,0.04,18,glow);
    }
    if (i === 5) {
      add(new THREE.BoxGeometry(14, 0.8, 8), M(0xf5efe0), 0, 0.5, 0, g);
      for (let k = -3; k <= 3; k++) add(new THREE.CylinderGeometry(0.55, 0.65, 6, 12), M(0xfaf3e3), k * 1.9, 3.8, 0, g);
      add(new THREE.BoxGeometry(14, 0.8, 8), M(0xf5efe0), 0, 7.2, 0, g);
      add(new THREE.ConeGeometry(8.5, 2.4, 4), M(0xe6c65a), 0, 8.8, 0, g).rotation.y = Math.PI / 4;
    }
    // district sign post
    add(new THREE.CylinderGeometry(0.15, 0.15, 3, 6), M(0x8b5a2b), 3.8, 1.5, 11, g);
    const sign = add(new THREE.BoxGeometry(4.6, 1.6, 0.2), M(0x2a1b4e), 3.8, 3.4, 11, g);
    sign.castShadow = false;
    const lab = labelSprite(`${d.e} ${d.n}`);
    lab.scale.set(4.5,1.25,1);lab.position.set(3.8,3.4,11.16);
    g.add(lab);
    // building slots (ring around district)
    const sl: [number, number][] = [];
    for (let k = 0; k < 8; k++) {
      const t = (k / 8) * Math.PI * 2;
      sl.push([Math.cos(t) * 11, Math.sin(t) * 11]);
    }
    slots.push({ g, sl, meshes: [], windows: [] });
    zones.push({ x: cx, z: cz, a });
    // path from plaza
    const path = add(new THREE.BoxGeometry(5, 0.1, R - 30), std(0xaeb7b2, { roughness: 0.8 }), (Math.sin(a) * R) / 2, 0.08, (-Math.cos(a) * R) / 2, scene);
    path.rotation.y = -a;
  });

  // positional ambience: fountain + harbor/lagoon water, panned by camera
  sfx.startAmbience([
    { x: 0, z: 0, kind: "fountain" },
    { x: zones[2].x, z: zones[2].z, kind: "water" },
    { x: zones[4].x, z: zones[4].z, kind: "water" },
  ]);

  /* ----- People: the plaza is alive, not empty -----
   * Maya, Jay and Sam used to stand hidden inside their districts, tiny and
   * unlabeled 45+ units from spawn — kids never found them. Now they patrol
   * the paths between the central plaza and their home districts under
   * glowing beacons with name labels. Neighbors stroll the plaza so it feels
   * populated, and real crew members (other students on the family account)
   * wander here too, wearing gold rings — walk up and say hi. */
  interface Walker {
    g: any; tx: number; tz: number; speed: number; pauseT: number; bobP: number;
    mode: "patrol" | "roam"; wps: { x: number; z: number }[]; wpI: number;
    area: [number, number]; ring: any; ringMat: any; hiT: number; conversing?: boolean;
  }
  const walkers: Walker[] = [];
  function addWalker(g: any, x: number, z: number, speed: number, mode: "patrol" | "roam",
    opts?: { wps?: { x: number; z: number }[]; area?: [number, number]; ringColor?: number }): Walker {
    g.position.set(x, 0, z);
    scene.add(g);
    let ring: any = null, ringMat: any = null;
    if (opts?.ringColor !== undefined) {
      ringMat = new THREE.MeshBasicMaterial({ color: opts.ringColor, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
      ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.12, 24), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.07;
      g.add(ring);
    }
    const w: Walker = {
      g, tx: x, tz: z, speed, pauseT: Math.random() * 2, bobP: Math.random() * 6.28,
      mode, wps: opts?.wps || [], wpI: 0, area: opts?.area || [7, 26], ring, ringMat, hiT: 0,
    };
    if (w.wps.length) { w.tx = w.wps[0].x; w.tz = w.wps[0].z; }
    walkers.push(w);
    return w;
  }
  function stepWalkers(dt: number, t: number) {
    walkers.forEach((w) => {
      if (w.ring) {
        const p = 1 + Math.sin(t * 3 + w.bobP) * 0.13;
        w.ring.scale.set(p, p, 1);
        if (w.ringMat) w.ringMat.opacity = 0.42 + Math.sin(t * 3 + w.bobP) * 0.16;
      }
      if (w.conversing) {
        animatePerson(w.g, t * 7, false, dt);
        w.g.position.y = 0;
        return;
      }
      animatePerson(w.g, t * 7 + w.bobP, w.hiT <= 0 && w.pauseT <= 0 && Math.hypot(w.tx-w.g.position.x,w.tz-w.g.position.z) >= 0.7, dt);
      if (w.hiT > 0) {
        w.hiT = Math.max(0, w.hiT - dt);
        const p = 1 - w.hiT / 1.2;
        w.g.position.y = Math.sin(p * Math.PI) * 0.7;
        w.g.rotation.y += dt * 9;
        return;
      }
      const dx = w.tx - w.g.position.x, dz = w.tz - w.g.position.z;
      const d = Math.hypot(dx, dz);
      if (w.pauseT > 0) {
        w.pauseT -= dt;
        w.g.position.y = Math.sin(t * 2 + w.bobP) * 0.03;
        return;
      }
      if (d < 0.7) {
        w.g.position.y=0;
        if (w.mode === "patrol" && w.wps.length) {
          w.wpI = (w.wpI + 1) % w.wps.length;
          w.tx = w.wps[w.wpI].x; w.tz = w.wps[w.wpI].z;
          w.pauseT = 3.5;
        } else {
          const a = Math.random() * Math.PI * 2;
          const r = w.area[0] + Math.random() * (w.area[1] - w.area[0]);
          w.tx = Math.sin(a) * r; w.tz = -Math.cos(a) * r;
          w.pauseT = 1 + Math.random() * 2.5;
        }
        return;
      }
      const vx = (dx / d) * w.speed, vz = (dz / d) * w.speed;
      w.g.position.x += vx * dt;
      w.g.position.z += vz * dt;
      const tf = Math.atan2(vx, vz);
      let df = tf - w.g.rotation.y;
      df = Math.atan2(Math.sin(df), Math.cos(df));
      w.g.rotation.y += df * Math.min(1, dt * 8);
      w.g.position.y = Math.abs(Math.sin(t * 8 + w.bobP)) * 0.06;
    });
  }

  // Maya, Jay, Sam — beacons + name labels, patrolling plaza <-> home district
  const npcWalkers: Walker[] = [];
  NPCS.forEach((n, k) => {
    const grp = makePerson(n.color, 0xf2c9a0, 1.3);

    const label = labelSprite(`${n.icon} ${n.name}`);
    label.scale.set(4.5, 1.15, 1);
    label.position.set(0, 2.95, 0);
    grp.add(label);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.9, 9, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: n.color, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    beam.position.y = 4.5;
    grp.add(beam);
    const z = zones[n.district];
    const ux = z.x / R, uz = z.z / R;
    const plazaA = { x: ux * 18, z: uz * 18 };
    const gateA = { x: ux * 33, z: uz * 33 };
    const w = addWalker(grp, plazaA.x, plazaA.z, NPC_PERSONALITIES[k].speed, "patrol", { wps: [gateA, plazaA], ringColor: n.color });
    npcWalkers.push(w);
  });

  // Neighbors — the plaza crowd, so the world feels lived-in
  const citizenWalkers: Walker[] = [];
  const CITIZEN_COLORS = [0xf97316, 0x22c55e, 0xeab308, 0xec4899, 0x06b6d4, 0xa78bfa, 0xf43f5e, 0x84cc16];
  const CITIZEN_SKINS = [0xf2c9a0, 0xc68863, 0x8d5524, 0xffdbac];
  for (let ci = 0; ci < 8; ci++) {
    const grp = makePerson(CITIZEN_COLORS[ci], CITIZEN_SKINS[ci % CITIZEN_SKINS.length], 1.02 + (ci % 3) * 0.07);
    const a = (ci / 8) * Math.PI * 2;
    const w = addWalker(grp, Math.sin(a) * 14, -Math.cos(a) * 14, 1.1 + (ci % 4) * 0.2, "roam", { area: [7, 26] });
    citizenWalkers.push(w);
  }
  const CITIZEN_LINES = [
    "Neighbor: “Better than yesterday!”",
    "Neighbor: “I saved 10 Units this week!”",
    "Neighbor: “Have you faced a Doubtling today?”",
    "Neighbor: “Crew quests are better together!”",
    "Neighbor: “This plaza grows when we do.”",
  ];
  let citizenChatCd = 6;
  let activeConversation = -1;
  let plazaNight = false;
  const npcQuestionCursor = NPCS.map(() => 0);


  // Crew members — real other students on this family account, in your plaza
  interface CrewWalker { w: Walker; m: PlazaCrewMember }
  const crewWalkers: CrewWalker[] = [];
  let nearCrew = -1;
  try {
    (hooks.crewRoster() || []).slice(0, 5).forEach((m, ci) => {
      const grp = makePerson([0xffd36e, 0x7dd3fc, 0xf0abfc, 0x86efac, 0xfdba74][ci % 5], CITIZEN_SKINS[ci % CITIZEN_SKINS.length], 1.15);
      const tag = textSprite(m.avatar || "🧒", 64, 2.0);
      tag.position.set(0, 3.2, 0);
      grp.add(tag);
      const label = labelSprite(`${m.name}`);
      label.scale.set(4.5, 1.15, 1);
      label.position.set(0, 4.3, 0);
      grp.add(label);
      const a = ((ci + 1) / 6) * Math.PI * 2;
      const w = addWalker(grp, Math.sin(a) * 12, -Math.cos(a) * 12, 1.4, "roam", { area: [8, 24], ringColor: 0xffd36e });
      crewWalkers.push({ w, m });
    });
  } catch {
    /* local-only mode: no crew in-world */
  }

  function rebuild() {
    DIST.forEach((d, i) => {
      const s = slots[i];
      s.meshes.forEach((m) => s.g.remove(m));
      s.meshes = [];
      s.windows = [];
      const list = S.built[i] || [];
      for (let k = 0; k < Math.min(list.length, 8); k++) {
        const type = list[k] || 0;
        const h = new THREE.Group();
        const [x, z] = s.sl[k];
        h.position.set(x, 0, z);
        h.rotation.y = -Math.atan2(z, x);
        // three visual tiers: hut -> house -> landmark
        const W = [2.4, 3.2, 4.2][type];
        const H = [1.9, 2.9, 4.3][type];
        const wallC = [0xe8d9b0, 0xfff4e0, 0xf8f4ec][type];
        const roofC = [0x8a6a4a, 0xc0563a, 0xd4a017][type];
        add(new THREE.BoxGeometry(W, H, W), M(wallC), 0, H / 2, 0, h);
        add(new THREE.ConeGeometry(W * 0.78, 1.7, 4), M(roofC), 0, H + 0.85, 0, h).rotation.y = Math.PI / 4;
        add(new THREE.BoxGeometry(0.8, 1.2, 0.1), M(0x6a4b2a), 0, 0.6, W / 2 + 0.03, h);
        // warm windows that glow at night (more on grander builds)
        const wins = type === 2 ? [-1.1, 0, 1.1] : [-0.7, 0.7];
        wins.forEach((wx) => {
          const wm = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0 });
          const win = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), wm);
          win.position.set(wx, H * 0.62, W / 2 + 0.04);
          h.add(win);
          s.windows.push(wm);
        });
        s.g.add(h);
        s.meshes.push(h);
      }
      const dark = Math.min(S.blight[i] / 4, 1);
      groundMats[i].color.setHex(d.c).multiplyScalar(0.62).lerp(new THREE.Color(0x111122), dark * 0.8);
    });
  }

  /* ----- environment: trees, stars, moon, clouds, fireflies ----- */
  let rs = 7;
  const rnd = () => (rs = (rs * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 110; n++) {
    const a = rnd() * 6.283;
    const r = 22 + rnd() * 95;
    const x = Math.sin(a) * r;
    const z = -Math.cos(a) * r;
    if (zones.some((q) => Math.hypot(q.x - x, q.z - z) < 19)) continue;
    const th = 2 + rnd() * 4;
    add(new THREE.CylinderGeometry(0.12, 0.18, th, 6), std(0x1a2030, { metalness: 0.6, roughness: 0.4 }), x, th / 2, z);
    if (rnd() > 0.45) {
      add(new THREE.SphereGeometry(0.25 + rnd() * 0.2, 8, 6), glow([0x00e5ff, 0x7b2fff, 0x00ff9d][Math.floor(rnd() * 3)], 0.6), x, th + 0.3, z);
    } else {
      add(new THREE.SphereGeometry(1.3 + rnd(), 8, 6), std(0x0e2a1e, { roughness: 0.9 }), x, th + 0.8, z);
    }
  }
  // stars (fade in at night)
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(300 * 3);
  for (let i = 0; i < 300; i++) {
    const a = Math.random() * Math.PI * 2;
    const e = Math.random() * Math.PI * 0.45 + 0.05;
    const r = 230;
    starPos[i * 3] = Math.cos(a) * Math.cos(e) * r;
    starPos[i * 3 + 1] = Math.sin(e) * r;
    starPos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r;
  }
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0 });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);
  // moon
  const moonMat = new THREE.MeshBasicMaterial({ color: 0xf4f1de, transparent: true, opacity: 0 });
  const moon = new THREE.Mesh(new THREE.SphereGeometry(6, 16, 12), moonMat);
  moon.position.set(-90, 110, -160);
  scene.add(moon);
  // drifting clouds
  const clouds: any[] = [];
  for (let i = 0; i < 6; i++) {
    const cl = new THREE.Group();
    const cm = M(0xffffff, { transparent: true, opacity: 0.85 });
    for (let k = 0; k < 3; k++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(3 + Math.random() * 2, 10, 8), cm);
      puff.position.set(k * 3.5 - 3.5, Math.random(), Math.random() * 2);
      puff.castShadow = false;
      cl.add(puff);
    }
    cl.position.set((Math.random() - 0.5) * 240, 34 + Math.random() * 10, (Math.random() - 0.5) * 240);
    scene.add(cl);
    clouds.push({ g: cl, sp: 0.6 + Math.random() * 0.8 });
  }
  // fireflies (visible at night around the plaza)
  const flyGeo = new THREE.BufferGeometry();
  const flyPos = new Float32Array(50 * 3);
  for (let i = 0; i < 50; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 16 + Math.random() * 60;
    flyPos[i * 3] = Math.sin(a) * r;
    flyPos[i * 3 + 1] = 1 + Math.random() * 3;
    flyPos[i * 3 + 2] = -Math.cos(a) * r;
  }
  flyGeo.setAttribute("position", new THREE.BufferAttribute(flyPos, 3));
  const flyMat = new THREE.PointsMaterial({
    color: 0xaef29a, size: 0.9, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const flies = new THREE.Points(flyGeo, flyMat);
  scene.add(flies);
  // dimensional-shift particles (purple, visible during Shift)
  const pCount = 100;
  const pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount * 3; i++) pPos[i] = (Math.random() - 0.5) * 50;
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  const pMat = new THREE.PointsMaterial({
    color: 0xbb66ff, size: 0.28, transparent: true, opacity: 0, depthWrite: false,
  });
  const particles = new THREE.Points(pGeo, pMat);
  scene.add(particles);

  /* ----- player ----- */
  const P = makePerson(avatarOptions.jacket[look.jacket], avatarOptions.skin[look.skin], 1.1, look);
  P.position.set(2.1, 0.30, 13.2);
  P.rotation.y = Math.PI;
  scene.add(P);
  let yaw = 0, pitch = 0.31, dist = 9, face = 0;
  const motor=new Motor(), boom=new Boom(), roomBoom=new Boom();
  motor.heading=Math.PI;

  /* ----- input: keys + tap-to-move + orbit/zoom ----- */
  const keys: Record<string, number> = {};
  on(window, "keydown", (e: KeyboardEvent) => {
    keys[e.key.toLowerCase()] = 1;
    hideHint();
  });
  on(window, "keyup", (e: KeyboardEvent) => {
    keys[e.key.toLowerCase()] = 0;
  });
  const cv = rd.domElement;
  let oid: number | null = null;
  let last: [number, number] | null = null;
  // tap-to-move
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitP = new THREE.Vector3();
  let walkTarget: { x: number; z: number } | null = null;
  let downPos: [number, number] | null = null;
  const targetRingMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const targetRing = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.1, 24), targetRingMat);
  targetRing.rotation.x = -Math.PI / 2;
  targetRing.position.y = 0.12;
  scene.add(targetRing);
  // autopilot
  let autoPilot = false, autoTarget = -1, autoPause = 0;
  // Local-only visitor pavilion: separate scene, no progression or live coordinates.
  const pavilion = new THREE.Scene();
  pavilion.background = new THREE.Color(0x203c50);
  pavilion.add(new THREE.HemisphereLight(0xe8faff, 0x6d6253, 1.15));
  const hallLight = new THREE.DirectionalLight(0xffeed0, 1.3);
  hallLight.position.set(4, 12, 7); pavilion.add(hallLight);
  const hallStone = std(0xe5ddcd,{map:pavingMap}), hallBronze = std(0x94744a, {metalness:0.55}), glass = std(0x356b83), lightStrip = glow(0x8cecff, 0.8);
  const hallBox = (x:number,y:number,z:number,w:number,h:number,d:number,m:any) => add(new THREE.BoxGeometry(w,h,d),m,x,y,z,pavilion);
  hallBox(0,-0.18,0,22,0.36,30,hallStone);
  for(let z=-13;z<=13;z+=4) {
    hallBox(0,0.015,z,20,0.025,0.08,hallBronze);
    for(const x of [-10,10]) {
      hallBox(x,3,z,0.7,6,0.7,hallStone);
      hallBox(x,0.2,z,1.05,0.4,1.05,hallBronze);
      hallBox(x,5.8,z,1.05,0.4,1.05,hallBronze);
      hallBox(x,3,z+1.8,0.18,4.5,2.8,glass);
      hallBox(x*0.72,6.1,z,0.15,0.15,3.5,lightStrip);
    }
  }
  hallBox(0,3,-15,22,6,0.4,hallStone);
  hallBox(0,3,-14.7,8,3.4,0.2,glass);
  const artLoader=new THREE.TextureLoader();
  function mural(name:string,x:number,y:number,z:number,w:number,h:number) {
    const texture=artLoader.load('/plaza/'+name+'.webp');texture.encoding=THREE.sRGBEncoding;
    hallBox(x,y,z,w+.24,h+.24,.16,hallBronze);
    add(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:texture,toneMapped:false}),x,y,z+.1,pavilion);
  }
  mural('better-than-yesterday',0,3.05,-14.2,8,4);
  for(const side of [-1,1]){
    mural('cosmic-rocket',side*6.85,3,-14.25,4.4,3.2);
    for(let z=-12;z<=12;z+=4){
      hallBox(side*4.9,2.55,z,.24,5.1,.24,hallBronze);
      hallBox(side*4.9,4.9,z,.78,.24,.78,hallStone);
      hallBox(side*4.9,0.33,z,.88,.66,.88,hallStone);
      hallBox(side*4.9,5.25,z,.54,.35,4.1,hallBronze);
    }
  }
  for(let z=-12;z<=12;z+=4){
    const vault=add(new THREE.TorusGeometry(4.9,.115,8,32,Math.PI),hallBronze,0,5.2,z,pavilion);
    vault.scale.y=.47;
    hallBox(0,7.45,z,0.12,0.14,4.05,lightStrip);
  }
  for(const x of [-8,8]) for(const z of [-8,0,8]) {
    hallBox(x,0.55,z,2,1.1,2,hallBronze);
    hallBox(x,1.6,z,1.7,0.85,0.18,lightStrip);
  }
  // Showcase-inspired exhibition wing inside the existing visitor pavilion.
  // Static exhibits deliberately do not represent earned player achievements.
  const galleryIvory=std(0xf3e9d7), galleryGold=std(0xc4a46b,{metalness:0.65,roughness:0.3});
  const galleryGlass=std(0x9bd6e4,{transparent:true,opacity:0.22,depthWrite:false,side:THREE.DoubleSide});
  const galleryDark=std(0x25334b), galleryGlow=glow(0xffdfaa,0.55);
  for(let z=-12;z<=12;z+=4) {
    add(new THREE.TorusGeometry(10,0.11,8,40,Math.PI),galleryGold,0,6,z,pavilion);
    for(const x of [-9.6,9.6]) hallBox(x,5.9,z,0.65,0.28,0.65,galleryGold);
  }
  const canopy=add(new THREE.CylinderGeometry(10,10,28,40,1,true,0,Math.PI),galleryGlass,0,6,0,pavilion);
  canopy.rotation.set(Math.PI/2,0,Math.PI/2); canopy.castShadow=false;
  for(const x of [-4.8,4.8]) hallBox(x,0.025,0,0.09,0.025,28,galleryGold);
  const exhibitNames=['Creativity','Curiosity','Kindness','Courage','Responsibility','Growth','Community garden','Planetarium'];
  for(let j=0;j<6;j++) {
    const x=j<3?-8:8,z=[-8,0,8][j%3];
    hallBox(x,1.16,z,1.85,0.12,1.85,galleryIvory);
    const sculpture=add(new THREE.TorusKnotGeometry(0.43,0.12,48,8,2,3),j%2?galleryGold:galleryDark,x,2.15,z,pavilion);
    sculpture.rotation.set(0.3,j*0.7,0.4);
    hallBox(x,1.28,z,1.55,0.06,1.55,galleryGlow);
    const caption=labelSprite(exhibitNames[j]);caption.position.set(x,3.1,z);pavilion.add(caption);
  }
  // Give Grove: independent local exploration scene, no ledger mutations.
  const grove = new THREE.Scene();
  grove.background = new THREE.Color(0xa9d8c7);
  grove.fog = new THREE.Fog(0xa9d8c7, 18, 48);
  grove.add(new THREE.HemisphereLight(0xe9fff1,0x435c39,1.5));
  const groveSun=new THREE.DirectionalLight(0xffe8b0,2); groveSun.position.set(8,14,5);grove.add(groveSun);
  const gb=(x:number,y:number,z:number,w:number,h:number,d:number,m:any)=>add(new THREE.BoxGeometry(w,h,d),m,x,y,z,grove);
  const moss=std(0x86b770,{map:grassMap}), wood=std(0x70513a), leaf=std(0x347d51), leafLight=std(0x78a94e), paving=std(0xe7cca4,{map:pavingMap}), rail=std(0xb8a16b,{metalness:0.5}), pond=std(0x389e9b,{roughness:0.22});
  gb(0,-0.3,0,30,0.6,36,moss);gb(0,0.02,0,5,0.04,30,paving);
  for(const x of [-8,8]) for(let j=0;j<5;j++){
    const z=-13+j*6, h=6+(j%3);
    add(new THREE.CylinderGeometry(0.38,0.85,h,12),wood,x,h/2,z,grove);
    for(let k=0;k<4;k++){
      const a=k*Math.PI/2+j; const crown=add(new THREE.SphereGeometry(2.2,14,10),k%2?leaf:leafLight,x+Math.cos(a)*1.3,h+0.4,z+Math.sin(a)*1.3,grove);crown.scale.y=0.7;
    }
  }
  for(const x of [-4.5,4.5]){
    gb(x,0.12,-4,3.4,0.24,8,wood);gb(x,0.27,-4,3.1,0.08,7.7,moss);
    for(let j=0;j<8;j++){
      const z=-7.3+j*0.95;add(new THREE.SphereGeometry(0.34,10,8),j%2?leaf:leafLight,x,0.58,z,grove);
      add(new THREE.SphereGeometry(0.12,8,6),std(j%2?0xf4c56a:0xf0a9b8),x,0.9,z,grove);
    }
    gb(x,0.08,6,3.6,0.16,5,pond);
    gb(x,1.6,6,3.8,0.2,1.5,wood);
    for(const z of [5.3,6.7]) gb(x,2.05,z,3.8,0.08,0.08,rail);
    for(const dx of [-1.7,1.7]) for(const z of [5.3,6.7]) gb(x+dx,1.0,z,0.13,2.1,0.13,rail);
  }
  for(const x of [-4,4]){
    for(const dx of [-1.5,1.5]) gb(x+dx,1.5,-11,0.18,3,0.18,wood);
    gb(x,3,-11,3.5,0.25,3,leaf);gb(x,0.5,-11,2.5,0.15,0.65,wood);
  }
  // Academy: local discovery campus, independent of classroom membership or rewards.
  const academy=new THREE.Scene();
  academy.background=new THREE.Color(0xb4d9ed); academy.fog=new THREE.Fog(0xb4d9ed,25,65);
  academy.add(new THREE.HemisphereLight(0xffffff,0x52657c,1.6));
  const academySun=new THREE.DirectionalLight(0xffe9c9,2.1); academySun.position.set(9,18,8); academy.add(academySun);
  const ab=(x:number,y:number,z:number,w:number,h:number,d:number,m:any)=>add(new THREE.BoxGeometry(w,h,d),m,x,y,z,academy);
  const ivory=std(0xe5e6df), alloy=std(0x42566c,{metalness:0.65}), blueGlass=std(0x80c9e9,{transparent:true,opacity:0.35,depthWrite:false}), aqua=glow(0x46d7ff,0.8), lawn=std(0x9bc68b,{map:grassMap});
  ab(0,-0.3,0,34,0.6,38,lawn); ab(0,0.02,0,13,0.04,30,std(0xc3d5db,{map:pavingMap}));
  for(const x of [-7.8,7.8]){
    ab(x,0.15,-3,4.5,0.3,14,alloy);
    for(const z of [-9,-5,-1,3]){
      for(const dx of [-2,2]) ab(x+dx,2.2,z,0.22,4.4,0.22,alloy);
      ab(x,4.4,z,4.5,0.22,0.3,alloy);
    }
    ab(x,4.6,-3,4.8,0.18,14,blueGlass);
    ab(x,2.3,-10,4.5,4.4,0.2,blueGlass);
    for(let j=0;j<3;j++) {ab(x,0.9,-7+j*4,2.8,0.16,1.4,ivory);ab(x,1.5,-7+j*4,1.8,0.8,0.12,aqua);}
    const sign=labelSprite(x<0?'Science Laboratory':'Digital Library');sign.position.set(x,4.9,4);academy.add(sign);
  }
  ab(0,0.15,-15,10,0.3,5,alloy);
  add(new THREE.SphereGeometry(4.8,32,16,0,Math.PI*2,0,Math.PI/2),blueGlass,0,0.4,-15,academy);
  for(let j=0;j<4;j++){const ring=add(new THREE.TorusGeometry(4.8,0.065,8,48,Math.PI),alloy,0,0.4,-15,academy);ring.rotation.y=j*Math.PI/4;}
  const planet=add(new THREE.SphereGeometry(1.25,24,16),std(0x438bd4),0,2.1,-15,academy);
  const orbit=add(new THREE.TorusGeometry(1.8,0.08,8,48),aqua,0,2.1,-15,academy);orbit.rotation.x=1.15;
  for(const x of [-5.8,5.8]) for(let z=-8;z<=10;z+=6){ab(x,0.65,z,0.16,1.3,0.16,alloy);ab(x,1.32,z,0.36,0.18,0.36,aqua);}
  for(const z of [-9,-4,1,6,11]){
    for(const sign of [-1,1]){
      const x=sign*3.7;
      gb(x,2.23,z,.21,4.5,.21,wood);
      gb(x,4.45,z,.36,.35,5.15,wood);
      ab(sign*4.75,2.8,z,.16,5.6,.16,alloy);
      ab(sign*4.75,5.60,z,.24,.3,5.02,alloy);
    }
    for(let j=0;j<5;j++)gb(0,4.72,z+j*.98,8.25,.12,.23,wood);
    const glassRib=add(new THREE.TorusGeometry(4.75,.095,8,32,Math.PI),aqua,0,5.6,z,academy);
    glassRib.scale.y=.62;
  }
  const globeTexture=artLoader.load('/plaza/cosmic-rocket.webp');globeTexture.encoding=THREE.sRGBEncoding;
  planet.material.map=globeTexture;planet.material.color.setHex(0xffffff);
  for(const light of [groveSun,academySun,hallLight]){
    light.castShadow=true;light.shadow.mapSize.set(512,512);light.shadow.bias=-.00045;
    Object.assign(light.shadow.camera,{left:-17,right:17,bottom:-17,top:17,near:.4,far:50});
    light.shadow.camera.updateProjectionMatrix();
  }
  let inAcademy=false;
  let inGrove=false;
  const hallAvatar = makePerson(avatarOptions.jacket[look.jacket],avatarOptions.skin[look.skin],1.1,look); pavilion.add(hallAvatar);
  const updateScenery=landscape(THREE,scene,slots,[pavilion,grove,academy],reflection.texture,materialMaps);
  const hallCam = new THREE.PerspectiveCamera(71,1,0.1,100);
  let inside = false;
  const hallButton = document.createElement("button"); hallButton.className="pp3d-btn";
  hallButton.textContent="Enter visitor pavilion";
  hallButton.style.cssText="position:absolute;right:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 92px);z-index:8;max-width:150px;";
  wrap.appendChild(hallButton);
  const groveButton=document.createElement("button"); groveButton.className="pp3d-btn";groveButton.textContent="Visit Give Grove";groveButton.style.cssText="position:absolute;right:12px;top:54%;z-index:8;max-width:140px;";wrap.appendChild(groveButton);
  on(groveButton,"click",()=>{if(inside)return;inGrove=true;hallButton.click();if(!inside)inGrove=false;});
  const styleButton=document.createElement("button"); styleButton.className="pp3d-btn"; styleButton.textContent="Avatar studio"; styleButton.style.cssText="position:absolute;right:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 162px);z-index:9"; wrap.appendChild(styleButton);
  let closeStudio=()=>{};
  cleanups.push(()=>closeStudio());
  function releasePerson(g:any){g.traverse((o:any)=>{if(o.isMesh){if(o.geometry!==personSphere)o.geometry.dispose();o.material.dispose();}});}
  function applyLook(target:any, next:Look){releasePerson(target);target.clear();const fresh=makePerson(avatarOptions.jacket[next.jacket],avatarOptions.skin[next.skin],1.1,next);while(fresh.children.length)target.add(fresh.children[0]);target.userData.personRig=fresh.userData.personRig;}
  on(styleButton,"click",()=>{
    const dialog=document.createElement("dialog");dialog.style.cssText="width:min(92vw,380px);max-height:85vh;overflow:auto;background:#101c30;color:white;border:1px solid #8bcbd3;border-radius:18px;padding:16px";
    const heading=document.createElement("h2");heading.textContent="Character Creation Studio";dialog.appendChild(heading);
    let draft={...look};const preview=new THREE.WebGLRenderer({antialias:true,alpha:true});preview.setSize(240,180);dialog.appendChild(preview.domElement);
    const ps=new THREE.Scene();ps.add(new THREE.HemisphereLight(0xffffff,0x667788,2));const light=new THREE.DirectionalLight(0xffffff,2);light.position.set(3,5,4);ps.add(light);const pc=new THREE.PerspectiveCamera(35,240/180,0.1,30);pc.position.set(0,1.6,5.5);pc.lookAt(0,1.25,0);
    const model=makePerson(avatarOptions.jacket[draft.jacket],avatarOptions.skin[draft.skin],1,draft);ps.add(model);
    let frame=0;const tick=()=>{model.rotation.y+=0.012;preview.render(ps,pc);frame=requestAnimationFrame(tick);};
    for(const k of Object.keys(defaults) as (keyof Look)[]){const label=document.createElement("label");label.style.cssText="display:flex;justify-content:space-between;margin:8px 0";label.textContent=k;const select=document.createElement("select");select.style.cssText="background:#26384b;color:white;padding:6px";avatarOptions[k].forEach((_,i)=>{const opt=document.createElement("option");opt.value=String(i);opt.textContent=k==="style"?["Classic","Curls","Ponytail"][i]:`Option ${i+1}`;select.appendChild(opt);});select.value=String(draft[k]);select.onchange=()=>{draft[k]=Number(select.value);applyLook(model,draft);};label.appendChild(select);dialog.appendChild(label);}
    const save=document.createElement("button"),cancel=document.createElement("button");save.className=cancel.className="pp3d-btn";save.textContent="Save appearance";cancel.textContent="Cancel";dialog.append(save,cancel);wrap.appendChild(dialog);
    closeStudio=()=>{cancelAnimationFrame(frame);releasePerson(model);preview.dispose();preview.forceContextLoss();dialog.remove();closeStudio=()=>{};};
    save.onclick=()=>{look={...draft};applyLook(P,look);applyLook(hallAvatar,look);try{localStorage.setItem(lookKey,JSON.stringify(look));}catch{}closeStudio();};cancel.onclick=()=>closeStudio();dialog.oncancel=e=>{e.preventDefault();closeStudio();};dialog.showModal();tick();
  });
  const academyButton=document.createElement("button"); academyButton.className="pp3d-btn";academyButton.textContent="Visit Academy";academyButton.style.cssText="position:absolute;right:12px;top:66%;z-index:8;max-width:140px;";wrap.appendChild(academyButton);
  on(academyButton,"click",()=>{if(inside)return;inAcademy=true;hallButton.click();if(!inside)inAcademy=false;});
  // Unified travel directory. District travel uses ordinary movement and existing gates.
  const travel = document.createElement("button");
  travel.className="pp3d-btn alt"; travel.textContent="Explore worlds";
  travel.style.cssText="position:absolute;right:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 110px);z-index:8";
  wrap.appendChild(travel);
  const directory=document.createElement("div");
  directory.style.cssText="display:none;position:absolute;inset:0;z-index:25;background:#060312f5;color:white;padding:calc(14px + env(safe-area-inset-top)) 14px;touch-action:pan-y;overflow:auto;overscroll-behavior:contain";
  directory.setAttribute("role","dialog");directory.setAttribute("aria-label","Explore worlds");wrap.appendChild(directory);
  // Scenic ride uses a separate camera; the avatar and ledger never move.
  let riding=false, rideElapsed=0;
  let reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let soundVolume = 0.65, vibration = false, stepClock = 0;
  const sensory = document.createElement("button"); sensory.className="pp3d-btn alt"; sensory.textContent="Settings";
  sensory.style.cssText="position:absolute;right:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 214px);z-index:8;min-height:44px"; wrap.appendChild(sensory);
  const settings = document.createElement("dialog"); settings.style.cssText="background:#102535;color:white;border:1px solid #75a9a8;border-radius:16px;padding:20px;max-width:85vw";
  settings.innerHTML='<h3>Immersion settings</h3><label>Weather <select name="weather" style="background:#102535;padding:8px"><option value="auto">Day cycle</option><option value="clear">Clear</option><option value="cloudy">Cloudy</option><option value="rain">Light rain</option></select></label><br><label>Sound volume <input type="range" min="0" max="100" value="65" aria-label="Sound volume"></label><p><label><input type="checkbox" name="vibration"> Enable vibration</label></p><p><label><input type="checkbox" name="motion"> Reduce motion (disable scenic rides)</label></p><button class="pp3d-btn">Done</button>';
  wrap.appendChild(settings);
  const weather = settings.querySelector<HTMLSelectElement>('[name=weather]')!;
  // A single line batch follows the active camera, including the train.
  const drops = new Float32Array((compactGPU ? 440 : 900) * 6);
  const rainGeo = new THREE.BufferGeometry();
  const rainLines = new THREE.BufferAttribute(drops, 3);
  rainGeo.setAttribute("position", rainLines);
  const rainMaterial = new THREE.LineBasicMaterial({
    color: 0xbddcff, transparent: true, depthWrite: false,
  });
  const rain = new THREE.LineSegments(rainGeo, rainMaterial);
  rain.frustumCulled = false;
  scene.add(rain);
  const cloud = new THREE.Color(0x52697e);
  let rainIntensity = 0, cloudIntensity = 0;
  function updateWeather(dt: number, day: number) {
    const target = weather.value === "rain" ? 1 : weather.value === "clear" || weather.value === "cloudy" ? 0 :
      Math.max(0, 1 - Math.abs(day - 0.42) * 14);
    const elapsed = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0;
    const blend = -Math.expm1(-elapsed / 2);
    rainIntensity += (target - rainIntensity) * blend;
    const intensity = rainIntensity;
    cloudIntensity += ((weather.value === "cloudy" ? 0.65 : target) - cloudIntensity) * blend;
    rain.visible = intensity > 0.01 && !reducedMotion;
    sun.intensity *= 1 - cloudIntensity * 0.62;
    bgColor.lerp(cloud, cloudIntensity * 0.8);
    scene.fog.color.copy(bgColor);
    scene.fog.far = 200 - 110 * intensity;
    if (!rain.visible) return;
    const eye = riding ? rideCam.position : cam.position;
    rainMaterial.opacity = intensity * 0.45;
    for (let i = 0; i < drops.length; i += 6) {
      if (drops[i+1] <= 0 || Math.abs(drops[i]-eye.x) > 15 || Math.abs(drops[i+2]-eye.z) > 15) {
        drops[i] = eye.x + Math.random()*30 - 15;
        drops[i+1] = drops[i+1] === 0 ? Math.random()*(eye.y+10) : eye.y+10;
        drops[i+2] = eye.z + Math.random()*30 - 15;
      }
      drops[i] += dt * 1.5;
      drops[i+1] -= dt * 16;
      drops[i+3] = drops[i] + 0.04;
      drops[i+4] = drops[i+1] - 0.43;
      drops[i+5] = drops[i+2];
    }
    rainLines.needsUpdate = true;
  }
  const volumeInput=settings.querySelector<HTMLInputElement>('input[type=range]')!;
  const vibrationInput=settings.querySelector<HTMLInputElement>('[name=vibration]')!;
  const motionInput=settings.querySelector<HTMLInputElement>('[name=motion]')!; motionInput.checked=reducedMotion;
  const applySensory=()=>{soundVolume=Number(volumeInput.value)/100;vibration=vibrationInput.checked;reducedMotion=motionInput.checked;sfx.settings(soundVolume,vibration);};
  on(sensory,"click",()=>{resetStick();walkTarget=null;autoPilot=false;sfx.unlock();settings.showModal();});
  on(settings,"input",applySensory); on(settings.querySelector("button")!,"click",()=>settings.close());
  on(document,"visibilitychange",()=>sfx.settings(soundVolume,vibration));
  function sensoryStep(dt:number,moving:boolean,rail=false){if(!moving||document.hidden||settings.open){stepClock=0;return;}stepClock+=dt;if(stepClock>(rail?0.55:0.38)){stepClock=0;if(rail)sfx.rail();else sfx.step();}}

  const rideCam=new THREE.PerspectiveCamera(65,1,0.1,300);
  const rideBar=document.createElement("div");rideBar.className="ride";rideBar.style.cssText="display:none;position:absolute;inset:0;z-index:30;pointer-events:auto;background:transparent";
  const rideStatus=document.createElement("p");rideStatus.style.cssText="position:absolute;top:12px;left:50%;transform:translateX(-50%);background:#102535;color:white;padding:12px;border-radius:12px;white-space:nowrap";
  const exitRide=document.createElement("button");exitRide.className="pp3d-btn";exitRide.textContent="End scenic ride";exitRide.style.cssText="position:absolute;bottom:24px;left:50%;transform:translateX(-50%);min-height:44px";
  rideBar.append(rideStatus,exitRide);wrap.appendChild(rideBar);
  function stopRide(){riding=false;rideBar.style.display="none";wrap.classList.remove("riding");resetStick();walkTarget=null;travel.focus();}
  on(exitRide,"click",stopRide);
  function startRide(){if(reducedMotion){say("Scenic rides are disabled in reduced motion settings.");return;}if(inside||shiftActive||liveOn||$("pp3d-modal").style.display==="flex")return;resetStick();walkTarget=null;autoPilot=false;rideElapsed=0;riding=true;rideBar.style.display="block";wrap.classList.add("riding");exitRide.focus();}
  const closeDirectory=()=>{directory.style.display="none";travel.focus();};
  on(travel,"click",()=>{
    if(inside||shiftActive||liveOn||$("pp3d-modal").style.display==="flex"){say("Finish your current activity before traveling.");return;}
    directory.replaceChildren();
    const content=document.createElement("div");content.style.cssText="max-width:440px;margin:auto;display:grid;gap:8px;padding-bottom:56px";directory.appendChild(content);
    const title=document.createElement("h2");title.textContent="PillarPath · Explore worlds";title.style.cssText="font-size:20px;color:white";content.appendChild(title);
    const item=(name:string,action:()=>void)=>{const b=document.createElement("button");b.className="pp3d-btn alt";b.style.cssText="min-height:44px;text-align:left";b.textContent=name;content.appendChild(b);b.addEventListener("click",action);};
    item("Close directory",closeDirectory);
    if(api.visitWorkshops)item("Reading Garden · Practice workshops",()=>{closeDirectory();api.visitWorkshops?.()});
    item("Educational adventures · Practice missions",()=>{
      content.replaceChildren();
      const heading=document.createElement("h2");heading.textContent="Adventure journal · Practice only";content.appendChild(heading);
      const note=document.createElement("p");note.textContent="Explore decisions without earning Units or unlocking worlds.";content.appendChild(note);
      item("Back to worlds",()=>travel.click());
      adventures.forEach(a=>item(a.world+(a.district!==undefined&&!isOpen(a.district)?" · Locked":" · Challenge"),()=>{
        if(a.district!==undefined&&!isOpen(a.district)){say(DIST[a.district].gate||"Destination locked");return;}
        content.replaceChildren();
        const q=document.createElement("h2");q.textContent=a.world;content.appendChild(q);
        const prompt=document.createElement("p");prompt.textContent=a.question;content.appendChild(prompt);
        const feedback=document.createElement("p");feedback.setAttribute("role","status");
        a.choices.forEach((choice,i)=>item(choice,()=>{feedback.textContent=i===a.correct?"Well done! "+a.explanation:"Try again. Think about the question.";}));
        content.appendChild(feedback);
        item("Return to adventure journal",()=>{travel.click();const b=Array.from(directory.querySelectorAll("button")).find(x=>x.textContent?.startsWith("Educational adventures"));b?.click();});
        item("Close and explore",closeDirectory);
      }));
    });
    // Guided life-skills rehearsal: intentionally local, with no ledger or unlock writes.
    item("Everyday life · Guided practice",()=>{
      const lessons = [
        {name:"Make your bed",steps:["Straighten the sheet","Arrange the pillow","Fold the blanket"],tip:"Ask your grown-up which part you can do at home."},
        {name:"Care for a plant",steps:["Check the soil","Choose a little water if dry","Put the watering can away"],tip:"Ask before watering a real plant."},
        {name:"Plan a shopping trip",steps:["List what you need","Compare pretend prices","Keep some pretend savings"],tip:"Plan a real shopping list with a grown-up."}
      ];
      const showLessons=()=>{
        content.replaceChildren();
        const h=document.createElement("h2");h.textContent="Everyday life · Practice";content.appendChild(h);
        const p=document.createElement("p");p.textContent="Try a routine, then practice it in real life with your grown-up. No Units are earned here.";content.appendChild(p);
        item("Back to worlds",()=>travel.click());
        lessons.forEach(lesson=>item(lesson.name,()=>{
          let step=0;
          const render=()=>{
            content.replaceChildren();
            const heading=document.createElement("h2");heading.textContent=lesson.name;content.appendChild(heading);
            const status=document.createElement("p");status.setAttribute("role","status");
            status.textContent=step===lesson.steps.length?"Practice complete. "+lesson.tip:"Step "+(step+1)+" of "+lesson.steps.length;content.appendChild(status);
            if(step<lesson.steps.length)item(lesson.steps[step],()=>{step++;render();});
            item("Choose another routine",showLessons);
            item("Return to exploration",closeDirectory);
            (content.querySelector("button") as HTMLButtonElement)?.focus();
          };render();
        }));
        (content.querySelector("button") as HTMLButtonElement)?.focus();
      };showLessons();
    });
    item("Pillar Transit · Scenic city ride",()=>{closeDirectory();startRide();});
    for(const i of [0,1,3,2,4]){
      item(DIST[i].n+(isOpen(i)?" · Walk there":" · Locked"),()=>{
        if(!isOpen(i)){closeDirectory();say(DIST[i].gate||"Destination locked");return;}
        if(inside||shiftActive||liveOn||$("pp3d-modal").style.display==="flex"){closeDirectory();return;}
        closeDirectory();autoPilot=false;resetStick();
        const z=zones[i];walkTarget={x:z.x,z:z.z};drawPanel();drawHud();say("Walking to "+DIST[i].n);
      });
    }
    item("Showcase Gallery · Visitor pavilion",()=>{closeDirectory();hallButton.click();});
    item("Give Grove",()=>{closeDirectory();groveButton.click();});
    item("Academy of Tomorrow",()=>{closeDirectory();academyButton.click();});
    item("Return to Pillar Plaza center",()=>{closeDirectory();autoPilot=false;resetStick();walkTarget={x:0,z:0};drawPanel();drawHud();});
    resetStick();walkTarget=null;autoPilot=false;directory.style.display="block";
    (content.querySelector("button") as HTMLButtonElement)?.focus();
  });
  // Keep the directory as the sole entry control; the pavilion button becomes an exit.
  hallButton.style.display="none";groveButton.style.display="none";academyButton.style.display="none";
  // Local educational exhibits: no ledger, rank or reward mutations.
  const exhibitLessons = [
    'Imagine a new use for an everyday object. What would you invent?',
    'Choose something you do not understand yet. What question could you ask?',
    'Think of a small action that could make someone feel included.',
    'Think of a safe challenge you could try even if you feel nervous.',
    'Choose one promise you can keep today. How will you remember it?',
    'Name one skill you have improved through practice.',
    'A garden has six baskets of food. Two families need one basket each and a third needs four. How could you share all six according to need?',
    'Gravity pulls a planet toward its star while the planet moves forward. Trace a curved orbit with your finger. Which way would the planet travel if gravity vanished?'
  ];
  const exhibitButton=document.createElement('button');
  exhibitButton.className='pp3d-btn';
  exhibitButton.style.cssText='display:none;position:absolute;left:50%;transform:translateX(-50%);top:18%;z-index:8;min-height:44px;max-width:85%';
  wrap.appendChild(exhibitButton);
  const lessonPanel=document.createElement('section');
  lessonPanel.setAttribute('role','dialog');lessonPanel.setAttribute('aria-label','Exhibit reflection');
  lessonPanel.style.cssText='display:none;position:absolute;inset:12% 8% auto;z-index:10;background:#102535;color:white;padding:18px;border:1px solid #c9a96b;border-radius:16px;max-height:65%;overflow:auto';
  const lessonTitle=document.createElement('h2'),lessonText=document.createElement('p'),lessonClose=document.createElement('button');
  lessonClose.className='pp3d-btn';lessonClose.textContent='Continue exploring';lessonClose.style.cssText='margin-top:16px;min-height:44px';
  lessonPanel.append(lessonTitle,lessonText,lessonClose);wrap.appendChild(lessonPanel);
  let nearbyExhibit=-1;
  on(exhibitButton,'click',()=>{if(!inside||nearbyExhibit<0)return;resetStick();walkTarget=null;lessonTitle.textContent=exhibitNames[nearbyExhibit];lessonText.textContent=exhibitLessons[nearbyExhibit];lessonPanel.style.display='block';lessonClose.focus();});
  on(lessonClose,'click',()=>{lessonPanel.style.display='none';exhibitButton.focus();});
  let savedView = {yaw:0,pitch:0,dist:13};
  let lastInteriorTransition = -Infinity;
  on(hallButton,"click",()=>{
    const now = performance.now();
    if (now - lastInteriorTransition < 450) return;
    if(!inside && (shiftActive || liveOn || $("pp3d-modal").style.display === "flex")) {say("Finish your current activity or turn off Live before visiting.");return;}
    lastInteriorTransition = now;
    lessonPanel.style.display='none';exhibitButton.style.display='none';nearbyExhibit=-1;
    motor.stop();inside=!inside; walkTarget=null; autoPilot=false; resetStick();
    if(inside){if(inAcademy)academy.add(hallAvatar);else if(inGrove)grove.add(hallAvatar);else pavilion.add(hallAvatar);academyButton.style.display="none";groveButton.style.display="none";savedView={yaw,pitch,dist};yaw=roomBoom.yaw=0;pitch=roomBoom.pitch=0.3;dist=roomBoom.radius=6;hallAvatar.position.set(0,0,10);hallCam.position.set(0,5,14);panel.style.visibility="hidden";hud.style.visibility="hidden";}
    else {inAcademy=false;academyButton.style.display="";inGrove=false;groveButton.style.display="";pavilion.add(hallAvatar);({yaw,pitch,dist}=savedView);panel.style.visibility="";hud.style.visibility="";drawPanel();drawHud();}
    rd.shadowMap.needsUpdate=true;
    hallButton.textContent=inside?"Exit to Pillar Plaza":"Enter visitor pavilion";
    hallButton.style.display=inside?"":"none";travel.style.display=inside?"none":"";groveButton.style.display="none";academyButton.style.display="none";
    if (inside) hallButton.focus({preventScroll:true});
    else travel.focus({preventScroll:true});
    if (!reducedMotion && typeof wrap.animate === "function") {
      wrap.animate([{opacity:0.55},{opacity:1}], {duration:320,easing:"ease-out"});
    }
  });
  // Doubtlings — King's Emotion Codex as living wisps. Naming a feeling makes it smaller.
  interface Wisp { emo: Emotion; g: any; core: any; halo: any; tx: number; tz: number; whisperCd: number; facedCd: number }
  const wisps: Wisp[] = [];
  let nearWisp = -1;
  function wispColor(w: Wisp) { return new THREE.Color(w.emo.color).getHex(); }
  function spawnWisps() {
    const pool = [...EMOTIONS].sort(() => Math.random() - 0.5);
    for (let i = 0; i < 3; i++) {
      const emo = pool[i % pool.length];
      const g = new THREE.Group();
      const col = new THREE.Color(emo.color).getHex();
      const core = add(new THREE.SphereGeometry(0.5, 14, 10), glow(col, 1.2), 0, 1.6, 0, g);
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(0.95, 14, 10),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      halo.position.y = 1.6;
      g.add(halo);
      const a = Math.random() * Math.PI * 2, r = 25 + Math.random() * 20;
      g.position.set(Math.sin(a) * r, 0, -Math.cos(a) * r);
      scene.add(g);
      wisps.push({ emo, g, core, halo, tx: g.position.x, tz: g.position.z, whisperCd: 6 + Math.random() * 12, facedCd: 0 });
    }
  }
  // supply caches (salvaged from the 2D city's treasure chests)
  interface Cache { x: number; z: number; g: any; open: boolean; timer: number }
  const caches: Cache[] = [];
  function placeCache(c: Cache) {
    for (let tries = 0; tries < 24; tries++) {
      const a = Math.random() * Math.PI * 2;
      const r = 22 + Math.random() * 20;
      const x = Math.sin(a) * r, z = -Math.cos(a) * r;
      if (zones.some((q) => Math.hypot(q.x - x, q.z - z) < 18)) continue;
      c.x = x; c.z = z;
      c.g.position.set(x, 0, z);
      return;
    }
    c.g.position.set(20, 0, 20);
    c.x = 20; c.z = 20;
  }
  function spawnCaches() {
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      add(new THREE.BoxGeometry(1.2, 0.9, 1.2), std(0x152030, { metalness: 0.6, roughness: 0.35 }), 0, 0.45, 0, g);
      add(new THREE.BoxGeometry(1.3, 0.18, 1.3), glow(0xff8ad4, 0.7), 0, 0.95, 0, g);
      add(new THREE.BoxGeometry(0.5, 0.7, 0.08), glow(0xffd36e, 0.6), 0, 0.45, 0.62, g);
      scene.add(g);
      const c: Cache = { x: 0, z: 0, g, open: false, timer: 0 };
      placeCache(c);
      caches.push(c);
    }
  }
  let stickX = 0, stickZ = 0, stickId: number | null = null;
  const stick = document.createElement("div");
  stick.className = "pp3d-stick";
  stick.setAttribute("aria-label", "Touch movement joystick");
  stick.innerHTML = "<i></i>";
  wrap.appendChild(stick);
  const knob = stick.firstElementChild as HTMLElement;
  const resetStick = () => { stickId = null; stickX = stickZ = 0; knob.style.transform = ""; };
  const moveStick = (e: PointerEvent) => {
    if (e.pointerId !== stickId) return;
    const r = stick.getBoundingClientRect();
    const x = e.clientX - r.left - r.width / 2, z = e.clientY - r.top - r.height / 2;
    const scale = Math.max(34, Math.hypot(x,z));
    stickX = x / scale; stickZ = z / scale;
    knob.style.transform = `translate(${stickX * 34}px,${stickZ * 34}px)`;
  };
  on(stick, "pointerdown", (e: PointerEvent) => {
    if (stickId !== null) return;
    stickId = e.pointerId; stick.setPointerCapture(e.pointerId);
    sfx.unlock(); hideHint(); moveStick(e);
  });
  on(stick, "pointermove", moveStick);
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) on(stick, event, (e: PointerEvent) => { if (e.pointerId === stickId) resetStick(); });
  on(window, "blur", () => { resetStick(); Object.keys(keys).forEach(k => keys[k] = 0); });
  let hintHidden = false;
  const hideHint = () => {
    if (hintHidden) return;
    hintHidden = true;
    const h = $("pp3d-movehint");
    if (h) h.style.opacity = "0";
  };
  on(cv, "pointerdown", (e: PointerEvent) => {
    sfx.unlock();
    hideHint();
    cv.setPointerCapture(e.pointerId);
    if (pinch.size) { oid=null; downPos=null; last=null; return; }
    oid = e.pointerId;
    last = [e.clientX, e.clientY];
    downPos = [e.clientX, e.clientY];
  });
  on(cv, "pointermove", (e: PointerEvent) => {
    if (e.pointerId === oid && last && pinch.size < 2) {
      if (downPos) {
        if (Math.hypot(e.clientX-downPos[0], e.clientY-downPos[1]) < 8) return;
        downPos=null;
      }
      yaw -= clamp(e.clientX-last[0],-65,65)*0.004;
      pitch = clamp(pitch + clamp(e.clientY-last[1],-65,65)*0.003,0.08,0.91);
      last = [e.clientX, e.clientY];
    }
  });
  const oend = (e: PointerEvent) => {
    if (e.pointerId === oid) {
      if (e.type === "pointerup" && pinch.size < 2 && downPos && Math.hypot(e.clientX - downPos[0], e.clientY - downPos[1]) < 10 && !autoPilot) {
        // a short tap (not a drag): walk to the tapped ground point
        const rect = cv.getBoundingClientRect();
        (ndc as any).x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        (ndc as any).y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(ndc as any, inside ? hallCam : cam);
        if (raycaster.ray.intersectPlane(groundPlane, hitP)) {
          const r = Math.hypot(hitP.x, hitP.z);
          const cl = r > 145 ? 145 / r : 1;
          walkTarget = { x: hitP.x * cl, z: hitP.z * cl };
          targetRing.position.set(walkTarget.x,0.35,walkTarget.z);
          targetRingMat.opacity = 0.9;
          sfx.click();
        }
      }
      oid = null;
      last = null;
      downPos = null;
    }
  };
  on(cv, "pointerup", oend);
  on(cv, "pointercancel", oend);
  // pinch zoom
  const pinch = new Map<number, [number, number]>();
  let pinchDist = 0;
  on(cv, "pointerdown", (e: PointerEvent) => {
    pinch.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch.size === 2) {
      downPos = null;
      const [a, b] = [...pinch.values()];
      pinchDist = Math.hypot(a[0] - b[0], a[1] - b[1]);
    }
  });
  on(cv, "pointermove", (e: PointerEvent) => {
    if (!pinch.has(e.pointerId)) return;
    pinch.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch.size === 2) {
      const [a, b] = [...pinch.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      dist = Math.max(4, Math.min(inside ? 8 : 16, dist - (d - pinchDist) * 0.05));
      pinchDist = d;
    }
  });
  const pinchEnd = (e: PointerEvent) => pinch.delete(e.pointerId);
  on(cv, "pointerup", pinchEnd);
  on(cv, "pointercancel", pinchEnd);
  on(cv, "lostpointercapture", pinchEnd);
  on(cv, "lostpointercapture", oend);
  const interrupt = () => {
    resetStick(); pinch.clear(); oid=null; downPos=null; last=null;
    motor.stop(); walkTarget=null; autoPilot=false;
    for (const k of Object.keys(keys)) keys[k]=0;
  };
  on(window,"blur",interrupt);
  on(document,"visibilitychange",interrupt);
  on(cv, "wheel", (e: WheelEvent) => {
    dist = Math.max(4, Math.min(inside ? 8 : 16, dist + e.deltaY * 0.01));
  }, { passive: true });

  // tilt-to-look (phones with a gyroscope; auto-enables on first reading)
  let tiltOn = false, tiltHas = false, tiltYaw = 0, tiltPitch = 0, tiltYawSm = 0, tiltPitchSm = 0;
  on(window, "deviceorientation", (e: DeviceOrientationEvent) => {
    if (e.gamma == null || e.beta == null) return;
    if (!tiltHas) {
      tiltHas = true;
      // Tilt remains opt-in to prevent involuntary camera movement.
      drawPanel();
    }
    if (!tiltOn) return;
    const g = Math.max(-45, Math.min(45, e.gamma));
    const b = Math.max(0, Math.min(90, e.beta));
    tiltYaw = ((-g * Math.PI) / 180) * 0.9;
    tiltPitch = (((45 - b) * Math.PI) / 180) * 0.5;
  });

  /* ----- UI ----- */
  const bar = (v: number, c: string) =>
    `<span class="pp3d-bar"><i style="width:${Math.min(v, 10) * 10}%;background:${c}"></i></span>`;
  function drawHud() {
    sizeMonument();
    syncFamily();
    const p = Math.max(0, prosp());
    const tier = [...TIERS].reverse().find((t) => p >= t[0])![1];
    hud.innerHTML =
      `<span class="pp3d-chip">${SAVE_KEY === "plaza-preview-v1" ? "Practice · No Units" : "🪙 " + api.getBalance() + " Units"}</span>` +
      `<span class="pp3d-chip">🏙️ ${p} · ${tier}</span>` +
      `<span class="pp3d-chip">🎖️ ${api.getRank()}</span>` +
      `<span class="pp3d-chip">Trust${bar(S.trust, "#4ade80")} Courage${bar(S.courage, "#fb923c")}</span>` +
      `<span class="pp3d-chip">💜 ${S.family}</span>` +
      (shiftActive
        ? `<span class="pp3d-chip" style="border-color:#9b4dff;background:rgba(106,27,154,.8)">🌀 ${Math.ceil(shiftTimer)}s</span>`
        : "") +
      (S.daily && !S.daily.done ? `<span class="pp3d-chip" style="border-color:#ffaa00">🎯 ${S.daily.progress}/${S.daily.need}</span>` : "") +
      (S.daily && S.daily.done ? `<span class="pp3d-chip" style="border-color:#00ff9d">✅ Daily done</span>` : "") +
      (autoPilot ? `<span class="pp3d-chip" style="border-color:#00ff9d;background:rgba(0,170,102,.5)">🟢 AUTO</span>` : "") +
      (liveOn ? `<span class="pp3d-chip" style="border-color:#4ade80;background:rgba(0,140,70,.45)">🟢 LIVE${livePeers.size ? ` · ${livePeers.size} here` : ""}</span>` : "");
    if (lastTier && lastTier !== tier) {
      const order = TIERS.map((x) => x[1]);
      if (order.indexOf(tier) > order.indexOf(lastTier)) {
        pushNews("🏙️", `${tier} reached!`, "Your plaza grows with you. Better than yesterday.");
        hooks.serverEvent("🏙️", `${tier} reached!`, "The plaza grows with real effort.");
        say(`🏙️ ${tier}! The whole plaza celebrates.`);
        sfx.reward();
        sfx.buzz([40, 40, 40, 40, 120]);
      }
    }
    lastTier = tier;
    if (DIST.every((_, i) => isOpen(i))) showAch("allOpen");
  }
  let near = -1;
  let nearNpc = -1;
  let nearCache = -1;
  // The button panel lives behind one ☰ Menu button (King's call,
  // 2026-10-08): the world stays clean; only contextual actions
  // (quest / build / talk / cache / Doubtling) are always visible.
  let panelOpen = false;
  let lastTier = "";
  let msgT = 0;
  function say(t: string) {
    msgBox.textContent = t;
    msgBox.style.display = "block";
    window.clearTimeout(msgT);
    msgT = window.setTimeout(() => {
      msgBox.style.display = "none";
    }, 2800);
  }
  function drawPanel() {
    const b: string[] = [];
    if (near >= 0 && isOpen(near)) {
      b.push(`<button class="pp3d-btn" onclick="__pp3d.quest(${near})">${DIST[near].e} Take quest</button>`);
      b.push(`<button class="pp3d-btn" onclick="__pp3d.chooseBuild(${near})">🏗️ Build${S.freeBuild > 0 ? " (FREE!)" : ""}</button>`);
      if (!shiftActive && S.courage >= SHIFT_COST)
        b.push(`<button class="pp3d-btn" style="background:linear-gradient(135deg,#9b4dff,#6a1b9a)" onclick="__pp3d.doShift(${near})">🌀 Shift</button>`);
    }
    if (nearNpc >= 0)
      b.push(`<button class="pp3d-btn" onclick="__pp3d.talkNpc(${nearNpc})">💬 Talk to ${NPCS[nearNpc].name}</button>`);
    if (nearCrew >= 0 && crewWalkers[nearCrew])
      b.push(`<button class="pp3d-btn" onclick="__pp3d.hiCrew(${nearCrew})">👋 Say hi to ${crewWalkers[nearCrew].m.name}</button>`);
    if (nearCache >= 0) b.push(`<button class="pp3d-btn" onclick="__pp3d.openCache(${nearCache})">🎁 Open supply cache</button>`);
    if (nearWisp >= 0) b.push(`<button class="pp3d-btn" onclick="__pp3d.faceWisp(${nearWisp})">\u{1F32B}\uFE0F Face the Doubtling</button>`);
    if (panelOpen) {
      const unread = S.news.length - S.newsSeen;
      b.push(`<button class="pp3d-btn alt" onclick="__pp3d.post()">📰 The Pillar Post${unread > 0 ? ` <b style="color:#ff5252">●${unread}</b>` : ""}</button>`);
      b.push(`<button class="pp3d-btn alt" onclick="__pp3d.codex()">📖 Codex</button>`);
      b.push(`<button class="pp3d-btn alt" onclick="__pp3d.crew()">👥 Crew</button>`);
      b.push(`<button class="pp3d-btn alt" onclick="__pp3d.toggleLive()">${liveOn ? "🟢 Live ON" : "🔴 Go Live"}</button>`);
      if (liveOn) {
        b.push(`<button class="pp3d-btn alt" onclick="__pp3d.emote('wave')">👋 Wave</button>`);
        b.push(`<button class="pp3d-btn alt" onclick="__pp3d.emote('great')">🌟 Great job!</button>`);
        b.push(`<button class="pp3d-btn alt" onclick="__pp3d.emote('follow')">📍 Follow me!</button>`);
        b.push(`<button class="pp3d-btn alt" onclick="__pp3d.emote('help')">🆘 Help me!</button>`);
      }
      b.push(`<button class="pp3d-btn alt" onclick="__pp3d.toggleAuto()">${autoPilot ? "🟢 Auto ON" : "⚪ Autopilot"}</button>`);
      b.push(`<button class="pp3d-btn alt" onclick="__pp3d.realLife()">🌟 Real-life progress</button>`);
      b.push(`<button class="pp3d-btn alt" onclick="__pp3d.mute()">${S.muted ? "🔇 Muted" : "🔊 Sound"}</button>`);
      b.push(`<button class="pp3d-btn alt" onclick="__pp3d.help()">❓ Guide</button>`);
      if (tiltHas) b.push(`<button class="pp3d-btn alt" onclick="__pp3d.tilt()">📱 Tilt: ${tiltOn ? "on" : "off"}</button>`);
    }
    const unreadDot = !panelOpen && S.news.length - S.newsSeen > 0 ? ` <b style="color:#ff5252">●</b>` : "";
    b.push(`<button class="pp3d-btn pp3d-menubtn" onclick="__pp3d.togglePanel()">${panelOpen ? "✖ Close" : "☰ Menu"}${unreadDot}</button>`);
    panel.innerHTML = b.join("");
  }
  function modal(html: string) {
    // Opening any full-screen view tucks the menu away behind it.
    if (panelOpen) {
      panelOpen = false;
      drawPanel();
    }
    $("pp3d-mbox").innerHTML = html;
    $("pp3d-modal").style.display = "flex";
  }

  function runTutorial() {
    if (S.tutorial >= 5) return;
    const steps = [
      { t: "Welcome to Pillar Plaza", d: "Tap the ground or use the joystick to walk. Drag to turn the camera. Choose Explore worlds for destinations, practice missions and a scenic ride." },
      { t: "Explore eight worlds", d: "Walk to a district and take a quest. Good choices grow Trust and heal blight. Maya, Jay and Sam patrol the paths under glowing beacons — and your crew can join your plaza to help!" },
      { t: "Real life powers the plaza", d: "Real chores and saving open Vault Mountain and Market Harbor — and grow Family Bond 💜, which unlocks Pillar powers like free builds." },
      { t: "Name the Doubtlings \u{1F32B}\uFE0F", d: "Glowing wisps drift through the plaza — Doubt, Impulse, Loneliness and their kin. Walk up to one, hear its whisper, then face it with the truth. Naming a feeling makes it smaller. +1 Courage each time." },
      { t: "Tilt, sound and Shift 🌀", d: "Tilt your phone to look around, and listen — water and birds come from their direction. With Courage, Shift into a parallel district for bigger rewards and bigger risk." },
    ];
    const s = steps[S.tutorial];
    modal(
      `<h3>${s.t}</h3><p>${s.d}</p>` +
        `<div style="text-align:center;margin:14px 0">` +
        steps.map((_, k) => `<span class="pp3d-tutdot${k === S.tutorial ? " on" : ""}"></span>`).join("") +
        `</div>` +
        `<button class="pp3d-btn" onclick="__pp3d.nextTut()">${S.tutorial < 4 ? "Next" : "Start exploring!"}</button>`,
    );
  }
  const closeM = () => {
    $("pp3d-modal").style.display = "none";
  };

  /* ----- Live mode state (Go Live with your approved crew) -----
   * Presence syncs through the server every ~2s, and the server only ever
   * returns family, approved friends, and approved classmates. Peer
   * characters glide between heartbeats so motion looks real-time. */
  interface LivePeer {
    childId: number; name: string; avatar: string; kind: string;
    g: any; tx: number; tz: number; tface: number; hiT: number; conversing?: boolean; lastActionAt: number;
  }
  let liveOn = false;
  let liveSyncT = 0;
  let pendingAction = "";
  let selfWaveT = 0;
  let lastTeamUpAt = -100;
  const livePeers = new Map<number, LivePeer>();
  function liveAvailable(): boolean {
    try { return hooks.liveEnabled() !== null; } catch { return false; }
  }
  function removeLivePeer(id: number) {
    const p = livePeers.get(id);
    if (p) { scene.remove(p.g); livePeers.delete(id); }
  }
  function applyLivePeers(peers: PlazaLivePeer[]) {
    const seen = new Set<number>();
    peers.forEach((pp) => {
      seen.add(pp.childId);
      let lp = livePeers.get(pp.childId);
      if (!lp) {
        const grp = makePerson(pp.kind === "family" ? 0xffd36e : pp.kind === "friend" ? 0x38bdf8 : 0x4ade80, 0xf2c9a0, 1.15);
        const tag = textSprite(pp.avatar || "🧒", 64, 2.0);
        tag.position.set(0, 3.2, 0);
        grp.add(tag);
        const label = labelSprite(pp.name);
        label.scale.set(4.5, 1.15, 1);
        label.position.set(0, 4.3, 0);
        grp.add(label);
        grp.position.set(pp.x, 0, pp.z);
        scene.add(grp);
        lp = { childId: pp.childId, name: pp.name, avatar: pp.avatar, kind: pp.kind, g: grp, tx: pp.x, tz: pp.z, tface: pp.face, hiT: 0, lastActionAt: 0 };
        livePeers.set(pp.childId, lp);
        sfx.buzz([30, 40, 30]);
        say(`🟢 ${pp.name} is in your plaza!`);
        floatText(`🟢 ${pp.name}`, "#4ade80");
      }
      lp.tx = pp.x; lp.tz = pp.z; lp.tface = pp.face;
      if (pp.action && pp.actionAt > lp.lastActionAt) {
        lp.lastActionAt = pp.actionAt;
        if (pp.action === "wave") lp.hiT = 1.2;
        const phrases: Record<string, string> = {
          wave: "👋 waves at you!",
          great: "🌟 “Great job!”",
          follow: "📍 “Follow me!”",
          help: "🆘 “Help me with this quest!”",
        };
        if (phrases[pp.action]) say(`${pp.avatar || "🧒"} ${pp.name} ${phrases[pp.action]}`);
      }
    });
    [...livePeers.keys()].forEach((id) => {
      if (!seen.has(id)) {
        say(`👋 ${livePeers.get(id)?.name || "A friend"} left the plaza.`);
        removeLivePeer(id);
      }
    });
    drawHud();
  }
  function stepLivePeers(dt: number, t: number) {
    livePeers.forEach((lp) => {
      animatePerson(lp.g, t * 8 + lp.childId, lp.hiT <= 0 && Math.hypot(lp.tx-lp.g.position.x,lp.tz-lp.g.position.z)>0.05, dt);
      if (lp.hiT > 0) {
        lp.hiT = Math.max(0, lp.hiT - dt);
        const p = 1 - lp.hiT / 1.2;
        lp.g.position.y = Math.sin(p * Math.PI) * 0.7;
        lp.g.rotation.y += dt * 9;
        return;
      }
      const dx = lp.tx - lp.g.position.x, dz = lp.tz - lp.g.position.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.05) {
        const sp = Math.min(7, d * 2.2);
        const step = Math.min(d, sp * dt);
        lp.g.position.x += (dx / d) * step;
        lp.g.position.z += (dz / d) * step;
        const tf = Math.atan2(dx, dz);
        let df = tf - lp.g.rotation.y;
        df = Math.atan2(Math.sin(df), Math.cos(df));
        lp.g.rotation.y += df * Math.min(1, dt * 8);
        lp.g.position.y = Math.abs(Math.sin(t * 8 + lp.childId)) * 0.06;
      } else {
        lp.g.position.y = Math.sin(t * 2 + lp.childId) * 0.03;
      }
    });
    if (selfWaveT > 0) {
      selfWaveT = Math.max(0, selfWaveT - dt);
      const p = 1 - selfWaveT / 1.2;
      P.position.y = Math.sin(p * Math.PI) * 0.7;
      if (selfWaveT === 0) P.position.y = 0;
    }
  }
  async function liveSyncNow() {
    try {
      const r = await hooks.liveSync({ x: P.position.x, z: P.position.z, face, action: pendingAction, live: liveOn });
      pendingAction = "";
      if (!r) return;
      if (!r.liveEnabled) {
        if (liveOn) {
          liveOn = false;
          [...livePeers.keys()].forEach(removeLivePeer);
          say("🔴 Live was turned off by your grown-up.");
          drawPanel();
          drawHud();
        }
        return;
      }
      if (liveOn) applyLivePeers(r.peers);
    } catch {
      /* connection blip: keep playing, next heartbeat retries */
    }
  }


  window.__pp3d = {
    quest(i: number) {
      sfx.click();
      sfx.buzz(15);
      const parallel = shiftActive && shiftDistrict === i;
      const q = parallel ? DIST[i].pq : DIST[i].qs[Math.floor(Math.random() * DIST[i].qs.length)];
      const o: [string, number][] = [[q.g, 1], [q.b, 0]];
      if (Math.random() < 0.5) o.reverse();
      modal(
        `<h3>${DIST[i].e} ${DIST[i].n}${parallel ? " 🌀 Parallel" : ""}</h3><p>${q.t}</p>` +
          o.map(([t, g]) => `<button class="pp3d-btn" onclick="__pp3d.ans(${i},${g})">${t}</button>`).join("") +
          `<button class="pp3d-btn alt" onclick="__pp3d.close()">Not now</button>`,
      );
    },
    async ans(i: number, g: number, npc?: number) {
      if (typeof npc === "number" && NPCS[npc]) { S.npcMem[NPCS[npc].name] = g ? "good" : "bad"; }
      const parallel = shiftActive && shiftDistrict === i;
      S.courage++;
      if (g) {
        S.trust++;
        S.blight[i] = Math.max(0, S.blight[i] - 1);
        sfx.good();
        sfx.buzz([25, 40, 25, 40, 80]);
        let extra = "";
        {
          const rw = parallel ? 8 : 5;
          const ok = await api.earn(rw, `Pillar Plaza good deed${parallel ? " (parallel)" : ""}`, { key: "good-deed", limit: 3 });
          if (ok) {
            extra = `<p>✨ +${rw} real Units for a good deed.</p>`;
            sfx.reward();
            sfx.buzz([25, 40, 25, 40, 120]);
            floatText(`+${rw} Units`, "#00ff9d");
          } else {
            extra = `<p>🌙 Today's good-deed rewards are already claimed — come back tomorrow!</p>`;
          }
        }
        modal(
          `<h3>Trust grows 🌱</h3><p>Good choice${parallel ? " — parallel bonus" : ""}. The district brightens.</p>${extra}` +
            `<button class="pp3d-btn" onclick="__pp3d.close()">Continue</button>`,
        );
        showAch("firstQuest");
        crewHelpTick();
        dailyTick("quests");
        if (S.trust >= 5) showAch("trust5");
        if (S.blight[i] === 0) showAch("blightFree");
      } else {
        S.blight[i] = Math.min(4, S.blight[i] + (parallel ? 2 : 1));
        sfx.bad();
        sfx.buzz(150);
        modal(
          `<h3>Blight spreads 🥀</h3><p>The district dims a little${parallel ? " — the parallel realm is riskier" : ""}. Take another quest to heal it.</p>` +
            `<button class="pp3d-btn" onclick="__pp3d.close()">Continue</button>`,
        );
      }
      save();
      rebuild();
      drawHud();
    },
    chooseBuild(i: number) {
      sfx.click();
      const id = DIST_IDS[i];
      if ((S.built[i] || []).length >= 8) {
        sfx.locked();
        return say("This district is full!");
      }
      modal(
        `<h3>🏗️ Build in ${DIST[i].n}</h3><p>Choose a structure.${S.freeBuild > 0 ? " 💜 You have a FREE build!" : ""}</p>` +
          STRUCTURES[id].map(
            (s, t) =>
              `<button class="pp3d-btn" onclick="__pp3d.build(${i},${t})">${s.icon} ${s.name} — ${S.freeBuild > 0 ? "FREE" : `${s.cost} Units`} <span style="opacity:.7">(+${s.prosperity})</span></button>`,
          ).join("") +
          `<button class="pp3d-btn alt" onclick="__pp3d.close()">Cancel</button>`,
      );
    },
    build(i: number, t: number) {
      const def = STRUCTURES[DIST_IDS[i]][t];
      if (!def) return;
      if ((S.built[i] || []).length >= 8) {
        sfx.locked();
        return say("This district is full!");
      }
      const cost = S.freeBuild > 0 ? 0 : def.cost;
      if (cost > 0 && !api.spend(cost, `Built ${def.name} in ${DIST[i].n} (3D plaza)`)) {
        sfx.locked();
        return say(`Need ${def.cost} Units to build. Earn them through chores and good decisions!`);
      }
      if (cost === 0 && S.freeBuild > 0) S.freeBuild--;
      S.built[i].push(t);
      sfx.build();
      sfx.buzz([40, 60, 90]);
      save();
      rebuild();
      drawHud();
      drawPanel();
      say(cost === 0 ? "💜 Pillar power used: free build! ✨" : `${def.icon} ${def.name} rises! Prosperity grows ✨`);
      floatText(cost === 0 ? "FREE Build!" : "Built!", "#00e5ff");
      pushNews(def.icon, `${def.name} rises in ${DIST[i].n}`, `Prosperity +${def.prosperity}.`);
      showAch("firstBuild");
      dailyTick("builds");
      if (S.built[i].length >= 8) showAch("fullDistrict");
    },
    talkNpc(k: number) {
      const npc = NPCS[k];
      const walker = npcWalkers[k];
      if (!npc || !walker || Math.hypot(P.position.x - walker.g.position.x, P.position.z - walker.g.position.z) >= 5.5) return;
      activeConversation = k;
      const personality = NPC_PERSONALITIES[k];
      sfx.click();
      sfx.buzz(15);
      dailyTick("talks");
      floatText(`${npc.icon} ${npc.name}!`, "#7b2fff");
      const q = npc.qs[npcQuestionCursor[k]++ % npc.qs.length];
      const mem = S.npcMem[npc.name];
      const memLine = mem && NPC_MEMORY[npc.name]
        ? `<p style="opacity:.8"><i>${NPC_MEMORY[npc.name][mem]}</i></p>`
        : "";
      const o: [string, number][] = [[q.g, 1], [q.b, 0]];
      if (Math.random() < 0.5) o.reverse();
      modal(
        `<h3>${npc.icon} ${npc.name}</h3><p><strong>${personality.role}</strong></p><p>${plazaNight ? personality.night : personality.day}</p>` + memLine + `<p>${q.t}</p>` +
          o.map(([t, g]) => `<button class="pp3d-btn" onclick="__pp3d.ans(${npc.district},${g},${k})">${t}</button>`).join("") +
          `<button class="pp3d-btn alt" onclick="__pp3d.close()">Bye!</button>`,
      );
    },
    async openCache(ci: number) {
      const c = caches[ci];
      if (!c || c.open) return;
      c.open = true; c.g.visible = false; c.timer = 120;
      const roll = Math.random();
      sfx.reward();
      sfx.buzz([30, 50, 90]);
      if (roll < 0.45) {
        const rw = 2 + Math.floor(Math.random() * 3);
        const ok = await api.earn(rw, "Pillar Plaza supply cache", { key: "cache", limit: 3 });
        if (ok) {
          floatText(`+${rw} Units`, "#00ff9d");
          say(`🎁 Cache opened! +${rw} real Units.`);
          pushNews("🎁", "Supply cache found!", `+${rw} Units discovered in the plaza.`);
        } else {
          say("🎁 The cache is empty — today's cache rewards are already claimed.");
        }
      } else if (roll < 0.75) {
        S.courage++;
        floatText("+1 Courage", "#ffaa00");
        say("🎁 Cache opened! +1 Courage.");
      } else {
        const q = WISDOM[Math.floor(Math.random() * WISDOM.length)];
        floatText("💎 Wisdom", "#e879f9");
        modal(`<h3>🎁 Ancient wisdom</h3><p><i>"${q}"</i></p><button class="pp3d-btn alt" onclick="__pp3d.close()">Pocket it</button>`);
      }
      save();
      drawHud();
      drawPanel();
    },
    faceWisp(k: number) {
      const w = wisps[k];
      if (!w || w.facedCd > 0) return;
      sfx.click();
      sfx.buzz(15);
      modal(
        `<h3>\u{1F32B}\uFE0F ${w.emo.icon} ${w.emo.name} <span style="opacity:.55;font-size:12px">· ${w.emo.family}</span></h3>` +
          `<p><i>"${w.emo.whisper}"</i></p>` +
          `<p>But the truth is: <b>${w.emo.truth}</b></p>` +
          `<button class="pp3d-btn" onclick="__pp3d.faceTruth(${k})">\u{1F49B} Believe the truth</button>` +
          `<button class="pp3d-btn alt" onclick="__pp3d.close()">Walk away</button>`,
      );
    },
    faceTruth(k: number) {
      const w = wisps[k];
      if (!w) return;
      const faced = w.emo;
      S.doubts[faced.id] = (S.doubts[faced.id] || 0) + 1;
      S.courage++;
      w.facedCd = 60;
      w.whisperCd = 20;
      const rest = EMOTIONS.filter((e) => e.id !== faced.id);
      const ne = rest[Math.floor(Math.random() * rest.length)];
      w.emo = ne;
      const col = new THREE.Color(ne.color).getHex();
      (w.core.material as any).color.setHex(col);
      (w.core.material as any).emissive.setHex(col);
      (w.halo.material as any).color.setHex(col);
      closeM();
      sfx.good();
      sfx.buzz([40, 40, 120]);
      floatText(`${faced.icon} Faced!`, "#ffd36e");
      say(`\u{1F49B} You named it: ${faced.name}. Feelings get smaller when you name them. +1 Courage.`);
      crewHelpTick();
      dailyTick("face");
      showAch("doubt1");
      save();
      drawHud();
      drawPanel();
    },
    codex() {
      sfx.click();
      const discovered = EMOTIONS.filter((e) => (S.doubts[e.id] || 0) > 0).length;
      modal(
        `<h3>📖 Emotion Codex</h3>` +
          `<p style="opacity:.8">${discovered} of ${EMOTIONS.length} named. Every feeling has a name — naming it makes it smaller.</p>` +
          EMOTIONS.map((e) => {
            const n = S.doubts[e.id] || 0;
            return n > 0
              ? `<div class="pp3d-stat"><span style="color:${e.color}">${e.icon} <b>${e.name}</b></span> <span style="opacity:.55">· ${e.family} · faced ${n}×</span><br><span style="font-size:12px;opacity:.75"><i>"${e.whisper}"</i> → ${e.truth}</span></div>`
              : `<div class="pp3d-stat" style="opacity:.45">\u{1F32B}\uFE0F <b>???</b> <span style="opacity:.6">· a Doubtling drifts in the plaza...</span></div>`;
          }).join("") +
          `<button class="pp3d-btn alt" onclick="__pp3d.close()">Close</button>`,
      );
    },
    hiCrew(k: number) {
      const cw = crewWalkers[k];
      if (!cw) return;
      sfx.click();
      sfx.buzz([30, 40, 30]);
      cw.w.hiT = 1.2;
      dailyTick("talks");
      floatText("👋", "#ffd36e");
      const m = cw.m;
      modal(
        `<h3>${m.avatar || "🧒"} ${m.name}</h3>` +
          (m.latest
            ? `<p>Latest from their plaza: ${m.latest.icon} <b>${m.latest.headline}</b></p>`
            : `<p>${m.name} is exploring the plaza too.</p>`) +
          `<p>💪 ${m.helps} Crew Quest helps this week. Every good deed and faced Doubtling you do counts for the whole crew — open 👥 Crew to see the shared quest.</p>` +
          `<button class="pp3d-btn" onclick="__pp3d.crew()">👥 Open Crew Quest</button>` +
          `<button class="pp3d-btn alt" onclick="__pp3d.close()">Bye!</button>`,
      );
    },
    togglePanel() {
      panelOpen = !panelOpen;
      sfx.click();
      drawPanel();
    },
    toggleLive() {
      sfx.click();
      if (!liveAvailable()) {
        return say("🔴 Live needs your family account connection — ask your grown-up to open the plaza from their app.");
      }
      if (hooks.liveEnabled() === false) {
        return say("🔴 Your grown-up has Live turned off for now.");
      }
      liveOn = !liveOn;
      panelOpen = false;
      sfx.buzz(liveOn ? [40, 40, 90] : [60]);
      if (liveOn) {
        say("🟢 You're LIVE! Family and approved friends can see you in the plaza.");
        liveSyncT = 99; // sync immediately
      } else {
        [...livePeers.keys()].forEach(removeLivePeer);
        void hooks.liveSync({ x: P.position.x, z: P.position.z, face, action: "", live: false }).catch(() => null);
        say("🔴 Live off. You're solo in the plaza.");
      }
      drawPanel();
      drawHud();
    },
    emote(a: string) {
      if (!liveOn) return;
      pendingAction = a;
      if (a === "wave") selfWaveT = 1.2;
      const mine: Record<string, string> = {
        wave: "👋 You wave!",
        great: "🌟 You say: “Great job!”",
        follow: "📍 You say: “Follow me!”",
        help: "🆘 You say: “Help me with this quest!”",
      };
      if (mine[a]) say(mine[a]);
      sfx.click();
      sfx.buzz(20);
      panelOpen = false;
      drawPanel();
      void liveSyncNow();
    },
    async crew() {
      sfx.click();
      modal(`<h3>👥 Plaza Crew</h3><p>Finding your crew…</p>`);
      let st: PlazaCrewState | null = null;
      try { st = await hooks.crewState(); } catch { st = null; }
      const bar = (n: number, goal: number) =>
        `<div class="pp3d-track"><i style="width:${Math.min(100, (n / Math.max(1, goal)) * 100)}%"></i></div>`;
      if (st) {
        const me = st.members.find((m) => m.id === st.you);
        const done = st.totalHelps >= st.goal;
        modal(
          `<h3>👥 Plaza Crew — Weekly Quest</h3>` +
            `<p>Other students in your family share this plaza. Every good deed and faced Doubtling is a <b>help</b> — together you need <b>${st.goal} helps</b> this week. Finish together, and <b>everyone</b> claims +${20} Units.</p>` +
            `<div class="pp3d-stat">💪 Crew progress: <b>${st.totalHelps} / ${st.goal}</b>${bar(st.totalHelps, st.goal)}</div>` +
            st.members.map((m) =>
              `<div class="pp3d-stat">${m.avatar || "🧒"} <b>${m.name}</b>${m.id === st.you ? " (you)" : ""} — ${m.helps} helps${m.hasPlaza ? " · 🏙️ in the plaza" : ""}${m.claimed ? " · ✅ claimed" : ""}${m.latest ? `<br><span style="opacity:.7">${m.latest.icon} ${m.latest.headline}</span>` : ""}</div>`,
            ).join("") +
            (done
              ? me?.claimed
                ? `<p>✅ You claimed your Crew Quest reward. New quest Monday!</p>`
                : `<button class="pp3d-btn" onclick="__pp3d.crewClaim()">🎉 Claim +20 Units</button>`
              : `<p>${st.goal - st.totalHelps} more helps to go — your crew is counting on you!</p>`) +
            `<p style="opacity:.65;font-size:12px">Classroom crews are next: classmates from your teacher's class will stroll your plaza too. No strangers, ever — crews are family and classroom only.</p>` +
            `<button class="pp3d-btn alt" onclick="__pp3d.close()">Close</button>`,
        );
      } else {
        const goal = 8;
        const done = S.crewHelps >= goal;
        modal(
          `<h3>👥 Plaza Crew — Weekly Quest</h3>` +
            `<p>Every good deed and faced Doubtling is a <b>help</b>. Reach <b>${goal} helps</b> this week to earn +20 Units. When your family account is connected, your helps pool with your brothers, sisters and classmates — and they stroll right here in your plaza.</p>` +
            `<div class="pp3d-stat">💪 Your helps this week: <b>${S.crewHelps} / ${goal}</b>${bar(S.crewHelps, goal)}</div>` +
            (done
              ? S.crewClaimed
                ? `<p>✅ Reward claimed. New quest Monday!</p>`
                : `<button class="pp3d-btn" onclick="__pp3d.crewClaim()">🎉 Claim +20 Units</button>`
              : `<p>${goal - S.crewHelps} more helps to go. You’ve got this!</p>`) +
            `<button class="pp3d-btn alt" onclick="__pp3d.close()">Close</button>`,
        );
      }
    },
    async crewClaim() {
      let st: PlazaCrewState | null = null;
      try { st = await hooks.crewState(); } catch { st = null; }
      if (st) {
        const r = await hooks.crewClaim();
        if (r.ok && r.amount) {
          S.crewClaimed = true;
          save();
          closeM();
          sfx.reward();
          sfx.buzz([40, 40, 40, 40, 150]);
          floatText(`+${r.amount} Units`, "#ffd36e");
          pushNews("👥", "Crew Quest complete!", `Your crew finished the weekly quest together — +${r.amount} Units.`);
          hooks.serverEvent("👥", "Crew Quest complete!", `The crew finished the weekly quest together — +${r.amount} Units.`);
          say("👥 Crew Quest complete! Teamwork pays — literally.");
          drawHud();
          return;
        }
        say(r.reason === "claimed" ? "✅ Already claimed — new quest Monday!" : "💪 The crew hasn't reached the goal yet.");
        return;
      }
      // local-only mode
      if (S.crewWeek !== crewWeekKeyClient()) { S.crewWeek = crewWeekKeyClient(); S.crewHelps = 0; S.crewClaimed = false; }
      if (S.crewClaimed) return say("✅ Already claimed — new quest Monday!");
      if (S.crewHelps < 8) return say("💪 Not yet — more helps needed!");
      const ok = await api.earn(20, "Pillar Plaza Crew Quest reward");
      if (ok) {
        S.crewClaimed = true;
        save();
        closeM();
        sfx.reward();
        sfx.buzz([40, 40, 40, 40, 150]);
        floatText("+20 Units", "#ffd36e");
        pushNews("👥", "Crew Quest complete!", "Weekly quest finished — +20 Units.");
        say("👥 Crew Quest complete! +20 Units.");
        drawHud();
      }
    },
    useCleanse() {
      if (!S.powerCleanse) return;
      S.powerCleanse = false;
      S.blight = [0, 0, 0, 0, 0, 0];
      closeM();
      save(); rebuild(); drawHud(); drawPanel();
      sfx.good();
      sfx.buzz([60, 60, 120]);
      floatText("Blight Cleansed!", "#4ade80");
      say("\u{1F6E1}\uFE0F Blight Cleansing! Every district shines again.");
      pushNews("\u{1F6E1}\uFE0F", "Blight Cleansing!", "A Family Bond power washed every district clean.");
    },
    useAscend() {
      if (!S.powerAscend) return;
      S.powerAscend = false;
      S.blight = [0, 0, 0, 0, 0, 0];
      S.trust += 3;
      S.courage += 3;
      closeM();
      save(); rebuild(); drawHud(); drawPanel();
      sfx.ach();
      sfx.buzz([60, 60, 60, 60, 200]);
      floatText("\u{1F31F} ASCENDANT!", "#ffd36e");
      say("\u{1F31F} Pillar Ascendant! +3 Trust, +3 Courage, blight gone.");
      pushNews("\u{1F31F}", "Pillar Ascendant!", "+3 Trust, +3 Courage — the plaza glows gold.");
    },
    mute() {
      S.muted = !S.muted;
      sfx.setMuted(S.muted);
      save();
      drawPanel();
      say(S.muted ? "🔇 Sound and vibration off." : "🔊 Sound on.");
    },
    help() {
      sfx.click();
      modal(
        `<h3>❓ Plaza Guide</h3>` +
          `<div class="pp3d-stat">☰ <b>Menu:</b> the ☰ Menu button at the bottom opens everything — the Pillar Post, Codex, Crew, Live, Autopilot and settings — so the plaza itself stays clean. Buttons like Take quest and Build appear on their own when you walk up to something.</div>` +
          `<div class="pp3d-stat">🚶 <b>Move:</b> tap the ground to walk, or WASD / arrow keys. Drag to look, pinch or wheel to zoom.</div>` +
          `<div class="pp3d-stat">🏙️ <b>Districts:</b> take quests, build structures with real Units. Good choices heal blight.</div>` +
          `<div class="pp3d-stat">\u{1F32B}\uFE0F <b>Doubtlings:</b> face glowing wisps with the truth (+1 Courage). Open the 📖 Codex.</div>` +
          `<div class="pp3d-stat">🎁 <b>Caches:</b> open supply caches for Units, Courage, or wisdom.</div>` +
          `<div class="pp3d-stat">🌀 <b>Shift:</b> 1 Courage for 45s in a parallel district — bigger rewards, bigger risk.</div>` +
          `<div class="pp3d-stat">💜 <b>Family Bond:</b> grows from real chores + saving. Powers at 15 / 30 / 50.</div>` +
          `<div class="pp3d-stat">🎯 <b>Daily:</b> one challenge a day pays +15 real Units.</div>` +
          `<div class="pp3d-stat">💬 <b>People:</b> Maya, Jay and Sam patrol the paths under glowing beacons — walk up to talk. Neighbors stroll the plaza too.</div>` +
          `<div class="pp3d-stat">👥 <b>Crew:</b> other students on your family account join your plaza (gold rings) and share a weekly Crew Quest — every good deed and faced Doubtling is a help for the whole crew. Finish together, everyone earns +20 Units.</div>` +
          `<div class="pp3d-stat">🟢 <b>Live:</b> open ☰ Menu and tap 🔴 Go Live to be in the plaza together, in real time. Only family, parent-approved friends, and approved classmates can ever see you — nobody else. Talk with 👋 waves and preset phrases; helping side by side counts double.</div>` +
          `<div class="pp3d-stat">🔑 <b>Kid pass:</b> playing on your own tablet? Tap 🔑 Kid pass and enter the pass a grown-up makes for you on their dashboard (Plaza friends &amp; Live) — your crew, cloud saves and Live friends connect on this device too.</div>` +
          `<button class="pp3d-btn" onclick="__pp3d.replayTut()">▶️ Replay tutorial</button>` +
          `<button class="pp3d-btn alt" onclick="__pp3d.close()">Close</button>`,
      );
    },
    replayTut() {
      S.tutorial = 0;
      save();
      closeM();
      setTimeout(runTutorial, 300);
    },
    post() {
      sfx.click();
      S.newsSeen = S.news.length;
      save();
      drawHud();
      modal(
        `<h3>📰 The Pillar Post</h3>` +
          (S.news.length
            ? S.news.map((x) => `<div class="pp3d-stat">${x.icon} <b>${x.headline}</b><br><span style="font-weight:400;opacity:.75">${x.detail}</span></div>`).join("")
            : `<p>Nothing yet. Go build something worth reporting!</p>`) +
          `<button class="pp3d-btn alt" onclick="__pp3d.close()">Close</button>`,
      );
    },
    doShift(i: number) {
      if (shiftActive || S.courage < SHIFT_COST) return;
      S.courage -= SHIFT_COST;
      shiftActive = true;
      shiftTimer = SHIFT_DUR;
      shiftDistrict = i;
      dimfx.classList.add("on");
      pMat.opacity = 0.65;
      sfx.shift();
      sfx.buzz([50, 50, 50, 50, 100]);
      showAch("shift1");
      dailyTick("shifts");
      pushNews("🌀", "Dimensional Shift!", `Entered the parallel ${DIST[i].n} for ${SHIFT_DUR} seconds.`);
      say(`🌀 Entered parallel ${DIST[i].n}! Higher rewards, higher risk.`);
      save();
      drawHud();
      drawPanel();
    },
    nextTut() {
      S.tutorial++;
      save();
      closeM();
      if (S.tutorial < 5) runTutorial();
    },
    toggleAuto() {
      autoPilot = !autoPilot;
      sfx.click();
      if (autoPilot) {
        walkTarget = null;
        let best = -1, bestD = 1e9;
        zones.forEach((z, i) => {
          if (!isOpen(i)) return;
          const d = Math.hypot(P.position.x - z.x, P.position.z - z.z);
          if (d < bestD) { bestD = d; best = i; }
        });
        autoTarget = best >= 0 ? best : 0;
        autoPause = 0;
        say("🟢 Autopilot on — walking to " + DIST[autoTarget].n);
      } else {
        say("Autopilot off.");
      }
      drawPanel();
      drawHud();
    },
    realLife() {
      sfx.click();
      const chores = api.getChores();
      const saved = api.getSaved();
      modal(
        `<h3>🌟 Real life powers the plaza</h3>` +
          `<p>Vault Mountain and Market Harbor open through real effort — confirmed by your grown-up in the app.</p>` +
          `<div class="pp3d-stat">🍽️ Chores done: ${chores} / 3<div class="pp3d-track"><i style="width:${Math.min(100, (chores / 3) * 100)}%"></i></div></div>` +
          `<div class="pp3d-stat">🐷 Units saved: ${saved} / 50<div class="pp3d-track"><i style="width:${Math.min(100, (saved / 50) * 100)}%"></i></div></div>` +
          `<button class="pp3d-btn" onclick="__pp3d.go('chores')">Do chores →</button>` +
          `<button class="pp3d-btn" onclick="__pp3d.go('vault')">Grow savings →</button>` +
          `<div class="pp3d-stat">💜 <b>Pillar Powers</b> <span style="opacity:.6">(Bond ${S.family})</span></div>` +
          `<div class="pp3d-stat">${S.freeBuild > 0 ? "✅" : S.family >= 15 ? "✅" : "🔒"} <b>Free build</b> — Bond 15${S.freeBuild > 0 ? "<br><span style='opacity:.7'>Ready! Tap 🏗️ Build on any structure.</span>" : ""}</div>` +
          `<div class="pp3d-stat">${S.powerCleanse ? "🛡️" : "🔒"} <b>Blight Cleansing</b> — Bond 30${S.powerCleanse ? `<button class="pp3d-btn" onclick="__pp3d.useCleanse()">Cleanse now</button>` : "<br><span style='opacity:.6'>Washes every district clean.</span>"}</div>` +
          `<div class="pp3d-stat">${S.powerAscend ? "🌟" : "🔒"} <b>Pillar Ascendant</b> — Bond 50${S.powerAscend ? `<button class="pp3d-btn" onclick="__pp3d.useAscend()">Ascend now</button>` : "<br><span style='opacity:.6'>+3 Trust, +3 Courage, blight gone.</span>"}</div>` +
          `<button class="pp3d-btn alt" onclick="__pp3d.close()">Back to the plaza</button>`,
      );
    },
    go(screen: string) {
      closeM();
      api.go(screen);
    },
    tilt() {
      tiltOn = !tiltOn;
      sfx.click();
      sfx.buzz(20);
      drawPanel();
      say(tiltOn ? "📱 Tilt-look on — tip your phone to look around." : "📱 Tilt-look off.");
    },
    close: closeM,
  };

  /* ----- resize + main loop ----- */
  function resize() {
    const w = wrap.clientWidth || window.innerWidth;
    const h = wrap.clientHeight || window.innerHeight;
    rd.setSize(w, h);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  }
  on(window, "resize", resize);
  resize();

  let closed=false, outdoorReflection:any;
  const panorama=artLoader.load('/plaza/kloppenheim_06.webp',(texture:any)=>{
    if(closed)return;
    const filter=new THREE.PMREMGenerator(rd);
    outdoorReflection=filter.fromEquirectangular(texture);
    filter.dispose();
    for(const world of [scene,pavilion,academy,grove])world.environment=outdoorReflection.texture;
  });
  panorama.mapping=THREE.EquirectangularReflectionMapping;
  panorama.encoding=THREE.sRGBEncoding;
  materialMaps.push(panorama);
  for(const world of [grove,academy,pavilion])world.background=panorama;
  const skyUniforms={sky:{value:panorama},daylight:{value:1},high:{value:new THREE.Color()}, horizon:{value:new THREE.Color()}};
  const dome=new THREE.Mesh(new THREE.SphereGeometry(380,24,12),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,uniforms:skyUniforms,
    vertexShader:"varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader:`varying vec3 dir;uniform vec3 high;uniform vec3 horizon;uniform sampler2D sky;uniform float daylight;
      void main(){
        vec3 d=normalize(dir);
        vec2 uv=vec2(atan(d.z,d.x)*0.159155+.5,asin(d.y)*.31831+.5);
        vec3 photo=texture2D(sky,uv).rgb;
        vec3 gradient=mix(horizon,high,smoothstep(-.04,.58,d.y));
        gl_FragColor=vec4(mix(gradient,photo,daylight*smoothstep(-.06,.07,d.y)),1.);
      }`
  }));
  dome.renderOrder=-100; scene.add(dome);
  const haze=new THREE.Color(0xffe1bd);
  const skyDay = new THREE.Color(0x548db6);
  const skyDusk = new THREE.Color(0xb98086);
  const skyNight = new THREE.Color(0x05051a);
  const tmpC = new THREE.Color();
  let T = 0.135;
  const clock = new THREE.Clock();
  const blockers = new Map<any, Wall[]>();
  for(const world of [scene,pavilion,academy,grove]){
    world.updateMatrixWorld(true);
    const walls:Wall[]=[];
    world.traverse((o:any)=>{
      if (!o.isMesh || o.isInstancedMesh || o.material?.transparent ||
        !["BoxGeometry","CylinderGeometry"].includes(o.geometry.type)) return;
      const bounds=new THREE.Box3().setFromObject(o);
      const {min,max}=bounds;
      if(max.y<1.65 || min.y>1.8 || max.y-min.y<1.3 || Math.max(max.x-min.x,max.z-min.z)<0.6)return;
      walls.push({left:min.x-0.14,right:max.x+0.14,front:min.z-0.14,back:max.z+0.14,height:max.y});
    });
    if(world===scene){
      for(const z of zones)for(const sign of [-1,1]){
        const x=z.x+11.6*sign;
        walls.push({left:x-0.55,right:x+0.55,front:z.z-9,back:z.z+9,height:5.8});
      }
    }
    blockers.set(world,walls);
  }
  batchSolids(THREE,[...slots.map(s=>s.g),pavilion,grove,academy,transit,...trains]);
  const frameView=(camera:any,rig:Boom,actor:any,world:any,dt:number)=>{
    const p=actor.position;
    const eye=rig.follow(p,yaw+(tiltOn?tiltYawSm:0),clamp(pitch+(tiltOn?tiltPitchSm:0),0.08,0.95),dist,dt,blockers.get(world)!);
    camera.position.set(eye.x,eye.y,eye.z);
    camera.lookAt(p.x,1.7,p.z);
    actor.visible=true;
    if(world===scene){
      const x=eye.x-p.x,z=eye.z-p.z;
      for(const lamp of lamps){
        const a=lamp.position.x-p.x,b=lamp.position.z-p.z;
        const u=clamp((a*x+b*z)/(x*x+z*z),0,1);
        lamp.visible=Math.hypot(a-u*x,b-u*z)>0.72;
      }
    }
  };
  let routeGoal:Point|null=null, route:Point[]=[];
  const basins=Array.from({length:6},(_,i)=>{
    const a=(i+0.5)*Math.PI/3;
    return {x:Math.sin(a)*11,z:Math.cos(a)*11,radius:2.85};
  });
  function move(actor:any,world:any,dt:number,speed:number){
    const p=actor.position,oldX=p.x,oldZ=p.z;
    const v=steering((keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0)+stickX,
      (keys.s||keys.arrowdown?1:0)-(keys.w||keys.arrowup?1:0)+stickZ,inside?roomBoom.yaw:boom.yaw,speed);
    if(!walkTarget&&!autoPilot)routeGoal=null;
    if(v.x||v.z){
      routeGoal=null;
      walkTarget=null;
      if(autoPilot){autoPilot=false;drawPanel();drawHud();}
    } else if(autoPilot||walkTarget){
      const goal=autoPilot?zones[autoTarget]:walkTarget!;
      if(!inside && routeGoal!==goal){
        routeGoal=goal;
        const locked=zones.filter((_,i)=>!isOpen(i)).map(z=>({...z,radius:12}));
        route=planRoute(p,goal,blockers.get(scene)!,[...basins,...locked]);
      }
      if(!inside)while(route.length>1&&Math.hypot(route[0].x-p.x,route[0].z-p.z)<.65)route.shift();
      const target=inside?goal:route[0]??p;
      const dx=(inside?clamp(target.x,-6,6):target.x)-p.x;
      const dz=(inside?clamp(target.z,-12,12):target.z)-p.z;
      const d=Math.hypot(dx,dz);
      if(autoPilot&&autoPause>0)autoPause-=dt;
      else if(autoPilot?Math.hypot(goal.x-p.x,goal.z-p.z)<GATE+1:d<0.18){
        if(autoPilot){
          autoPause=2.5;
          do {autoTarget=(autoTarget+1)%zones.length;} while(!isOpen(autoTarget));
          say("Arrived. Next: "+DIST[autoTarget].n);
        } else walkTarget=null;
      } else {
        const factor=Math.min(speed/Math.max(0.01,d),4);
        v.x=dx*factor; v.z=dz*factor;
      }
    }
    const moving=motor.step(p,v.x,v.z,dt);
    if(!inside){
      for(let i=0;i<6;i++){
        const a=(i+0.5)*Math.PI/3,x=Math.sin(a)*11,z=Math.cos(a)*11;
        const d=Math.hypot(p.x-x,p.z-z);
        if(d<2.85 && d>0){p.x=x+(p.x-x)*2.85/d;p.z=z+(p.z-z)*2.85/d;}
      }
      if(selfWaveT<=0){
        const floor=Math.hypot(p.x,p.z)<15?0.30:zones.some(z=>Math.hypot(p.x-z.x,p.z-z.z)<15)?0.24:0.08;
        p.y=ease(p.y,floor,15,dt);
      }
    }
    for(const w of blockers.get(world)!){
      const left=w.left-0.42,right=w.right+0.42,front=w.front-0.42,back=w.back+0.42;
      if(p.x<=left||p.x>=right||p.z<=front||p.z>=back)continue;
      if(oldX<=left||oldX>=right){p.x=oldX<=left?left:right; motor.vx=0;}
      else if(oldZ<=front||oldZ>=back){p.z=oldZ<=front?front:back;motor.vz=0;}
    }
    if((walkTarget||autoPilot)&&moving&&Math.hypot(p.x-oldX,p.z-oldZ)<0.0001&&dt>0.006){
      walkTarget=null;autoPilot=false;motor.stop();drawPanel();drawHud();
    }
    actor.rotation.y=motor.heading;
    animatePerson(actor,motor.phase,moving,dt);
    sensoryStep(dt,moving);
  }
  let quality=2, sampleTime=0,samples=0,slow=0,fast=0;
  function adapt(elapsed:number){
    if(!compactGPU || elapsed>0.5 || elapsed<=0)return;
    sampleTime+=elapsed;samples++;
    if(sampleTime<2)return;
    const fps=samples/sampleTime;
    slow=fps<27?slow+1:0;fast=fps>52?fast+1:0;
    samples=sampleTime=0;
    const next=clamp(quality+(slow>=2?-1:fast>=4?1:0),0,2);
    if(next===quality)return;
    slow=fast=0;quality=next;
    rd.setPixelRatio(Math.min(devicePixelRatio,[0.8,1,1.35][quality]));
    resize();
  }
  const fv = new THREE.Vector3();
  let raf = 0;
  let frame = 0;
  let t=0;
  let birdT = 3;
  let lastGateBuzz = -10;

  function loop() {
    raf = requestAnimationFrame(loop);
    const elapsed=clock.getDelta();
    const dt=Math.min(elapsed,0.10);
    if (document.hidden || settings.open || directory.style.display === "block" ||
        wrap.querySelector("dialog[open]") || $("pp3d-modal").style.display === "flex") {motor.stop();return;}
    t+=dt;
    adapt(elapsed);

    tiltYawSm=ease(tiltYawSm,tiltYaw,4,dt);tiltPitchSm=ease(tiltPitchSm,tiltPitch,4,dt);
    if(inside){
      const paused=lessonPanel.style.display==='block';
      const room=inAcademy?academy:inGrove?grove:pavilion;
      if(!paused)move(hallAvatar,room,dt,4.5);else motor.stop();
      hallAvatar.position.x=clamp(hallAvatar.position.x,-6,6);
      hallAvatar.position.z=clamp(hallAvatar.position.z,-12,12);
      sfx.updateAmbience(10000,10000,yaw,0);
      const hp=hallAvatar.position, hd=Math.min(8,dist);
      nearbyExhibit=-1;
      if (inAcademy || inGrove) nearbyExhibit = inAcademy ? 7 : 6;
      else {let best=3.5;for(let j=0;j<6;j++){const distance=Math.hypot(hp.x-(j<3?-8:8),hp.z-[-8,0,8][j%3]);if(distance<best){best=distance;nearbyExhibit=j;}}}
      exhibitButton.style.display=nearbyExhibit>=0&&!paused?'':'none';
      if(nearbyExhibit>=0)exhibitButton.textContent='Explore '+exhibitNames[nearbyExhibit];
      hallCam.aspect=cam.aspect;hallCam.updateProjectionMatrix();
      frameView(hallCam,roomBoom,hallAvatar,room,dt);if(inAcademy){planet.rotation.y=t*0.35;orbit.rotation.z=t*0.15;}rd.render(inAcademy?academy:inGrove?grove:pavilion,hallCam);return;
    }
    T = (T + dt / 480) % 1;
    const ang = T * Math.PI * 2;
    const h = Math.sin(ang); // >0 day
    const night = h > 0 ? 0 : Math.min(1, -h * 3);
    const dusk = 1 - Math.min(1, Math.abs(h) * 4);

    sun.position.set(Math.cos(ang) * 100, Math.max(h, 0.05) * 100 + 10, 40);
    fv.set(Math.round(P.position.x/8)*8,0,Math.round(P.position.z/8)*8);
    sun.target.position.copy(fv);
    sun.position.add(fv);
    sun.intensity = Math.max(0,h)*1.85;
    sun.color.setHex(0xfff3df).lerp(new THREE.Color(0xffae70), dusk * 0.65);
    rippleMap.offset.set(t*0.018 % 1,t*0.011 % 1);
    hemi.intensity = 0.18 + Math.max(0,h)*0.45;
    tmpC.copy(h > 0 ? skyDay : skyNight).lerp(skyDusk, dusk * 0.8);
    bgColor.copy(tmpC);
    updateWeather(dt, T);
    skyUniforms.daylight.value=(1-night)*(.95-.63*cloudIntensity);
    skyUniforms.high.value.copy(bgColor);
    scene.fog.color.lerp(haze,0.58*(1-night));
    skyUniforms.horizon.value.copy(scene.fog.color);
    dome.position.copy(riding?rideCam.position:cam.position);

    for(let i=0;i<trains.length;i++){
      const a=t*0.085+i*Math.PI;
      trains[i].position.set(Math.sin(a)*railRadius,railHeight+0.2,Math.cos(a)*railRadius);
      trains[i].rotation.y=Math.PI/2+a;
      // Local +Z follows the tangent (cos(a), -sin(a)).
    }
    if(riding){
      rideElapsed+=dt; sensoryStep(dt,true,true); sfx.updateAmbience(rideCam.position.x,rideCam.position.z,yaw,1);
      const a=t*0.085;
      rideCam.aspect=cam.aspect;rideCam.updateProjectionMatrix();
      rideCam.position.set(Math.sin(a)*(railRadius+0.9),railHeight+8.4,Math.cos(a)*(railRadius+0.9));
      rideCam.lookAt(Math.sin(a+0.4)*(railRadius-8),railHeight-2,Math.cos(a+0.4)*(railRadius-8));
      rideStatus.textContent="Pillar Transit · "+Math.max(0,Math.ceil(2*Math.PI/0.085-rideElapsed))+"s remaining";
      rideCam.updateMatrixWorld();updateScenery(rideCam.position,quality,rideCam);
      rd.render(scene,rideCam);
      if(rideElapsed>=2*Math.PI/0.085)stopRide();
      return;
    }
    // Ballistic fountain arcs, animated in world space with one draw call.
    for (let i = 0; i < fountainCount; i++) {
      const basin = Math.floor(i / 40);
      const a = (basin + 0.5) * Math.PI / 3;
      const phase = (t * 0.75 + (i % 40) / 40) % 1;
      const angle = i * 2.399963;
      const radius = phase * 1.65;
      fountainPositions[i*3] = Math.sin(a)*11 + Math.cos(angle)*radius;
      fountainPositions[i*3+1] = 1.55 + 2.8*phase - 3.75*phase*phase;
      fountainPositions[i*3+2] = Math.cos(a)*11 + Math.sin(angle)*radius;
    }
    fountainGeo.attributes.position.needsUpdate = true;
    windowLight.emissiveIntensity = 0.12 + night * 0.85 + dusk * 0.25;
    lanternMat.emissiveIntensity = 0.35 + night * 1.25 + dusk * 0.4;
    // night dressing
    starMat.opacity = night;
    moonMat.opacity = night * 0.95;
    flyMat.opacity = night * (0.55 + 0.35 * Math.sin(t * 3));
    slots.forEach((s) => s.windows.forEach((w: any) => (w.opacity = night * 0.95)));
    (ringMat as any).emissiveIntensity = 0.65 + 0.25 * Math.sin(t * 2);
    if (rankCeremonyPending && ($("pp3d-modal") as HTMLElement | null)?.style.display !== "flex") {
      rankCeremonyPending = false;
      showRankCeremony();
    }
    targetRingMat.opacity = Math.max(0, targetRingMat.opacity - dt * 1.1);
    const trs = 1 + Math.sin(t * 6) * 0.08;
    targetRing.scale.set(trs, trs, 1);
    holoRings.forEach((hr, ri) => { hr.rotation.z += dt * (0.2 + ri * 0.12); });
    waterMats.forEach((m: any, i: number) => {
      m.opacity = 0.82 + 0.1 * Math.sin(t * 2 + i * 2);
    });
    // clouds drift
    clouds.forEach((c: any) => {
      c.g.position.x += c.sp * dt;
      if (c.g.position.x > 140) c.g.position.x = -140;
    });

    move(P,scene,dt,7);
    face=motor.heading;
    // keep the kid inside the world
    const pr = Math.hypot(P.position.x, P.position.z);
    if (pr > 150) {
      P.position.x *= 150 / pr;
      P.position.z *= 150 / pr;
    }

    // Mentors pause and face the player while a conversation is open.
    plazaNight = h <= 0;
    if ($("pp3d-modal").style.display !== "flex") activeConversation = -1;
    npcWalkers.forEach((w, k) => {
      w.conversing = k === activeConversation;
      if (w.conversing) {
        const angle = Math.atan2(P.position.x - w.g.position.x, P.position.z - w.g.position.z);
        const delta = angle - w.g.rotation.y;
        w.g.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * Math.min(1, dt * 8);
      }
      w.speed = NPC_PERSONALITIES[k].speed * (plazaNight ? 0.65 : 1);
    });
    stepWalkers(dt, t);
    for (const walker of walkers){
      const pos=walker.g.position;
      const d=Math.hypot(pos.x-P.position.x,pos.z-P.position.z);
      walker.g.visible=d<(quality===0?26:46);
      if(Math.hypot(pos.x,pos.z)<15)pos.y+=0.3;
    }
    // live peers glide toward their latest heartbeat; sync every ~2s
    stepLivePeers(dt, t);
    liveSyncT += dt;
    if (liveOn && liveSyncT > 2) {
      liveSyncT = 0;
      void liveSyncNow();
    }
    citizenChatCd -= dt;
    if (citizenChatCd <= 0) {
      const nearCitizen = citizenWalkers.some((w) => Math.hypot(P.position.x - w.g.position.x, P.position.z - w.g.position.z) < 4.5);
      if (nearCitizen && $("pp3d-modal").style.display !== "flex") {
        citizenChatCd = 18;
        say(CITIZEN_LINES[Math.floor(Math.random() * CITIZEN_LINES.length)]);
      } else {
        citizenChatCd = 2;
      }
    }
    caches.forEach((c) => {
      if (c.open) {
        c.timer -= dt;
        if (c.timer <= 0) { placeCache(c); c.open = false; c.g.visible = true; }
      } else {
        c.g.position.y = Math.sin(t * 2.4 + c.x) * 0.15;
        c.g.rotation.y += dt * 0.6;
      }
    });
    // Doubtling wisps drift, whisper, and shrink when faced with the truth
    let nw = -1;
    wisps.forEach((w, wi) => {
      const dx = w.tx - w.g.position.x, dz = w.tz - w.g.position.z;
      const dd = Math.hypot(dx, dz);
      if (dd < 1.5) {
        const a = Math.random() * Math.PI * 2, r = 20 + Math.random() * 45;
        w.tx = Math.sin(a) * r; w.tz = -Math.cos(a) * r;
      } else {
        const sp = 1.6;
        w.g.position.x += (dx / dd) * sp * dt;
        w.g.position.z += (dz / dd) * sp * dt;
      }
      w.g.position.y = Math.sin(t * 2 + wi * 2.4) * 0.25;
      w.facedCd = Math.max(0, w.facedCd - dt);
      const sc = w.facedCd > 0 ? 0.35 : 1;
      w.g.scale.set(sc, sc, sc);
      w.halo.rotation.y += dt * 0.8;
      w.whisperCd -= dt;
      const dk = Math.hypot(P.position.x - w.g.position.x, P.position.z - w.g.position.z);
      if (dk < 8 && w.facedCd <= 0) {
        if (nw < 0) nw = wi;
        if (w.whisperCd <= 0) {
          w.whisperCd = 30;
          sfx.whisper();
          say(`\u{1F32B}\uFE0F ${w.emo.icon} ${w.emo.name} whispers: "${w.emo.whisper}"`);
        }
      }
    });
    if (nw !== nearWisp) {
      nearWisp = nw;
      drawPanel();
      if (nw >= 0) { sfx.click(); say(`\u{1F32B}\uFE0F A Doubtling drifts near... tap \u{1F32B}\uFE0F to face it.`); }
    }

    // district proximity + locked gates push the player out
    let n = -1;
    let nc = -1;
    caches.forEach((c, ci) => {
      if (!c.open && Math.hypot(P.position.x - c.x, P.position.z - c.z) < 4 && nc < 0) nc = ci;
    });
    if (nc !== nearCache) {
      nearCache = nc;
      drawPanel();
      if (nc >= 0) { sfx.click(); say("🎁 A supply cache! Tap to open it."); }
    }
    zones.forEach((z, i) => {
      const dx = P.position.x - z.x;
      const dz = P.position.z - z.z;
      const d = Math.hypot(dx, dz);
      if (d < GATE + 3 && n < 0) n = i;
      if (!isOpen(i) && d < 12 && d > 0.001) {
        P.position.x = z.x + (dx / d) * 12;
        P.position.z = z.z + (dz / d) * 12;
        walkTarget=null; motor.stop();
        if (t - lastGateBuzz > 1.6) {
          lastGateBuzz = t; sfx.locked();
          sfx.buzz([70, 50, 70]);
        }
        say("🔒 " + DIST[i].gate);
      }
    });
    if (n !== near) {
      near = n;
      drawPanel();
      if (n >= 0 && isOpen(n)) {
        sfx.click();
        say(`${DIST[n].e} ${DIST[n].n} — ${DIST[n].v}`);
      }
    }

    // NPC proximity (they patrol now — use their live positions)
    let nn = -1;
    npcWalkers.forEach((w, k) => {
      if (Math.hypot(P.position.x - w.g.position.x, P.position.z - w.g.position.z) < 5.5) nn = k;
    });
    if (nn !== nearNpc) {
      nearNpc = nn;
      drawPanel();
      if (nn >= 0) {
        sfx.click();
        say(`${NPCS[nn].icon} ${NPCS[nn].name} — tap 💬 to talk.`);
      }
    }

    // crew member proximity
    let ncr = -1;
    crewWalkers.forEach((cw, k) => {
      if (Math.hypot(P.position.x - cw.w.g.position.x, P.position.z - cw.w.g.position.z) < 5.5) ncr = k;
    });
    if (ncr !== nearCrew) {
      nearCrew = ncr;
      drawPanel();
      if (ncr >= 0) {
        sfx.click();
        say(`👋 ${crewWalkers[ncr].m.name} from your crew is here!`);
      }
    }

    // dimensional shift: timer, particles, screen fx
    if (shiftActive) {
      shiftTimer -= dt;
      if (shiftTimer <= 0) {
        shiftActive = false;
        shiftDistrict = -1;
        dimfx.classList.remove("on");
        pMat.opacity = 0;
        say("The parallel realm closes.");
        drawHud();
        drawPanel();
      } else {
        const pos = pGeo.attributes.position.array as Float32Array;
        const pt = performance.now() * 0.001;
        for (let k = 0; k < pCount; k++) {
          const k3 = k * 3;
          pos[k3] += Math.sin(pt + k) * 0.025;
          pos[k3 + 1] += 0.012;
          pos[k3 + 2] += Math.cos(pt + k) * 0.025;
          if (pos[k3 + 1] > 22) pos[k3 + 1] = -6;
        }
        pGeo.attributes.position.needsUpdate = true;
        particles.position.copy(P.position);
        if ((frame & 15) === 0) drawHud();
      }
    }

    // orb pulse — brighter with Family Bond
    const famBoost = Math.min(S.family / 50, 1);
    orbMat.emissiveIntensity = 0.7 + famBoost * 0.6 + Math.sin(t * 2.8) * (0.25 + famBoost * 0.25);
    (orbCore.material as any).emissiveIntensity = 1.2 + famBoost * 0.8 + Math.sin(t * 4) * 0.4;
    orbLight.intensity = 1.0 + famBoost * 0.7 + Math.max(0, -h) * 0.5;

    // positional ambience + daytime birds (throttled)
    if ((frame++ & 7) === 0) sfx.updateAmbience(P.position.x, P.position.z, yaw, h > 0 ? 1 : 0.15);
    birdT -= dt;
    if (birdT <= 0) {
      birdT = 4 + Math.random() * 6;
      if (h > 0.2) sfx.bird(Math.random() * 2 - 1);
    }

    frameView(cam,boom,P,scene,dt);
    cam.updateMatrixWorld();updateScenery(P.position,quality,cam);
    if(compactGPU){rd.shadowMap.autoUpdate=false;rd.shadowMap.needsUpdate=frame%[6,4,2][quality]===1;}
    rd.render(scene, cam);
  }

  ensureDaily();
  spawnCaches();
  spawnWisps();
  rebuild();
  drawHud();
  drawPanel();
  cam.position.set(P.position.x, 8, P.position.z + 13);
  loop();
  if (S.tutorial < 5) runTutorial();

  return () => {
    if (liveOn) {
      liveOn = false;
      void hooks.liveSync({ x: P.position.x, z: P.position.z, face, action: "", live: false }).catch(() => null);
    }
    cancelAnimationFrame(raf);
    cleanups.forEach((fn) => fn());
    sfx.stopAmbience();
    if (window.__pp3d) delete window.__pp3d;
    try {
      const disposed = new Set<any>();
      academy.traverse((o:any)=>{for(const r of [o.geometry,...(Array.isArray(o.material)?o.material:[o.material])]){if(r&&!disposed.has(r)){disposed.add(r);if(r.map)r.map.dispose();r.dispose();}}});
      grove.traverse((o:any)=>{for(const r of [o.geometry,...(Array.isArray(o.material)?o.material:[o.material])]){if(r&&!disposed.has(r)){disposed.add(r);if(r.map)r.map.dispose();r.dispose();}}});
      pavilion.traverse((o:any)=>{for(const r of [o.geometry,...(Array.isArray(o.material)?o.material:[o.material])]){if(r&&!disposed.has(r)){disposed.add(r);if(r.map)r.map.dispose();r.dispose();}}});
      transit.traverse((o:any)=>{for(const r of [o.geometry,...(Array.isArray(o.material)?o.material:[o.material])]){if(r&&![facade].includes(r)&&!disposed.has(r)){disposed.add(r);if(r.map)r.map.dispose();r.dispose();}}});
      scene.traverse((obj:any)=>{
        if(obj.isInstancedMesh)obj.dispose?.();
        for(const res of [obj.geometry,...(Array.isArray(obj.material)?obj.material:[obj.material])]){
          if(!res||disposed.has(res))continue;
          disposed.add(res);res.map?.dispose();res.dispose();
        }
      });
      architectureGeometry.dispose();
      for (const material of [facade, glazing, frameMaterial, windowLight]) material.dispose();
      rainGeo.dispose();
      rainMaterial.dispose();
      fountainGeo.dispose();
      fountainMat.dispose();
      materialMaps.forEach(tex=>tex.dispose());
      closed=true;outdoorReflection?.dispose();
      reflection.dispose();
      rd.dispose();
    } catch {
      /* noop */
    }
    root.removeChild(wrap);
  };
}

/* ---------------- React wrapper ---------------- */
export function PillarPlaza3D({ onExit, practice = false }: { onExit: () => void; practice?: boolean }) {
  const [visit,setVisit]=useState<{progress?:Progress}|null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errMsg, setErrMsg] = useState("");
  // Connection mode: a signed-in family session, a kid-device pass, or
  // local-only. The pass form lets a kid connect their own device.
  const [mode, setMode] = useState<"session" | "pass" | "local">("local");
  const [passTick, setPassTick] = useState(0);
  const [showPassForm, setShowPassForm] = useState(false);
  const [passInput, setPassInput] = useState("");
  const [passMsg, setPassMsg] = useState("");
  const [passBusy, setPassBusy] = useState(false);

  useEffect(() => {
    if(visit)return;
    const SAVE_KEY = practice ? "plaza-preview-v1" : scopedStorageKey("pillar-plaza-3d");
    let cleanup: (() => void) | null = null;
    let cancelled = false;
    // --- Plaza server link: the game and the app work as one. ---
    // When the parent session is available, Unit movements are gated by
    // Postgres (tamper-proof daily caps, full audit trail) and progress is
    // cloud-saved. Offline or unauthenticated, the plaza falls back to the
    // local ledger with local caps — play never breaks.
    let serverChildId: number | null = null;
    // Kid-device pass token (set when this device has no family session).
    let passToken: string | null = null;
    let crewRosterCache: PlazaCrewMember[] = [];
    let liveEnabledCache: boolean | null = null;
    const crewHooks = {
      crewRoster: () => crewRosterCache,
      crewState: async (): Promise<PlazaCrewState | null> => {
        if (serverChildId == null) return null;
        try {
          if (passToken) return (await plazaPassCrewState({ data: { token: passToken } })) as PlazaCrewState;
          return (await getPlazaCrew({ data: { childId: serverChildId } })) as PlazaCrewState;
        } catch {
          return null;
        }
      },
      crewHelp: () => {
        if (serverChildId == null) return;
        if (passToken) {
          plazaPassCrewHelp({ data: { token: passToken } }).catch(() => {});
        } else {
          plazaCrewHelp({ data: { childId: serverChildId } }).catch(() => {});
        }
      },
      crewClaim: async (): Promise<{ ok: boolean; amount?: number; reason?: string }> => {
        if (serverChildId == null) return { ok: false, reason: "offline" };
        try {
          const r = passToken
            ? await plazaPassCrewClaim({ data: { token: passToken } })
            : await plazaCrewClaim({ data: { childId: serverChildId } });
          if (r.ok && r.amount) useLedger.getState().creditUnits(r.amount, "Pillar Plaza Crew Quest reward");
          return r;
        } catch {
          return { ok: false, reason: "error" };
        }
      },
      liveEnabled: () => liveEnabledCache,
      liveSync: async (p: { x: number; z: number; face: number; action: string; live: boolean }) => {
        if (serverChildId == null) return null;
        try {
          const r = passToken
            ? await plazaPassLiveSync({ data: { token: passToken, ...p } })
            : await plazaLiveSync({ data: { childId: serverChildId, ...p } });
          liveEnabledCache = r.liveEnabled;
          return r as { liveEnabled: boolean; peers: PlazaLivePeer[] };
        } catch {
          return null;
        }
      },
    };
    const serverEvent = (icon: string, headline: string, detail: string) => {
      if (serverChildId == null) return;
      if (passToken) {
        plazaPassEvent({ data: { token: passToken, icon, headline, detail } }).catch(() => {});
      } else {
        logPlazaEvent({ data: { childId: serverChildId, icon, headline, detail } }).catch(() => {});
      }
    };
    const queueCloudSave = (() => {
      let t: ReturnType<typeof setTimeout> | null = null;
      return () => {
        if (serverChildId == null) return;
        if (t) clearTimeout(t);
        t = setTimeout(() => {
          try {
            const raw = localStorage.getItem(SAVE_KEY);
            if (raw && serverChildId != null) {
              if (passToken) {
                plazaPassSaveGame({ data: { token: passToken, saveJson: raw } }).catch(() => {});
              } else {
                plazaSaveGame({ data: { childId: serverChildId, saveJson: raw } }).catch(() => {});
              }
            }
          } catch {
            /* noop */
          }
        }, 3000);
      };
    })();
    const api: PlazaApi = {
      visitWorkshops:import.meta.env.VITE_GARDEN_APPROVAL==="1"?()=>{
        const family=serverChildId!=null&&!passToken&&!practice;
        setVisit(family?{progress:{scope:SAVE_KEY+"-"+serverChildId,saved:api.getSaved(),chores:api.getChores(),goal:useLedger.getState().vaultTarget,rank:api.getRank()}}:{});
      }:undefined,
      getBalance: () => practice ? 0 : useLedger.getState().balance,
      spend: (n, note) => {
        if (practice) return false;
        const ok = !useLedger.getState().debitUnits(n, note);
        if (ok && serverChildId != null) {
          const amount = Math.max(1, Math.floor(n));
          if (passToken) {
            plazaPassSpend({ data: { token: passToken, amount, note } }).catch(() => {});
          } else {
            plazaSpend({ data: { childId: serverChildId, amount, note } }).catch(() => {});
          }
        }
        return ok;
      },
      earn: async (n, note, cap) => {
        if (practice) return false;
        const amt = Math.max(1, Math.floor(n));
        if (serverChildId != null) {
          try {
            const r = passToken
              ? await plazaPassEarn({
                  data: { token: passToken, amount: amt, note, capKey: cap?.key, capLimit: cap?.limit },
                })
              : await plazaEarn({
                  data: { childId: serverChildId, amount: amt, note, capKey: cap?.key, capLimit: cap?.limit },
                });
            if (r.ok) {
              useLedger.getState().creditUnits(amt, note);
              return true;
            }
            return false; // server-enforced cap hit
          } catch {
            /* fall through to local */
          }
        }
        if (cap && !localCapConsume(cap.key, cap.limit)) return false;
        useLedger.getState().creditUnits(amt, note);
        return true;
      },
      getSaved: () => practice ? 0 : useLedger.getState().vault,
      getChores: () => practice ? 0 : useLedger.getState().completedChoreIds.length,
      getRank: () => {
        if (practice) return "Seedling";
        const s = useLedger.getState();
        const vaultPct = s.vaultTarget > 0 ? Math.min(1, s.vault / s.vaultTarget) : 0;
        const { rank } = rankForScore(
          societyScore({ choresDone: s.completedChoreIds.length, vaultPct, studioPct: 0 }),
        );
        return rank.name;
      },
      go: (screen) => {
        if(screen!=="chores"&&screen!=="vault")return;
        if (practice) return onExit();
        useLedger.getState().setScreen(screen as any);
      },
    };
    (async () => {
      // Server sync BEFORE the plaza reads its save: the newer of
      // cloud/local wins, so progress follows the kid across devices.
      try {
        const d = practice ? { children: [] } : await getPillarpathData();
        const child = d.children[0];
        if (child) {
          const st = await getPlazaServerState({ data: { childId: child.id } });
          if (cancelled) return;
          serverChildId = child.id;
          setMode("session");
          const localRaw = localStorage.getItem(SAVE_KEY);
          let localTs = 0;
          try {
            localTs = JSON.parse(localRaw || "{}").savedAt || 0;
          } catch {
            /* noop */
          }
          const serverTs = st.saveUpdatedAt ? new Date(st.saveUpdatedAt).getTime() : 0;
          if (st.saveJson) {
            if (!localRaw || serverTs > localTs) {
              localStorage.setItem(SAVE_KEY, st.saveJson);
            } else if (localTs > serverTs) {
              plazaSaveGame({ data: { childId: child.id, saveJson: localRaw as string } }).catch(() => {});
            }
          } else if (localRaw) {
            plazaSaveGame({ data: { childId: child.id, saveJson: localRaw } }).catch(() => {});
          }
          // Plaza Crew roster: other students on this family account appear
          // in-world and share the weekly Crew Quest.
          try {
            const crew = await getPlazaCrew({ data: { childId: child.id } });
            crewRosterCache = (crew.members as PlazaCrewMember[]).filter((m) => m.id !== child.id);
          } catch {
            /* crew is server-backed; local-only mode plays solo */
          }
          try {
            const social = await getPlazaSocial({ data: { childId: child.id } });
            liveEnabledCache = social.liveEnabled;
          } catch {
            /* live is server-backed; local-only mode plays solo */
          }
        }
      } catch {
        /* no session on this device — try the kid-device pass below */
      }
      // Kid-device pass: this device has no family session, but a parent
      // issued a pass for this kid. Connects the same plaza surface —
      // server economy, cloud save, crew, Live — scoped to one child.
      if (!practice && serverChildId == null) {
        try {
          const stored = localStorage.getItem(PASS_KEY);
          if (stored) {
            const res = await plazaPassState({ data: { token: stored } });
            passToken = stored;
            serverChildId = res.child.id;
            if (!cancelled) setMode("pass");
            const localRaw = localStorage.getItem(SAVE_KEY);
            let localTs = 0;
            try {
              localTs = JSON.parse(localRaw || "{}").savedAt || 0;
            } catch {
              /* noop */
            }
            const serverTs = res.saveUpdatedAt ? new Date(res.saveUpdatedAt).getTime() : 0;
            if (res.saveJson) {
              if (!localRaw || serverTs > localTs) {
                localStorage.setItem(SAVE_KEY, res.saveJson);
              } else if (localTs > serverTs && localRaw) {
                plazaPassSaveGame({ data: { token: stored, saveJson: localRaw } }).catch(() => {});
              }
            } else if (localRaw) {
              plazaPassSaveGame({ data: { token: stored, saveJson: localRaw } }).catch(() => {});
            }
            liveEnabledCache = res.liveEnabled;
            try {
              const crew = await plazaPassCrewState({ data: { token: stored } });
              crewRosterCache = (crew.members as PlazaCrewMember[]).filter((m) => m.id !== res.child.id);
            } catch {
              /* crew unavailable — solo play still works */
            }
          }
        } catch {
          // Stored pass was revoked or expired — forget it, stay local.
          try {
            localStorage.removeItem(PASS_KEY);
          } catch {
            /* noop */
          }
          passToken = null;
          serverChildId = null;
        }
      }
      if (cancelled) return;
      try {
        const THREE = await loadThree();
        if (cancelled || !rootRef.current) return;
        cleanup = startPlaza(rootRef.current, THREE, api, { queueCloudSave, serverEvent, ...crewHooks }, SAVE_KEY);
        setStatus("ready");
      } catch (e) {
        if (!cancelled) {
          setErrMsg(e instanceof Error ? e.message : String(e));
          setStatus("error");
        }
      }
    })();
    return () => {
      cancelled = true;
      if (cleanup) cleanup();
    };
  }, [passTick, practice,visit]);

  if(visit)return <Suspense fallback={<p>Opening workshops…</p>}><Workshop progress={visit.progress} exit={()=>{setStatus("loading");setVisit(null)}}/></Suspense>;
  /** Validate + store a kid-device pass, then reconnect the plaza with it. */
  const connectPass = async () => {
    const token = passInput.toLowerCase().replace(/[^0-9a-f]/g, "");
    if (token.length !== 48) {
      setPassMsg("That pass doesn't look complete — a grown-up can make you a new one.");
      return;
    }
    setPassBusy(true);
    try {
      await plazaPassState({ data: { token } });
      localStorage.setItem(PASS_KEY, token);
      setPassMsg("");
      setPassInput("");
      setShowPassForm(false);
      setPassTick((t) => t + 1);
    } catch {
      setPassMsg("That pass isn't valid anymore — ask a grown-up for a new one.");
    }
    setPassBusy(false);
  };

  return (
    <div className="absolute inset-0 z-40 overflow-hidden bg-[#0b0620]">
      <div ref={rootRef} className="absolute inset-0" />
      {status === "loading" && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-[#0b0620]">
          <div className="text-5xl">🏙️</div>
          <p className="text-sm font-bold text-violet-200">Entering Pillar Plaza…</p>
          <div className="h-2 w-40 overflow-hidden rounded-full bg-white/10">
            <div className="h-full w-1/2 animate-pulse rounded-full bg-gradient-to-r from-cyan-400 via-violet-500 to-fuchsia-500" />
          </div>
        </div>
      )}
      {status === "error" && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-[#0b0620] p-6 text-center">
          <div className="text-5xl">🌧️</div>
          <p className="text-sm font-bold text-white">The plaza could not open.</p>
          <p className="text-xs text-white/60">{errMsg}</p>
          <button
            onClick={onExit}
            className="rounded-2xl bg-gradient-to-r from-cyan-500 via-violet-500 to-fuchsia-500 px-6 py-3 text-sm font-extrabold text-white"
          >
            Back to the city
          </button>
        </div>
      )}
      {status === "ready" && (
        <button
          onClick={onExit}
          className="absolute right-3 z-20 rounded-full border border-violet-400/40 bg-[#0f0a28]/80 px-4 py-2 text-sm font-extrabold text-violet-100 shadow-lg backdrop-blur-sm"
          style={{ top: "calc(env(safe-area-inset-top,0px) + 52px)" }}
        >
          ‹ Home
        </button>
      )}
      {status === "ready" && !practice && mode === "local" && (
        <button
          onClick={() => setShowPassForm((v) => !v)}
          className="absolute right-3 z-20 rounded-full border border-cyan-400/40 bg-[#0f0a28]/80 px-4 py-2 text-sm font-extrabold text-cyan-100 shadow-lg backdrop-blur-sm"
          style={{ top: "calc(env(safe-area-inset-top,0px) + 104px)" }}
        >
          🔑 Kid pass
        </button>
      )}
      {status === "ready" && !practice && mode === "local" && showPassForm && (
        <div className="absolute inset-x-3 bottom-24 z-30 mx-auto max-w-sm rounded-3xl border border-cyan-400/30 bg-[#0f0a28]/95 p-4 shadow-2xl backdrop-blur">
          <p className="text-sm font-extrabold text-white">🔑 Connect with your Kid Pass</p>
          <p className="mt-1 text-xs leading-snug text-white/60">
            A grown-up makes your pass on their dashboard (Plaza friends &amp; Live). Enter it once here and your
            crew, cloud saves and Live friends work on this device too.
          </p>
          <input
            value={passInput}
            onChange={(e) => setPassInput(e.target.value)}
            placeholder="Paste your pass here"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="mt-3 w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 font-mono text-xs text-white placeholder:text-white/35 focus:border-cyan-400/60 focus:outline-none"
          />
          {passMsg ? <p className="mt-2 text-xs font-bold text-amber-300">{passMsg}</p> : null}
          <div className="mt-3 flex gap-2">
            <button
              onClick={connectPass}
              disabled={passBusy || !passInput.trim()}
              className="flex-1 rounded-xl bg-gradient-to-r from-cyan-500 via-violet-500 to-fuchsia-500 px-4 py-2.5 text-sm font-extrabold text-white disabled:opacity-50"
            >
              {passBusy ? "Connecting…" : "Connect"}
            </button>
            <button
              onClick={() => setShowPassForm(false)}
              className="rounded-xl border border-white/15 px-4 py-2.5 text-sm font-extrabold text-white/70"
            >
              Later
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
