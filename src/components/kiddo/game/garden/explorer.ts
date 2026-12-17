import * as T from "three";
import { neutralPose, type Pose } from "./human.ts";
import { skinMaterial } from "./complexion.ts";
const V = T.Vector3,
  Q = T.Quaternion;
const restPose = neutralPose();
type GuideData = {
  parts: [string, number, number][];
  pivots: number[][];
  bottom: number;
  top: number;
};
export async function loadGuide(i: number) {
  const [res, digits] = await Promise.all([
    fetch("/plaza/guide-" + i + ".bin"),
    fetch("/plaza/guide-" + i + "-hands.json"),
  ]);
  if (!digits.ok) throw Error("Missing hand rig");
  const hands: { pivots: number[][]; edits: number[][] } = await digits.json();
  if (!res.ok) throw Error("Missing model");
  const data = await res.arrayBuffer();
  const size = new DataView(data).getUint32(0, true);
  const spec: GuideData = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size)));
  const group = new T.Group(),
    skeletonRoot = new T.Group();
  group.add(skeletonRoot);
  const joints = spec.pivots.concat(hands.pivots).map((a) => new V().fromArray(a));
  const parents = [-1, 0, 1, 2, 0, 4, 5, 1, 7, 8, 0, 10, 11, 1, 13, 14];
  // Three phalanges on each of five digits per wrist.
  hands.pivots.forEach((_, j) => parents.push(j % 3 ? 15 + j : j < 15 ? 9 : 15));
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
      const index = g.getAttribute("skinIndex");
      for (const [v, slot, bone] of hands.edits) index.setComponent(v, slot, bone);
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
    if (part === 0) skinMaterial(m, i);
    if (part >= 5) {
      m.alphaTest = 0.34;
      m.roughness = 0.57;
      // Desaturate bright edge texels in the hair cards, especially in sun.
      m.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <map_fragment>",
          `
          #include <map_fragment>
          diffuseColor.rgb *= smoothstep(.28,.84,diffuseColor.a)*.76+.22;
        `,
        );
      };
      // This canvas has no MSAA. Fractional coverage in its alpha channel
      // leaves bright, unpremultiplied pixels along the scalp in WebView.
      m.alphaToCoverage = false;
      tex.anisotropy = 8;
    }
    if (part === 1) {
      m.roughness = 0.89;
      m.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <map_fragment>",
          `
          #include <map_fragment>
          vec2 thread = vMapUv * 960.0;
          float strength = 1.0-smoothstep(.4,2.4,length(fwidth(thread)));
          diffuseColor.rgb *= 1.0 + .092 * strength * sin(thread.x*3.14159)*sin(thread.y*3.14159);
        `,
        );
      };
      m.normalMap = loader.load("/plaza/guide-" + name + "-normal.webp");
      m.normalScale.set(0.98, 0.98);
    }
    if (part === 4) {
      m.transparent = true;
      m.opacity = 0.77;
      m.alphaTest = 0.04;
      m.depthWrite = false;
    }
    if (part === 3) {
      m.roughness = 0.22;
      m.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <map_fragment>",
          `
          #include <map_fragment>
          float iris=1.0-smoothstep(.055,.38,diffuseColor.g);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.22,.72,.06))),iris*.53);
          diffuseColor.rgb *= mix(vec3(.84,.85,.87),vec3(1.34,1.17,1.08),iris);
        `,
        );
      };
      m.emissiveMap = tex;
      m.emissive.setScalar(0.046);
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
  // Two-link arm IK. Solve in shoulder-parent space, bias the elbow down
  // and out, then blend back into the animated gait as contact ends.
  const hand = new V(),
    goal = new V(),
    axis = new V(),
    pole = new V(),
    elbow = new V(),
    armQ = new Q(),
    foreQ = new Q();
  // In these guides the metacarpals extend diagonally beyond the
  // wrist pivot. Include this distance in the forearm link, then rotate
  // the hand in wrist space so its palm centre lands on the target.
  const palms = [new V(0.42, -0.6, 0.56), new V(-0.42, -0.6, 0.56)];
  const palmRotation = palms.map((v, j) =>
    new Q().setFromUnitVectors(
      v.clone().normalize(),
      bones[j ? 15 : 9].position.clone().normalize(),
    ),
  );
  function palm(out: T.Vector3, j: number) {
    return bones[j ? 15 : 9].localToWorld(out.copy(palms[j]));
  }
  const curlAxes = hands.pivots.map((_, j) => {
    const i = 16 + j,
      s = j < 15 ? 1 : -1;
    const direction = j % 3 === 2 ? bones[i].position : bones[i + 1].position;
    const inward = j % 15 < 3 ? new V(0.5 * s, -0.7, -0.7) : new V(-s, -0.3, -0.1);
    return new V().crossVectors(direction, inward).normalize();
  });
  function reach(id: number, side: number, weight: number, leg = false) {
    const a = bones[id],
      b = bones[id + 1],
      c = bones[id + 2];
    const u = b.position.length(),
      v = c.position.length() + (leg ? 0 : palms[side > 0 ? 0 : 1].length());
    a.parent!.worldToLocal(goal).sub(a.position);
    const d = T.MathUtils.clamp(goal.length(), Math.abs(u - v) + 0.001, u + v - 0.001);
    axis.copy(goal).normalize();
    if (leg) pole.set(side * 0.1, 0, 1);
    else pole.set(0.38 * side, -1, -0.22);
    pole.addScaledVector(axis, -pole.dot(axis)).normalize();
    const along = (u * u + d * d - v * v) / (2 * d);
    elbow
      .copy(axis)
      .multiplyScalar(along)
      .addScaledVector(pole, Math.sqrt(Math.max(0, u * u - along * along)));
    armQ.setFromUnitVectors(ankle.copy(b.position).normalize(), elbow.normalize());
    goal.copy(axis).multiplyScalar(d).addScaledVector(elbow, -u).normalize();
    foreQ.setFromUnitVectors(ankle.copy(c.position).normalize(), goal);
    foreQ.premultiply(temp.copy(armQ).invert());
    a.quaternion.slerp(armQ, weight);
    b.quaternion.slerp(foreQ, weight);
    if (leg) c.quaternion.slerp(temp.copy(armQ).multiply(foreQ).invert(), weight);
    else c.quaternion.slerp(palmRotation[side > 0 ? 0 : 1], weight);
  }
  let kneel = 0,
    lastTime = 0;
  function animate(
    t: number,
    phase: number,
    motion: number,
    wave: number,
    run: number,
    settings: string[],
    reading = 0,
    pose: Pose = restPose,
  ) {
    const [, hair, tint, skin, nose, accessory] = settings;
    const { lift: flight, seat, landing, crouch, carry, balance } = pose;
    const squat =
      crouch * 0.76 + landing * 0.52 + (pose.hand && !pose.handles ? 0.37 * pose.reach : 0);
    const ladder = pose.ladder !== undefined;
    // Settle from a moving squat onto one knee when the stick is released.
    const settling = crouch > 0.97 && motion < 0.03 && !ladder && !seat && !flight;
    kneel +=
      (Number(settling) - kneel) * -Math.expm1(-(settling ? 3 : 12) * Math.max(0, t - lastTime));
    lastTime = t;
    if (pose.stride > 0) {
      phase = (group.parent!.position.x + group.parent!.position.z) * 7;
      motion = pose.stride;
    }
    motion *= 1 - flight * 0.75;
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
    smile[0] = 0.09 + 0.52 * wave + 0.06 * Math.sin(t * 1.4);
    smile[1] = Math.pow(Math.max(0, Math.cos(1.67 * t + 2)), 370);
    smile[2] = Number(nose);
    bones[1].rotation.set(
      0.008 * Math.sin(t * 2.8) +
        run * 0.13 +
        reading * 0.14 +
        squat * 0.45 +
        pose.reach * (ladder ? 0.05 : pose.handles ? 0.16 : 0.38) +
        flight * 0.13,
      0.095 * motion * Math.sin(phase),
      0.015 * motion * Math.cos(phase),
    );
    bones[3].rotation.set(
      0.025 * Math.sin(2 * t) +
        reading * 0.34 +
        pose.reach * (ladder ? -0.32 : 0.27) +
        carry * 0.1 -
        squat * 0.25,
      (0.063 + 0.066 * reading) * Math.sin(1.6 * t) * (1 - motion) + pose.gaze,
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
      const step = ladder ? pose.reach * (0.48 + 0.4 * s * Math.cos(Math.PI * pose.ladder!)) : 0;
      const hip =
        kneel * (s > 0 ? 1.54 : 0.09) +
        step +
        seat * 1.48 +
        squat * (1 - kneel) +
        flight * (0.47 + s * 0.28);
      const knee =
        kneel * (s > 0 ? 1.54 : 1.58) +
        1.54 * step +
        seat * 1.43 +
        squat * 1.96 * (1 - kneel) +
        flight * 0.95;
      rotate(k, -stride - 0.38 * lift - hip, 0, thigh);
      rotate(k + 1, bend + knee, 0, shin);
      rotate(k + 2, stride - 0.39 * bend + hip - knee + (s < 0 ? 1.37 * kneel : 0), 0, foot);
      rotate(
        k + 3,
        0.38 * swing - 0.1 * hi - squat * 0.68 - seat * 0.26,
        s * (flight * 0.64 + balance * 0.48 + hi * 1.39 + 0.024 * Math.sin(t * 2)),
        upper,
      );
      rotate(
        k + 4,
        -0.55 * reading - 0.23 * motion - 0.51 * run - 0.3 * hi,
        s * hi * (1.29 + 0.28 * Math.sin(t * 10)),
        lower,
      );
      bones[k + 5].rotation.set(0, 0, s * hi * 0.18 * Math.cos(10 * t));
      bones[k + 2].updateWorldMatrix(true, false);
      ankle.setFromMatrixPosition(bones[k + 2].matrixWorld);
      min = Math.min(min, ankle.y - joints[k + 2].y * scale);
    }
    // Correct the lower supporting ankle without moving the camera pivot.
    skeletonRoot.position.y +=
      (-spec.bottom * scale - min + group.parent!.position.y + 0.006) / scale;
    if (pose.feet) {
      // Lower the pelvis before solving both feet in world coordinates.
      const target = -spec.bottom - 0.056 / scale;
      skeletonRoot.position.y += (target - skeletonRoot.position.y) * pose.reach;
      for (const { k, s } of limbs) {
        const f = pose.feet[s > 0 ? 0 : 1];
        goal.set(f.x, f.y + (joints[k + 2].y - spec.bottom) * scale + 0.027, f.z);
        reach(k, s, pose.reach, true);
      }
    }
    const closing = pose.handles || ladder ? pose.reach : Math.max(pose.reach * 0.67, carry * 0.53);
    curlAxes.forEach((axis, j) => {
      bones[16 + j].quaternion.setFromAxisAngle(
        axis,
        (0.07 + 0.87 * closing) * (j % 15 < 3 ? 0.56 : j % 3 === 2 ? 0.68 : 1),
      );
    });
    for (const { k, s } of limbs) {
      const target = pose.hands?.[s > 0 ? 0 : 1] ?? pose.hand;
      if ((target && pose.reach > 0) || carry > 0.001 || reading > 0.001) {
        goal.set(s * 0.093, 1.07 + reading * 0.06, 0.36).applyMatrix4(group.parent!.matrixWorld);
        if (target) {
          hand.set(target.x, target.y, target.z);
          if (pose.handles) hand.x = -s * Math.abs(target.x);
          else if (!pose.hands) {
            hand.x += s * 0.093 * Math.cos(group.parent!.rotation.y);
            hand.z -= s * 0.093 * Math.sin(group.parent!.rotation.y);
          }
          goal.lerp(hand, pose.reach);
        }
        reach(k + 3, s, Math.max(pose.reach, carry, reading));
      }
    }
  }
  return {
    group,
    palm,
    foot(out: T.Vector3, j: number) {
      const k = j ? 12 : 6;
      bones[k].getWorldPosition(out);
      out.y -= (joints[k].y - spec.bottom) * scale + 0.027;
      return out;
    },
    grip(out: T.Vector3) {
      return palm(out, 0).lerp(palm(hand, 1), 0.5);
    },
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
  const root = new T.Group(),
    probe = new V();
  let active: Awaited<ReturnType<typeof loadGuide>> | undefined,
    requested = -1,
    dead = false;
  return {
    root,
    touched(target: { x: number; y: number; z: number }) {
      if (!active) return false;
      return [0, 1].every((j) => {
        const p = active!.palm(probe, j);
        return (
          Math.hypot(p.x - (j ? 1 : -1) * Math.abs(target.x), p.y - target.y, p.z - target.z) <
          0.035
        );
      });
    },
    grip(out: T.Vector3) {
      return active?.grip(out);
    },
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
      pose: Pose = restPose,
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
      active?.animate(t, phase, blend, wave, run, settings, reading, pose);
    },
  };
}
