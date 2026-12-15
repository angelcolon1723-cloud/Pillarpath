import * as T from "three";
const V = T.Vector3,
  Q = T.Quaternion;
type GuideData = {
  parts: [string, number, number][];
  pivots: number[][];
  bottom: number;
  top: number;
};
async function loadGuide(i: number) {
  const res = await fetch("/plaza/guide-" + i + ".bin");
  if (!res.ok) throw Error("Missing model");
  const data = await res.arrayBuffer();
  const size = new DataView(data).getUint32(0, true);
  const spec: GuideData = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size)));
  const group = new T.Group(),
    skeletonRoot = new T.Group();
  group.add(skeletonRoot);
  const joints = spec.pivots.map((a) => new V().fromArray(a));
  const parents = [-1, 0, 1, 2, 0, 4, 5, 1, 7, 8, 0, 10, 11, 1, 13, 14];
  const bones: T.Bone[] = [];
  parents.forEach((parent, n) => {
    const b = new T.Bone();
    b.position.copy(joints[n]);
    if (parent >= 0) b.position.sub(joints[parent]);
    (bones[parent] || skeletonRoot).add(b);
    bones.push(b);
  });
  skeletonRoot.updateMatrixWorld(true);
  const rig = new T.Skeleton(bones);
  let off = size + 4;
  const loader = new T.TextureLoader();
  const meshes = spec.parts.map(([name, n, count], part) => {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(new Float32Array(data, off, n * 3), 3));
    off += n * 12;
    g.setAttribute("uv", new T.BufferAttribute(new Float32Array(data, off, n * 2), 2));
    off += n * 8;
    g.setAttribute("skinIndex", new T.BufferAttribute(new Uint8Array(data, off, n * 4), 4));
    off += n * 4;
    g.setAttribute("skinWeight", new T.Float32BufferAttribute(new Uint8Array(data, off, n * 4), 4));
    off += n * 4;
    if (!part) {
      g.morphTargetsRelative = true;
      g.morphAttributes.position = Array.from({ length: 3 }, () => {
        const a = new T.Float32BufferAttribute(new Int16Array(data, off, n * 3), 3);
        off += n * 6;
        for (let j = 0; j < a.array.length; j++) a.array[j] /= 10000;
        return a;
      });
    }
    g.setIndex(new T.BufferAttribute(new Uint16Array(data, off, count), 1));
    off = (off + count * 2 + 3) & ~3;
    g.computeVertexNormals();
    const tex = loader.load("/plaza/guide-" + name + ".webp");
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    const m = new T.MeshStandardMaterial({
      map: tex,
      roughness: part === 3 ? 0.28 : 0.78,
      side: T.DoubleSide,
      alphaTest: part >= 3 ? 0.31 : 0,
    });
    if (part === 1) {
      m.normalMap = loader.load("/plaza/guide-" + name + "-normal.webp");
      m.normalScale.set(0.58, 0.58);
    }
    if (part === 4) {
      m.transparent = true;
      m.opacity = 0.77;
      m.alphaTest = 0.04;
      m.depthWrite = false;
    }
    if (part === 3) {
      m.emissiveMap = tex;
      m.emissive.setScalar(0.32);
    }
    const mesh = new T.SkinnedMesh(g, m);
    mesh.frustumCulled = false;
    mesh.normalizeSkinWeights();
    mesh.bind(rig, new T.Matrix4());
    mesh.castShadow = part !== 4;
    mesh.receiveShadow = true;
    skeletonRoot.add(mesh);
    return mesh;
  });
  const scale = [1.72, 1.83, 1.66][i] / (spec.top - spec.bottom);
  group.scale.setScalar(scale);
  // Determine rest rotations from the individual neutral pose, including arm spread.
  const limbs = [4, 10].map((k, j) => {
    const s = j ? -1 : 1;
    const align = (id: number, x: number, z: number) =>
      new Q().setFromUnitVectors(
        joints[id + 1].clone().sub(joints[id]).normalize(),
        new V(x, -1, z).normalize(),
      );
    const thigh = align(k, 0.024 * s, 0.04),
      shin = align(k + 1, 0.012 * s, -0.04);
    const upper = align(k + 3, 0.145 * s, -0.04),
      lower = align(k + 4, 0.016 * s, 0.15);
    return {
      k,
      s,
      thigh,
      shin: thigh.clone().invert().multiply(shin),
      foot: shin.clone().invert(),
      upper,
      lower: upper.clone().invert().multiply(lower),
    };
  });
  // Fit thin wire frames to the actual eye surface of this guide.
  const glasses = new T.Group(),
    metal = new T.MeshStandardMaterial({ metalness: 0.65, roughness: 0.28 });
  const bounds = new T.Box3().setFromBufferAttribute(
    meshes[3].geometry.getAttribute("position") as T.BufferAttribute,
  );
  glasses.position.set(0, (bounds.min.y + bounds.max.y) / 2, bounds.max.z + 0.116).sub(joints[3]);
  bones[3].add(glasses);
  const wire = (points: T.Vector3[]) =>
    glasses.add(
      new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points), 18, 0.015, 6), metal),
    );
  for (const sign of [-1, 1]) {
    const rim = new T.Mesh(new T.TorusGeometry(0.245, 0.019, 7, 38), metal);
    rim.scale.y = 0.87;
    rim.position.x = sign * 0.32;
    glasses.add(rim);
    wire([
      new V(0.56 * sign, 0, 0),
      new V(0.75 * sign, 0.02, -0.44),
      new V(0.78 * sign, 0.02, -1.06),
    ]);
  }
  wire([new V(-0.08, 0.03, 0), new V(0, 0.067, 0.052), new V(0.08, 0.03, 0)]);
  const smile = meshes[0].morphTargetInfluences!;
  const temp = new Q(),
    rot = new T.Euler(),
    ankle = new V();
  const rotate = (id: number, x: number, z: number, rest: T.Quaternion) =>
    bones[id].quaternion.copy(temp.setFromEuler(rot.set(x, 0, z))).multiply(rest);
  function animate(
    t: number,
    phase: number,
    motion: number,
    wave: number,
    run: number,
    settings: string[],
    reading = 0,
  ) {
    const [, hair, tint, skin, nose, accessory] = settings;
    glasses.visible = settings[6] !== "None";
    metal.color.set(
      settings[6] === "Silver" ? "#d0e2ed" : settings[6] === "Gold" ? "#ffc464" : "#221d24",
    );
    meshes[0].material.color.set(skin);
    meshes[1].material.color.set(tint);
    for (let h = 0; h < 3; h++) meshes[5 + h].visible = h === Number(hair);
    meshes[2].material.color.set(
      accessory === "Pine"
        ? "#327669"
        : accessory === "Ink"
          ? "#363a46"
          : accessory === "Amber"
            ? "#e19643"
            : "#ffffff",
    );
    smile[0] = 0.18 + 0.48 * wave + 0.06 * Math.sin(t * 1.4);
    smile[1] = Math.pow(Math.max(0, Math.cos(1.67 * t + 2)), 370);
    smile[2] = Number(nose);
    bones[1].rotation.set(
      0.008 * Math.sin(t * 2.8) + run * 0.13 + reading * 0.14,
      0.095 * motion * Math.sin(phase),
      0.015 * motion * Math.cos(phase),
    );
    bones[3].rotation.set(
      0.025 * Math.sin(2 * t) + reading * 0.34,
      (0.083 + 0.066 * reading) * Math.sin(1.6 * t) * (1 - motion),
      wave * 0.07,
    );
    let min = Infinity;
    for (const { k, s, thigh, shin, foot, upper, lower } of limbs) {
      const swing = s * motion * Math.sin(phase),
        lift = motion * Math.max(0, s * Math.cos(phase)),
        hi = s < 0 ? wave : 0;
      // Use a near-linear support stroke in distance space, retaining a
      // rounded arc for the lifted leg. Match stride to this rig's leg length.
      const legLength =
        (joints[k].distanceTo(joints[k + 1]) + joints[k + 1].distanceTo(joints[k + 2])) * scale;
      const sweep = Math.min(0.82, Math.PI / (2 * (4.45 - 1.4 * run) * legLength));
      const curve = s * Math.sin(phase);
      const contact = (2 / Math.PI) * Math.asin(curve);
      const stride = motion * Math.asin(sweep * (s * Math.cos(phase) > 0 ? curve : contact)),
        bend = lift * (0.75 + run * 0.4);
      rotate(k, -stride - 0.38 * lift, 0, thigh);
      rotate(k + 1, bend, 0, shin);
      rotate(k + 2, stride - 0.39 * bend, 0, foot);
      rotate(k + 3, 0.38 * swing - 0.1 * hi, s * (hi * 1.39 + 0.024 * Math.sin(t * 2)), upper);
      rotate(
        k + 4,
        -0.55 * reading - 0.23 * motion - 0.51 * run - 0.3 * hi,
        s * hi * (1.29 + 0.28 * Math.sin(t * 10)),
        lower,
      );
      bones[k + 5].rotation.z = s * hi * 0.18 * Math.cos(10 * t);
      bones[k + 2].updateWorldMatrix(true, false);
      ankle.setFromMatrixPosition(bones[k + 2].matrixWorld);
      min = Math.min(min, ankle.y - joints[k + 2].y * scale);
    }
    // Correct the lower supporting ankle without moving the camera pivot.
    skeletonRoot.position.y += (-spec.bottom * scale - min + 0.006) / scale;
  }
  return {
    group,
    animate,
    dispose() {
      rig.dispose();
      metal.dispose();
      glasses.children.forEach((o) => {
        if (o instanceof T.Mesh) o.geometry.dispose();
      });
      for (const m of meshes) {
        m.geometry.dispose();
        m.material.normalMap?.dispose();
        m.material.map?.dispose();
        m.material.dispose();
      }
    },
  };
}
export function explorer(status: (message: string) => void) {
  const root = new T.Group();
  let active: Awaited<ReturnType<typeof loadGuide>> | undefined,
    requested = -1,
    dead = false;
  return {
    root,
    dispose() {
      dead = true;
      active?.dispose();
      root.clear();
    },
    animate(
      t: number,
      phase: number,
      blend: number,
      wave: number,
      run: number,
      settings: string[],
      reading = 0,
    ) {
      const index = Number(settings[0]);
      if (requested !== index) {
        requested = index;
        status("Preparing explorer…");
        loadGuide(index)
          .then((model) => {
            if (dead || requested !== index) {
              model.dispose();
              return;
            }
            active?.dispose();
            root.clear();
            active = model;
            root.add(model.group);
            status("");
          })
          .catch(() => {
            if (!dead && requested === index) status("Explorer unavailable. Choose another guide.");
          });
      }
      active?.animate(t, phase, blend, wave, run, settings, reading);
    },
  };
}
