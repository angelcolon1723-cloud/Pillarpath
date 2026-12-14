import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
const pi = Math.PI;
export function explorer() {
  const root = new T.Group(),
    hip = new T.Bone(),
    spine = new T.Bone(),
    head = new T.Bone();
  root.add(hip);
  hip.position.y = 0.88;
  hip.add(spine);
  spine.add(head);
  head.position.y = 0.57;
  const mat = (color: string) => new T.MeshStandardMaterial({ color, roughness: 0.76 });
  const skin = mat("#ad6040"),
    hair = mat("#271723"),
    coat = mat("#137a86"),
    trim = mat("#ffb835"),
    ivory = mat("#fff3dc"),
    denim = mat("#24314a"),
    leather = mat("#924225"),
    ink = mat("#1d1522"),
    lip = mat("#793336");
  function put(
    parent: T.Object3D,
    g: T.BufferGeometry,
    m: T.Material,
    x: number,
    y: number,
    z: number,
  ) {
    const part = new T.Mesh(g, m);
    part.position.set(x, y, z);
    parent.add(part);
    part.castShadow = true;
    part.receiveShadow = true;
    return part;
  }
  function oval(
    p: T.Object3D,
    m: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    const a = put(p, new T.SphereGeometry(1, 20, 14), m, x, y, z);
    a.scale.set(w, h, d);
    return a;
  }
  function seam(p: T.Object3D, m: T.Material, r: number, ...pts: number[][]) {
    return put(
      p,
      new T.TubeGeometry(
        new T.CatmullRomCurve3(pts.map(([x, y, z]) => new T.Vector3(x, y, z))),
        18,
        r,
        8,
      ),
      m,
      0,
      0,
      0,
    );
  }
  // Tailored cross sections. Two joint skinning through the elbow and knee folds.
  function loft(parent: T.Bone, m: T.Material, rows: number[][], joint?: T.Bone) {
    const xyz: number[] = [],
      faces: number[] = [],
      bi: number[] = [],
      bw: number[] = [];
    rows.forEach(([y, width, depth, z = 0, x = 0], i) => {
      for (let j = 0; j < 32; j++) {
        const a = (j * pi) / 16,
          k = i * 32 + j,
          n = i * 32 + ((j + 1) % 32);
        xyz.push(x + width * Math.sin(a), y, z + depth * Math.cos(a));
        if (i) faces.push(k - 32, n - 32, k, n - 32, n, k);
        const f = joint ? T.MathUtils.smoothstep(joint.position.y - y, -0.09, 0.09) : 0;
        bi.push(0, 1, 0, 0);
        bw.push(1 - f, f, 0, 0);
      }
    });
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
    g.setIndex(faces);
    g.computeVertexNormals();
    if (!joint) return put(parent, g, m, 0, 0, 0);
    g.setAttribute("skinIndex", new T.Uint16BufferAttribute(bi, 4));
    g.setAttribute("skinWeight", new T.Float32BufferAttribute(bw, 4));
    const s = new T.SkinnedMesh(g, m);
    root.add(s);
    root.updateMatrixWorld(true);
    g.applyMatrix4(parent.matrixWorld);
    s.bind(new T.Skeleton([parent, joint]));
    s.frustumCulled = false;
    s.castShadow = true;
    return s;
  }
  loft(spine, skin, [
    [0.38, 0.081, 0.072],
    [0.56, 0.067, 0.065],
    [0.64, 0.08, 0.079],
  ]);
  loft(spine, coat, [
    [-0.09, 0.158, 0.118],
    [-0.065, 0.176, 0.132],
    [0.025, 0.183, 0.133],
    [0.16, 0.155, 0.12],
    [0.32, 0.195, 0.14],
    [0.39, 0.205, 0.123],
    [0.43, 0.148, 0.094],
    [0.45, 0.075, 0.07],
  ]);
  loft(spine, trim, [
    [-0.1, 0.156, 0.116],
    [-0.086, 0.177, 0.132],
    [-0.065, 0.178, 0.134],
  ]);
  seam(
    spine,
    ivory,
    0.006,
    [0, -0.07, 0.135],
    [0, 0.16, 0.122],
    [0, 0.32, 0.142],
    [0, 0.451, 0.07],
  );
  oval(spine, coat, 0, 0.405, -0.056, 0.204, 0.086, 0.157);
  put(spine, new RoundedBoxGeometry(0.31, 0.36, 0.17, 5, 0.065), trim, 0, 0.183, -0.19);
  put(spine, new RoundedBoxGeometry(0.265, 0.157, 0.082, 4, 0.036), leather, 0, 0.12, -0.276);
  put(
    spine,
    new RoundedBoxGeometry(0.095, 0.08, 0.014, 3, 0.01),
    ivory,
    0,
    0.29,
    -0.276,
  ).rotation.z = pi / 4;
  seam(spine, leather, 0.014, [-0.05, 0.34, -0.19], [0, 0.404, -0.19], [0.05, 0.34, -0.19]);
  loft(head, skin, [
    [-0.077, 0.001, 0.001, 0.055],
    [-0.065, 0.052, 0.063, 0.055],
    [-0.026, 0.098, 0.101, 0.03],
    [0.035, 0.133, 0.131, 0.012],
    [0.11, 0.143, 0.143],
    [0.18, 0.132, 0.129],
    [0.23, 0.081, 0.08],
    [0.26, 0.001, 0.001],
  ]);
  oval(head, skin, 0, 0.033, 0.137, 0.022, 0.022, 0.024);
  seam(head, lip, 0.005, [-0.041, 0.005, 0.134], [0, -0.006, 0.139], [0.041, 0.005, 0.134]);
  oval(head, hair, 0, 0.17, -0.036, 0.164, 0.148, 0.164);
  const eyes: T.Group[] = [],
    limbs: { side: number; arm: T.Bone; elbow: T.Bone; thigh: T.Bone; knee: T.Bone }[] = [];
  let seed = 4;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const curls = new T.InstancedMesh(new T.SphereGeometry(1, 10, 8), hair, 245);
  head.add(curls);
  curls.castShadow = true;
  for (let i = 0; i < curls.count; i++) {
    const a = rand() * pi * 2,
      b = rand() * 1.78,
      r = 0.028 + rand() * 0.024;
    const v = new T.Vector3(
      0.16 * Math.cos(a) * Math.sin(b),
      0.176 + 0.119 * Math.cos(b),
      -0.032 + 0.154 * Math.sin(a) * Math.sin(b),
    );
    if (i < 145)
      v.set(
        (i % 2 ? 1 : -1) * 0.146 + 0.092 * Math.cos(a) * Math.sin(b * 2),
        0.276 + 0.105 * Math.cos(b * 2),
        -0.082 + 0.103 * Math.sin(a) * Math.sin(b * 2),
      );
    curls.setMatrixAt(i, new T.Matrix4().makeScale(r, r * 1.1, r).setPosition(v));
  }
  for (const side of [-1, 1]) {
    oval(head, skin, side * 0.136, 0.042, 0, 0.023, 0.041, 0.023);
    oval(head, trim, side * 0.142, 0.015, 0.014, 0.009, 0.009, 0.009);
    const e = new T.Group();
    head.add(e);
    eyes.push(e);
    e.position.set(side * 0.055, 0.071, 0.128);
    e.rotation.y = side * 0.34;
    oval(e, ivory, 0, 0, 0, 0.032, 0.02, 0.011);
    oval(e, ink, 0, 0, 0.008, 0.016, 0.018, 0.008);
    oval(e, ivory, -0.005, 0.007, 0.016, 0.004, 0.004, 0.002);
    seam(
      head,
      hair,
      0.007,
      [side * 0.028, 0.11, 0.143],
      [side * 0.058, 0.12, 0.136],
      [side * 0.089, 0.111, 0.113],
    );
    seam(
      spine,
      leather,
      0.022,
      [side * 0.113, 0.035, -0.18],
      [side * 0.18, 0.23, 0.066],
      [side * 0.142, 0.408, 0.095],
      [side * 0.14, 0.443, -0.12],
      [side * 0.096, 0.336, -0.2],
    );
    const thigh = new T.Bone(),
      knee = new T.Bone(),
      arm = new T.Bone(),
      elbow = new T.Bone();
    hip.add(thigh);
    thigh.position.x = side * 0.09;
    thigh.add(knee);
    knee.position.y = -0.395;
    spine.add(arm);
    arm.position.set(side * 0.2, 0.36, 0);
    arm.add(elbow);
    elbow.position.y = -0.293;
    loft(
      thigh,
      denim,
      [
        [-0.753, 0.052, 0.056],
        [-0.71, 0.061, 0.064],
        [-0.656, 0.055, 0.062],
        [-0.54, 0.076, 0.085, -0.013],
        [-0.44, 0.065, 0.077],
        [-0.39, 0.073, 0.085, 0.01],
        [-0.345, 0.081, 0.087],
        [-0.215, 0.091, 0.105],
        [-0.096, 0.094, 0.128],
        [-0.04, 0.087, 0.121],
        [0.023, 0.068, 0.099],
      ],
      knee,
    );
    loft(knee, ivory, [
      [-0.401, 0.055, 0.06],
      [-0.36, 0.053, 0.057],
      [-0.334, 0.063, 0.065],
    ]);
    oval(knee, ivory, 0, -0.425, 0.042, 0.081, 0.058, 0.145);
    oval(knee, leather, 0, -0.391, 0.022, 0.077, 0.075, 0.112);
    for (let i = 0; i < 3; i++)
      seam(
        knee,
        ivory,
        0.005,
        [-0.04, -0.34 - i * 0.009, 0.065 + i * 0.017],
        [0, -0.322 - i * 0.01, 0.066 + i * 0.017],
        [0.04, -0.34 - i * 0.009, 0.065 + i * 0.017],
      );
    loft(
      arm,
      coat,
      [
        [-0.56, 0.045, 0.05],
        [-0.518, 0.059, 0.062],
        [-0.487, 0.067, 0.066],
        [-0.388, 0.065, 0.073],
        [-0.32, 0.07, 0.078],
        [-0.285, 0.072, 0.08],
        [-0.24, 0.07, 0.074],
        [-0.11, 0.078, 0.082],
        [-0.032, 0.085, 0.089],
        [0.032, 0.074, 0.071],
        [0.071, 0.039, 0.041],
        [0.077, 0.001, 0.001],
      ],
      elbow,
    );
    loft(elbow, trim, [
      [-0.284, 0.042, 0.044],
      [-0.268, 0.054, 0.055],
      [-0.234, 0.061, 0.064],
    ]);
    oval(elbow, skin, 0, -0.307, 0, 0.04, 0.064, 0.047);
    for (let j = 0; j < 4; j++)
      oval(
        elbow,
        skin,
        0,
        -0.357,
        -0.031 + j * 0.021,
        0.016,
        0.041 - Math.abs(j - 2) * 0.006,
        0.012,
      );
    oval(elbow, skin, -side * 0.028, -0.32, 0.039, 0.018, 0.042, 0.02).rotation.x = -0.49;
    limbs.push({ side, arm, elbow, thigh, knee });
  }
  return {
    root,
    style: (c: string, h: string, s: string) => {
      coat.color.set(c);
      hair.color.set(h);
      skin.color.set(s);
    },
    animate(t: number, phase: number, motion: number, wave: number) {
      hip.position.y = 0.88 + motion * 0.026 * Math.abs(Math.sin(phase));
      spine.rotation.y = 0.11 * motion * Math.sin(phase);
      spine.scale.y = 1 + 0.009 * Math.sin(t * 3);
      head.rotation.y = 0.13 * Math.sin(t * 1.9) * (1 - motion);
      head.rotation.z = wave * 0.16;
      for (const e of eyes) e.scale.y = 1 - 0.96 * Math.pow(Math.max(0, Math.cos(t * 1.81)), 320);
      for (const { side, arm, elbow, thigh, knee } of limbs) {
        const swing = motion * side * Math.sin(phase),
          lift = motion * Math.max(0, side * Math.cos(phase)),
          hello = side === -1 ? wave : 0;
        thigh.rotation.x = -0.49 * swing - 0.26 * lift;
        knee.rotation.x = 0.82 * lift + 0.055;
        arm.rotation.x = 0.39 * swing;
        arm.rotation.z = side * (0.144 + hello * 1.45);
        elbow.rotation.x = -0.19 - 0.23 * motion;
        elbow.rotation.z = side * hello * (1.2 + 0.38 * Math.sin(11 * t));
      }
    },
  };
}
