import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Wall } from "../motion";
import { bench, stations, risers, lane, railX, rung, trolley } from "./human.ts";
import { climate } from "./climate.ts";
import { threshold } from "./threshold.ts";
import { themes } from "./fieldwork.ts";
import type { ActivityWorld } from "../practiceActivities";
export function arcade(scene: T.Scene, world: ActivityWorld) {
  const walls: Wall[] = [],
    pi = Math.PI,
    loader = new T.TextureLoader();
  const sky = loader.load("/plaza/kloppenheim_06.webp");
  sky.colorSpace = T.SRGBColorSpace;
  sky.mapping = T.EquirectangularReflectionMapping;
  scene.background = scene.environment = sky;
  scene.environmentIntensity = 0.43;
  scene.fog = new T.FogExp2(0xfce1be, 0.021);
  const air = climate(scene);
  const sun = new T.DirectionalLight(0xffe2ba, 3.2);
  sun.position.set(7, 14, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {
    left: -14,
    right: 14,
    top: 14,
    bottom: -14,
    near: 0.2,
    far: 42,
  });
  sun.shadow.normalBias = 0.018;
  sun.shadow.bias = -0.0002;
  sun.shadow.radius = 1.55;
  scene.add(sun, new T.HemisphereLight(0xfffafa, 0xd7a78a, 1.43));
  function material(color: string, metalness = 0, file = "", u = 1, v = u) {
    const m = new T.MeshStandardMaterial({ color, metalness, roughness: metalness ? 0.29 : 0.77 });
    if (file) {
      const tex = loader.load("/plaza/" + file + ".webp");
      tex.wrapS = tex.wrapT = T.RepeatWrapping;
      tex.colorSpace = T.SRGBColorSpace;
      tex.repeat.set(u, v);
      tex.anisotropy = 4;
      m.map = tex;
      if (u > 1) {
        m.bumpMap = tex;
        m.bumpScale = file.startsWith("cobble") ? 0.139 : 0.105;
      }
    }
    return m;
  }
  const leather = material("#a03c27"),
    stone = material("#fff1d7", 0, "sandstone_blocks_05", 2, 3),
    floor = material("#fff2df", 0, "cobblestone_floor_01", 7, 9),
    wood = material("#b07759", 0, "brown_planks_03", 4, 4),
    brass = material("#ffc46b", 0.72),
    teal = material(themes[world][0], 0.36),
    cream = material("#fff1cd"),
    glass = material("#95cddd", 0.28),
    light = material("#fff3bd");
  light.emissive.set("#ffca67");
  glass.transparent = true;
  glass.opacity = 0.19;
  glass.depthWrite = false;
  glass.side = T.DoubleSide;
  const batches = new Map<T.Material, T.BufferGeometry[]>();
  function piece(
    g: T.BufferGeometry,
    m: T.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    if (!batches.has(m)) batches.set(m, []);
    batches.get(m)!.push(g.index ? g.toNonIndexed() : g);
  }
  function box(
    m: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    ry = 0,
    rz = 0,
  ) {
    piece(new T.BoxGeometry(w, h, d), m, x, y, z, 0, ry, rz);
  }
  function wall(x: number, z: number, w: number, d: number, height = 6) {
    walls.push({ left: x - w / 2, right: x + w / 2, front: z - d / 2, back: z + d / 2, height });
  }
  function lathe(m: T.Material, x: number, z: number, points: number[][]) {
    piece(
      new T.LatheGeometry(
        points.map(([r, y]) => new T.Vector2(r, y)),
        24,
      ),
      m,
      x,
      0,
      z,
    );
  }
  function arch(m: T.Material, x: number, y: number, z: number, r: number, t: number, angle = 0) {
    piece(new T.TorusGeometry(r, t, 8, 40, pi), m, x, y, z, 0, angle);
  }
  function lamp(x: number, y: number, z: number) {
    piece(new T.SphereGeometry(0.171, 16, 12), light, x, y, z);
    for (const s of [-1, 1])
      piece(new T.CylinderGeometry(0.108, 0.115, 0.052, 16), brass, x, y + s * 0.144, z);
  }
  box(floor, 0, -0.09, 1, 18, 0.18, 24);
  box(wood, 0, -0.045, -5, 13, 0.1, 10);
  for (const s of [-1, 1]) {
    for (const x of [1.52, 1.68, 4.3])
      box(x === 1.68 ? brass : teal, x * s, 0.01, 1, x === 1.68 ? 0.036 : 0.094, 0.01, 22);
    wall(s * 7.1, 1, 0.32, 22);
    box(stone, s * 7.1, 0.52, 1, 0.32, 1.04, 22);
    box(cream, s * 7.1, 1.06, 1, 0.46, 0.1, 22);
    for (let i = 0; i < 6; i++) {
      const z = -8 + 3.6 * i;
      arch(teal, 7 * s, 3.5, z, 1.8, 0.095, pi / 2);
      arch(brass, 7 * s, 3.5, z, 1.63, 0.035, pi / 2);
      box(teal, s * 7, 2.76, z - 1.8, 0.16, 5.52, 0.16);
      for (let j = -2; j <= 2; j++) box(teal, s * 7, 2.3, z + j * 0.56, 0.055, 2.48, 0.055);
    }
  }
  wall(0, -9.825, 14, 0.75);
  wall(0, 12, 14, 0.4);
  for (const z of [-10, 12]) {
    box(stone, 0, 2.85, z, 14, 5.7, 0.38);
    for (const x of [-4.5, 0, 4.5]) {
      box(teal, x, 2.34, z + 0.21 * (z < 0 ? 1 : -1), 3.88, 4.68, 0.08);
      arch(brass, x, 2.5, z + 0.33 * (z < 0 ? 1 : -1), 1.74, 0.048);
    }
  }
  for (const z of [-9.65, -6.45, -3.25, 0]) {
    arch(teal, 0, 3.72, z, 5.52, 0.118);
    arch(brass, 0, 3.72, z, 5.29, 0.04);
    for (let i = 1; i < 24; i++) {
      const a = (pi * i) / 24;
      box(teal, 5.51 * Math.cos(a), 3.72 + 5.51 * Math.sin(a), z, 0.065, 0.29, 0.09, 0, a - pi / 2);
    }
    for (const s of [-1, 1]) {
      const x = 5.52 * s;
      wall(x, z, 0.86, 0.86);
      lathe(cream, x, z, [
        [0.44, 0],
        [0.44, 0.15],
        [0.37, 0.19],
        [0.37, 0.47],
        [0.408, 0.49],
        [0.408, 0.58],
        [0.32, 0.62],
        [0.29, 0.74],
        [0.24, 3.21],
        [0.33, 3.4],
        [0.37, 3.44],
        [0.38, 3.64],
        [0.48, 3.72],
      ]);
      for (const y of [0.23, 0.59, 3.31, 3.58])
        piece(
          new T.CylinderGeometry(y === 3.31 ? 0.3 : 0.39, y === 3.31 ? 0.3 : 0.39, 0.046, 24),
          brass,
          x,
          y,
          z,
        );
      for (let j = 0; j < 12; j++)
        piece(
          new T.CylinderGeometry(0.024, 0.028, 2.58, 6),
          cream,
          x + 0.264 * Math.sin((j * pi) / 6),
          2,
          z + 0.264 * Math.cos((j * pi) / 6),
        );
      lamp(x - s * 0.46, 2.62, z);
      box(teal, x - s * 0.32, 2.41, z, 0.48, 0.058, 0.079);
    }
  }
  for (let i = 0; i <= 20; i++) {
    const a = (i * pi) / 20;
    box(teal, 5.55 * Math.cos(a), 3.72 + 5.55 * Math.sin(a), -4.9, 0.06, 0.082, 10, 0, a);
  }
  piece(
    new T.CylinderGeometry(5.61, 5.61, 10, 48, 1, true, pi / 2, pi),
    glass,
    0,
    3.72,
    -4.9,
    pi / 2,
  );
  for (const s of [-1, 1]) {
    wall(s * 4.55, 0, 5.24, 0.94);
    box(stone, s * 4.55, 2.95, 0, 5.1, 5.9, 0.54);
    for (const y of [0.29, 0.54, 4.98, 5.21, 5.83, 6])
      box(y === 5.21 ? brass : cream, s * 4.55, y, 0, 5.26, 0.115, 0.82);
    for (const x of [2.18, 6.8]) {
      box(cream, s * x, 2.52, 0, 0.4, 5.04, 0.91);
      for (const y of [0.31, 4.71, 4.88]) box(brass, s * x, y, 0, 0.52, 0.092, 1.04);
    }
    box(teal, s * 4.47, 2.5, 0.29, 3.28, 4.36, 0.1);
    arch(brass, s * 4.47, 2.92, 0.39, 1.48, 0.058);
    for (let i = -3; i <= 3; i++) box(brass, s * 4.47 + i * 0.45, 1.87, 0.38, 0.03, 2.18, 0.04);
    for (let j = 0; j < 10; j++)
      box(
        brass,
        s * 4.47 + 0.74 * Math.cos((j * pi) / 10),
        2.92 + 0.74 * Math.sin((j * pi) / 10),
        0.4,
        1.47,
        0.029,
        0.039,
        0,
        (j * pi) / 10,
      );
    for (const z of [-6.9, -3.9]) {
      const x = s * 4.18;
      wall(x, z, 1.18, 2.84, 2.22);
      box(wood, x, 1.13, z, 0.55, 2.26, 2.82);
      for (let j = 0; j < 6; j++) {
        box(brass, x, 0.34 + j * 0.35, z, 0.74, 0.043, 2.85);
        if (j < 5)
          for (let i = 0; i < 22; i++)
            box(
              [teal, leather, cream, wood][(i * 7 + j) % 4],
              x - s * 0.31,
              0.499 + j * 0.35,
              z - 1.29 + i * 0.12,
              0.19,
              0.27 + 0.046 * Math.sin(i * 4 + j),
              0.105,
            );
      }
    }
  }
  arch(cream, 0, 3.24, 0, 2.03, 0.27);
  arch(brass, 0, 3.24, 0.34, 1.94, 0.056);
  for (let j = 0; j < 20; j++)
    box(
      teal,
      3.62 * Math.cos((j * pi) / 19),
      3.23 + 3.62 * Math.sin((j * pi) / 19),
      0,
      3.13,
      0.046,
      0.08,
      0,
      (j * pi) / 19,
    );
  for (const r of [2.4, 3.46, 4.03]) arch(brass, 0, 3.23, 0, r, 0.054);
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 156;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#103838";
  ctx.fillRect(0, 0, 1024, 156);
  ctx.strokeStyle = ctx.fillStyle = "#ffdb92";
  ctx.lineWidth = 6;
  ctx.strokeRect(9, 9, 1006, 138);
  ctx.font = "bold 76px Georgia";
  ctx.textAlign = "center";
  ctx.fillText(
    world === "Academy of Tomorrow" ? "READING GARDEN" : world.toUpperCase(),
    512,
    104,
    950,
  );
  const sign = new T.CanvasTexture(canvas);
  sign.colorSpace = T.SRGBColorSpace;
  piece(new T.PlaneGeometry(5.2, 0.79), new T.MeshBasicMaterial({ map: sign }), 0, 5.68, 0.61);
  // Sunburst clerestory at the end of the nave.
  const panes = ["#43748c", "#d77748", "#e7a445", "#378580"].map((color) => {
    const m = material(color);
    m.emissive.set(color).multiplyScalar(0.57);
    return m;
  });
  piece(new T.CircleGeometry(3.28, 64), teal, 0, 5.05, -9.57);
  for (let i = 0; i < 36; i++) {
    const a = (i * pi) / 18;
    for (const [r, R, k] of [
      [0.51, 1.6, 2],
      [1.68, 2.55, 1],
      [2.61, 3.16, 0],
    ]) {
      piece(new T.RingGeometry(r, R, 4, 1, a, 0.153), panes[(i + k) % 4], 0, 5.05, -9.53);
    }
  }
  for (const r of [0.48, 1.65, 2.58, 3.22])
    piece(new T.TorusGeometry(r, 0.041, 6, 60), brass, 0, 5.05, -9.48);
  piece(new T.CircleGeometry(0.45, 36), light, 0, 5.05, -9.46);
  const globe = new T.Group();
  scene.add(globe);
  globe.position.set(0, 1.46, -6.3);
  wall(0, -6.3, 1.82, 1.82, 2.6);
  lathe(teal, 0, -6.3, [
    [0.9, 0],
    [0.9, 0.14],
    [0.66, 0.21],
    [0.4, 0.63],
    [0.51, 0.69],
    [0, 0.69],
  ]);
  for (let i = 0; i < 5; i++) {
    const ring = new T.Mesh(new T.TorusGeometry(0.52 + i * 0.052, 0.018, 8, 48), brass);
    ring.rotation.set(i * 0.68, i * 0.55, 0.4);
    globe.add(ring);
  }
  globe.add(new T.Mesh(new T.SphereGeometry(0.246, 30, 20), light));
  scene.add(globe);
  const glow = new T.PointLight(0xffb042, 9, 5);
  glow.position.copy(globe.position);
  scene.add(glow);
  for (const s of [-1, 1]) {
    box(brass, s * 1.95, 2.08, -9.69, 0.053, 4.16, 0.1);
    piece(
      new T.PlaneGeometry(2.33, 2.33),
      material("#ffffff", 0, s < 0 ? "better-than-yesterday" : "cosmic-rocket"),
      s * 4.5,
      2.31,
      -9.66,
    );
  }
  let seed = 32;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const foliage = new T.Group();
  scene.add(foliage);
  const greens = ["#174832", "#428046", "#85a640", "#d95c68", "#f6b054"].map((c) => {
    const m = material(c);
    m.side = T.DoubleSide;
    return m;
  });
  const breeze = { value: 0 },
    gust = { value: 0 };
  greens.forEach((m) => {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { breeze, gust });
      s.vertexShader =
        "uniform float breeze; uniform float gust;\n" +
        s.vertexShader.replace(
          "#include <begin_vertex>",
          `
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          float phase=breeze+instanceMatrix[3].x*2.2+instanceMatrix[3].z;
          transformed.x+=gust*(position.y+.32)*(.22*sin(phase)+.09*sin(phase*2.57));
        #endif
      `,
        );
    };
  });
  const leaves: T.Matrix4[][] = greens.map(() => []);
  for (const s of [-1, 1])
    for (const z of [2, 5.8, 9.7, -1.57, -8.86]) {
      const x = s * (z > 0 ? 3.62 : 2.86);
      wall(x, z, 2.12, 2.12, 2.18);
      lathe(teal, x, z, [
        [0.65, 0],
        [0.72, 0.17],
        [0.88, 0.64],
        [0.94, 0.69],
        [0.94, 0.76],
        [0, 0.76],
      ]);
      lathe(brass, x, z, [
        [0.94, 0.68],
        [0.96, 0.71],
        [0.96, 0.74],
        [0.94, 0.76],
      ]);
      // A shallow circulating channel around each raised planting bed.
      lathe(teal, x, z, [
        [0.64, 0.08],
        [1.02, 0.14],
        [1.035, 0.29],
        [0.991, 0.29],
        [0.97, 0.21],
      ]);
      lathe(brass, x, z, [
        [1.034, 0.256],
        [1.039, 0.28],
        [1.034, 0.29],
      ]);
      piece(new T.RingGeometry(0.73, 1, 32), air.channel, x, 0.255, z, -pi / 2);
      for (let i = 0; i < 205; i++) {
        const a = random() * pi * 2,
          r = random() * 0.85,
          h = 0.8 + random() * 0.29 + (0.85 - r) * 0.75;
        const flower = i % 6 === 1,
          k = flower ? 3 + (Math.floor(i / 6) % 2) : i % 3;
        const obj = new T.Object3D();
        obj.position.set(x + Math.sin(a) * r, h, z + Math.cos(a) * r);
        obj.rotation.set(0, a, 0);
        obj.rotateX(r * 1.58);
        obj.scale.setScalar(flower ? 0.21 : 0.39 + random() * 0.6);
        obj.updateMatrix();
        leaves[k].push(obj.matrix);
      }
    }
  greens.forEach((m, i) => {
    const g =
      i > 2
        ? new T.DodecahedronGeometry(0.35, 0)
        : new T.LatheGeometry(
            [
              new T.Vector2(0, -0.31),
              new T.Vector2(0.125, 0.02),
              new T.Vector2(0.078, 0.26),
              new T.Vector2(0, 0.46),
            ],
            5,
          ).scale(1, 1, 0.25);
    // Keep both banks evenly sampled as the visible instance count changes.
    for (const outside of [false, true]) {
      const bank = leaves[i].filter((a) => a.elements[14] > 0 === outside);
      if (!bank.length) continue;
      for (let j = bank.length - 1; j > 0; j--) {
        const n = Math.floor(random() * (j + 1));
        [bank[j], bank[n]] = [bank[n], bank[j]];
      }
      const mesh = new T.InstancedMesh(g, m, bank.length);
      bank.forEach((a, j) => mesh.setMatrixAt(j, a));
      // Tint the sun-facing tips individually without a material per leaf.
      const tint = new T.Color();
      bank.forEach((a, j) =>
        mesh.setColorAt(j, tint.setScalar(0.74 + 0.24 * a.elements[13] + 0.13 * Math.sin(j))),
      );
      mesh.computeBoundingSphere();
      mesh.userData.center = outside ? 5.8 : -5;
      mesh.castShadow = true;
      foliage.add(mesh);
    }
  });
  // A sloped reading stand beside the west shelves. All detail is batched
  // into the existing material groups, including the facing pages and type.
  const desk = { x: -2.56, z: -4.35 };
  if (world === "Academy of Tomorrow") {
    const { x, z } = desk;
    wall(x, z, 1.28, 0.82, 1.28);
    for (const sign of [-1, 1]) {
      box(wood, x + sign * 0.48, 0.48, z, 0.1, 0.96, 0.61);
      box(brass, x + sign * 0.48, 0.1, z, 0.12, 0.08, 0.66);
    }
    box(wood, x, 0.5, z - 0.18, 1, 0.35, 0.08);
    const slope = 0.34;
    function top(
      m: T.Material,
      offset: number,
      y: number,
      d: number,
      w: number,
      h: number,
      l: number,
    ) {
      piece(
        new T.BoxGeometry(w, h, l),
        m,
        x + offset,
        1 + y * Math.cos(slope) - d * Math.sin(slope),
        z + y * Math.sin(slope) + d * Math.cos(slope),
        slope,
      );
    }
    top(wood, 0, 0, 0, 1.28, 0.1, 0.8);
    top(brass, 0, 0.08, 0.34, 1.24, 0.09, 0.045);
    top(leather, 0, 0.07, 0, 0.94, 0.04, 0.61);
    for (const sign of [-1, 1]) {
      top(cream, sign * 0.22, 0.115, 0, 0.43, 0.055, 0.56);
      top(teal, sign * 0.22, 0.145, -0.18, 0.23, 0.004, 0.045);
      for (let i = 0; i < 7; i++)
        top(wood, sign * 0.22, 0.145, -0.09 + i * 0.045, i % 3 ? 0.33 : 0.24, 0.004, 0.01);
    }
    top(leather, 0, 0.15, 0.13, 0.035, 0.008, 0.43);
  }
  // The Court has a stepped reading seat and a pair of seed workstations.
  const cart = new T.Group(),
    volume = new T.Group();
  const cartBounds = {
    left: trolley.x - 0.45,
    right: trolley.x + 0.45,
    front: trolley.z - 0.41,
    back: trolley.z + 0.34,
    height: 1.12,
  };
  const gate = new T.Group(),
    packet = new T.Group(),
    sprout = new T.Group();
  if (world === "Academy of Tomorrow") {
    function part(
      parent: T.Group,
      m: T.Material,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
    ) {
      const o = new T.Mesh(new T.BoxGeometry(w, h, d), m);
      o.position.set(x, y, z);
      o.castShadow = true;
      parent.add(o);
    }
    for (const side of [-1, 1]) {
      part(volume, leather, side * 0.088, 0, 0, 0.174, 0.018, 0.212);
      part(volume, cream, side * 0.088, 0.018, 0, 0.163, 0.023, 0.206);
      part(volume, teal, side * 0.088, 0.032, -0.052, 0.106, 0.004, 0.022);
    }
    volume.visible = false;
    cart.position.set(trolley.x, 0, trolley.z);
    walls.push(cartBounds);
    scene.add(cart, volume);
    for (const x of [-0.37, 0.37]) {
      part(cart, teal, x, 0.52, 0, 0.045, 0.74, 0.6);
      part(cart, brass, x, 0.65, -0.34, 0.038, 0.88, 0.038);
      box(brass, trolley.x + x, 0.02, 10.65, 0.04, 0.021, 1.76);
      for (const z of [-0.23, 0.23]) {
        const wheel = new T.Mesh(new T.CylinderGeometry(0.109, 0.109, 0.046, 14), teal);
        wheel.rotation.z = pi / 2;
        wheel.position.set(x, 0.11, z);
        cart.add(wheel);
      }
    }
    part(cart, brass, 0, 1.07, -0.39, 0.78, 0.05, 0.07);
    for (const y of [0.22, 0.65]) {
      part(cart, wood, 0, y, 0, 0.77, 0.052, 0.56);
      for (let j = 0; j < 6; j++) {
        const h = 0.21 + 0.071 * Math.sin(j * 1.64 + y);
        part(
          cart,
          [teal, leather, cream][j % 3],
          -0.278 + j * 0.11,
          y + h / 2 + 0.027,
          0,
          0.102,
          h,
          0.38,
        );
      }
    }
    // Batch the moving assembly by material, keeping the colliders independent.
    for (const parent of [cart, volume]) {
      const parts = new Map<T.Material, T.BufferGeometry[]>();
      for (const o of parent.children) {
        if (!(o instanceof T.Mesh)) continue;
        o.updateMatrix();
        if (!parts.has(o.material)) parts.set(o.material, []);
        parts.get(o.material)!.push(o.geometry.applyMatrix4(o.matrix));
      }
      parent.clear();
      for (const [m, group] of parts) {
        const merged = new T.Mesh(mergeGeometries(group), m);
        merged.castShadow = true;
        parent.add(merged);
        group.forEach((g) => g.dispose());
      }
    }
    // West trellis. The brass rungs use the same pitch as the hand targets.
    wall(-6, lane, 1.96, 1.82, 3.1);
    for (const side of [-1, 1]) {
      box(wood, -5.25, 1.49, lane + side * 0.48, 0.15, 2.98, 0.15);
      box(teal, railX, 1.46, lane + side * 0.32, 0.064, 2.92, 0.065);
      piece(new T.SphereGeometry(0.085, 12, 8), brass, railX, 2.94, lane + side * 0.32);
      for (let n = 0; n < 9; n++) {
        const a = n * 0.67 + side;
        piece(
          new T.SphereGeometry(0.085, 8, 5).scale(0.76, 1.7, 0.49),
          greens[n % 3],
          -5.14 + 0.08 * Math.sin(a),
          0.29 + n * 0.3,
          lane + side * (0.52 + 0.09 * Math.cos(a)),
          a,
          0,
          0.5,
        );
      }
    }
    box(teal, -5.25, 2.91, lane, 0.3, 0.14, 1.54);
    for (let n = 1; n <= 11; n++)
      piece(new T.CylinderGeometry(0.031, 0.031, 0.66, 12), brass, railX, rung * n, lane, pi / 2);
    for (let n = -3; n <= 3; n++) box(wood, -5.4, 3.04, lane + n * 0.225, 0.87, 0.08, 0.11);
    // East passenger tram. Batch the chassis with the architecture.
    // Only the sliding door travels independently of the parked vehicle.
    wall(6, lane, 1.94, 2.42, 2.4);
    const rubber = material("#242431");
    box(teal, 5.94, 0.295, lane, 1.69, 0.13, 2.26);
    box(brass, 5.94, 0.35, lane, 1.7, 0.035, 2.28);
    box(wood, 5.94, 0.369, lane, 1.59, 0.029, 2.2);
    box(cream, 5.94, 2.285, lane, 1.74, 0.105, 2.35);
    box(teal, 5.94, 2.34, lane, 1.68, 0.06, 2.3);
    box(brass, 5.94, 2.22, lane, 1.76, 0.04, 2.36);
    box(teal, 6.67, 0.82, lane, 0.08, 0.98, 2.18);
    box(teal, 6.1, 0.59, lane, 0.46, 0.44, 0.94);
    box(leather, 6.1, 0.82, lane, 0.52, 0.13, 0.98);
    box(leather, 6.32, 1.14, lane, 0.11, 0.67, 0.98, 0, 0.08);
    for (const side of [-1, 1]) {
      const end = lane + side * 1.07;
      box(teal, 5.94, 0.798, end, 1.61, 0.89, 0.12);
      box(brass, 5.94, 1.23, end, 1.64, 0.065, 0.14);
      box(glass, 5.94, 1.73, end, 1.48, 0.91, 0.035);
      box(teal, 5.2, 0.82, lane + side * 0.775, 0.08, 0.9, 0.62);
      box(cream, 5.16, 1.11, lane + side * 0.775, 0.045, 0.088, 0.63);
      for (const x of [5.19, 6.67]) {
        box(brass, x, 1.72, end, 0.053, 1, 0.055);
        piece(
          new T.CylinderGeometry(0.265, 0.265, 0.14, 24),
          rubber,
          x,
          0.267,
          lane + side * 0.76,
          0,
          0,
          pi / 2,
        );
        piece(
          new T.CylinderGeometry(0.152, 0.152, 0.16, 20),
          brass,
          x,
          0.267,
          lane + side * 0.76,
          0,
          0,
          pi / 2,
        );
        piece(new T.SphereGeometry(0.068, 10, 8), light, x, 0.91, end + side * 0.067);
      }
    }
    for (const [w, h, y, m] of [
      [0.054, 0.73, 0.8, teal],
      [0.06, 0.044, 1.18, brass],
      [0.06, 0.043, 0.47, brass],
    ] as const) {
      const mesh = new T.Mesh(new T.BoxGeometry(w, h, 0.91), m);
      mesh.position.set(5.1, y, 0);
      mesh.castShadow = true;
      gate.add(mesh);
    }
    gate.position.z = lane;
    scene.add(gate);
    const { x, z } = bench;
    risers.forEach((h, i) => {
      const front = 6.5 - i * 0.46,
        depth = front - 4.03;
      box(wood, x, h - 0.06, front - depth / 2, 1.24, 0.12, depth);
      box(brass, x, h, front - 0.03, 1.24, 0.012, 0.03);
    });
    wall(x, z, 1.04, 0.5, 0.86);
    box(teal, x, 0.78, z, 1.08, 0.13, 0.5);
    for (const side of [-1, 1]) {
      box(wood, x + 0.44 * side, 0.56, z, 0.08, 0.4, 0.41);
      box(brass, x + 0.44 * side, 0.96, z - 0.2, 0.048, 0.63, 0.04);
    }
    box(wood, x, 1.14, z - 0.21, 1.06, 0.22, 0.06);
    stations.forEach(({ x, z }, index) => {
      wall(x, z, 0.72, 0.62, index ? 1.5 : 1.04);
      box(wood, x, 0.8, z, 0.72, 0.09, 0.62);
      for (const side of [-1, 1]) box(teal, x + side * 0.3, 0.4, z, 0.055, 0.8, 0.53);
      box(brass, x, 0.74, z, 0.7, 0.04, 0.6);
      if (index) {
        piece(new T.CylinderGeometry(0.23, 0.155, 0.19, 24), teal, x, 0.94, z);
        piece(new T.CylinderGeometry(0.235, 0.235, 0.032, 24), brass, x, 1.03, z);
        piece(new T.CylinderGeometry(0.207, 0.207, 0.02, 24), wood, x, 1.05, z);
        sprout.position.set(x, 1.06, z);
        for (let i = 0; i < 8; i++) {
          const leaf = new T.Mesh(new T.SphereGeometry(0.068, 8, 6), greens[i % 3]);
          leaf.scale.set(1, 3, 0.42);
          leaf.rotation.set(0.65, i * 0.8, 0.4);
          leaf.position.set(0.09 * Math.sin(i * 0.8), 0.14, 0.09 * Math.cos(i * 0.8));
          sprout.add(leaf);
        }
      }
    });
    const paper = new T.Mesh(new T.BoxGeometry(0.19, 0.24, 0.06), cream);
    const stripe = new T.Mesh(new T.BoxGeometry(0.195, 0.036, 0.065), teal);
    stripe.position.y = -0.072;
    packet.add(paper, stripe);
    for (const sign of [-1, 1]) {
      const leaf = new T.Mesh(new T.SphereGeometry(0.032, 10, 6), greens[1]);
      leaf.scale.set(0.78, 1.65, 1.12);
      leaf.position.set(0.031 * sign, 0.032, 0);
      leaf.rotation.z = -sign * 0.61;
      packet.add(leaf);
    }
    packet.position.set(stations[0].x, 0.97, stations[0].z);
    scene.add(packet, sprout);
    sprout.visible = false;
  }
  for (const [m, list] of batches) {
    const mesh = new T.Mesh(mergeGeometries(list), m);
    mesh.castShadow = !m.transparent;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  globe.visible = world === "Academy of Tomorrow";
  const doors = threshold(scene, teal, brass, glass, world);
  let exhibitLight = 1;
  return {
    volume,
    placeCart(z: number) {
      cart.position.z = z;
      cartBounds.front = z - 0.41;
      cartBounds.back = z + 0.34;
    },
    air,
    desk,
    gate,
    packet,
    sprout,
    walls,
    doors,
    sight: [
      ...walls,
      // The sunburst trim and reading-seat back extend beyond their bases.
      ...(world === "Academy of Tomorrow"
        ? [
            {
              left: bench.x - 0.55,
              right: bench.x + 0.55,
              front: bench.z - 0.26,
              back: bench.z - 0.13,
              height: 1.32,
            },
          ]
        : []),
      ...doors.leaves,
      { left: -2.1, right: 2.1, front: -0.45, back: 0.45, bottom: 3.16, height: 6.5 },
      { left: -7, right: 7, front: -10, back: 0, bottom: 5.35, height: 10 },
      ...[-1, 1].map((s) => ({
        left: 5.9 * s - 1.1,
        right: 5.9 * s + 1.1,
        front: -10,
        back: 0,
        bottom: 3.56,
        height: 6,
      })),
    ],
    update(
      t: number,
      dt = 0,
      shaded = false,
      daylight = 1,
      wind = 0.18,
      low = false,
      cameraZ = 0,
      cloud = 0.12,
      rain = 0,
    ) {
      exhibitLight +=
        ((shaded ? 0.2 : 1) - exhibitLight) * -Math.expm1(-4 * Math.max(0, Math.min(0.1, dt)));
      globe.rotation.y = t * 0.48;
      glow.intensity = (9 + Math.sin(t * 2)) * exhibitLight;
      air.step(dt, wind, cloud, rain, daylight, sun);
      breeze.value = t * 1.4;
      gust.value = wind;
      floor.roughness = 0.77 - 0.65 * rain;
      floor.metalness = 0.16 * rain;
      // Distant or low-tier foliage retains its colour without shadow pass work.
      foliage.children.forEach((m) => {
        if (!(m instanceof T.InstancedMesh)) return;
        const far = Math.abs(cameraZ - m.userData.center) > 10;
        m.count = Math.ceil(m.instanceMatrix.count * (far ? 0.34 : low ? 0.63 : 1));
        m.castShadow = !low && !far;
      });
      sun.position.x = 7 * Math.cos(t / 120);
      scene.environmentIntensity = 0.2 + 0.24 * daylight;
      sun.intensity = 0.48 + 3.1 * daylight;
    },
  };
}
