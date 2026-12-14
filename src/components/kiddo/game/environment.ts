// Static scenery uses one draw per material and mesh type per site.
export function landscape(
  T: any,
  scene: any,
  sites: any[],
  interiors: any[],
  env: any,
  maps: any[],
) {
  const loader = new T.TextureLoader();
  const texture = (name: string, n: number) => {
    const tex = loader.load("/plaza/" + name + ".webp");
    tex.encoding = T.sRGBEncoding;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(n, n);
    maps.push(tex);
    return tex;
  };
  const stone = texture("sandstone_blocks_05", 2),
    wood = texture("brown_planks_03", 1);
  const masonry = texture("stone_brick_wall_001", 3);
  const leaves = new T.IcosahedronGeometry(1, 0),
    box = new T.BoxGeometry(),
    post = new T.CylinderGeometry(0.4, 0.52, 1, 9);
  const arch = new T.TorusGeometry(1, 0.105, 6, 20, Math.PI);
  const part = new T.Object3D();
  const mat = (color: number, map?: any, metalness = 0, roughness = 0.85) =>
    new T.MeshStandardMaterial({
      color: new T.Color(color).convertSRGBToLinear(),
      map: map || null,
      metalness,
      roughness,
    });
  const limestone = mat(0xfff4df, stone),
    oak = mat(0xffeedc, wood),
    brick = mat(0xe4cdb6, masonry);
  const brass = mat(0xdba86b, null, 0.64, 0.32),
    metal = mat(0x344656, null, 0.42, 0.4);
  const windowPane = mat(0x386477, null, 0.62, 0.14);
  const bulbs = new T.MeshBasicMaterial({ color: 0xffdea0 });
  const foliage = [0x285036, 0x4f7537, 0x7c923b, 0x314d38].map((c) => mat(c));
  const themes = [
    0x80462d, 0x354e60, 0x266285, 0x9d563e, 0x1c7373, 0x59587e, 0x855433, 0x43663d, 0x31486b,
  ].map((c) => mat(c));
  const details: any[] = [];
  let seed = 388;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  function site(parent: any, theme: number) {
    const batches = new Map<
      string,
      { geometry: any; material: any; matrices: any[]; fine: boolean }
    >();
    const put = (
      geometry: any,
      material: any,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      angle = 0,
      fine = false,
      lean = 0,
    ) => {
      const key = geometry.id + "-" + material.id + "-" + fine;
      if (!batches.has(key)) batches.set(key, { geometry, material, matrices: [], fine });
      part.position.set(x, y, z);
      part.scale.set(w, h, d);
      part.rotation.set(0, angle, lean);
      part.updateMatrix();
      batches.get(key)!.matrices.push(part.matrix.clone());
    };
    function tree(x: number, z: number, h: number) {
      put(post, oak, x, h * 0.33, z, 0.065 * h, h * 0.68, 0.065 * h);
      for (let k = 0; k < 6; k++) {
        const a = k * 2.4,
          r = h * (0.1 + random() * 0.1),
          y = h * (0.58 + random() * 0.28);
        put(
          post,
          oak,
          x + (Math.cos(a) * r) / 2,
          h * 0.52,
          z - (Math.sin(a) * r) / 2,
          0.027 * h,
          0.41 * h,
          0.027 * h,
          a,
          true,
          -0.52,
        );
        put(
          leaves,
          foliage[k % 4],
          x + Math.cos(a) * r,
          y,
          z - Math.sin(a) * r,
          0.21 * h,
          0.26 * h,
          0.22 * h,
          a,
        );
        for (let j = 0; j < 7; j++)
          put(
            leaves,
            foliage[(k + j) % 4],
            x + Math.cos(a) * r + (random() - 0.5) * h * 0.41,
            y + (random() - 0.44) * h * 0.44,
            z - Math.sin(a) * r + (random() - 0.5) * h * 0.41,
            0.105 * h,
            0.08 * h,
            0.12 * h,
            a,
            true,
          );
      }
    }
    // Open arcades, with recessed shop bays behind the outer pedestrian lane.
    const facade = theme === 0 || theme === 2 ? brick : limestone;
    const tint = themes[theme];
    for (const side of [-1, 1]) {
      const x = side * (theme === 6 ? 9.4 : 11.6);
      for (let i = -2; i <= 2; i++) {
        const z = 3.6 * i;
        if (theme !== 7) {
          put(box, facade, x, 2.9, z, 0.48, 5.8, 3.59);
          put(box, windowPane, x - side * 0.3, 2.35, z, 0.14, 3.7, 2.92);
          put(box, tint, x - side * 0.48, 4.74, z, 0.55, 0.61, 3.6);
          put(box, oak, x - side * 1.25, 5.55, z, 3.9, 0.28, 3.6);
          put(box, brass, x - side * 3.22, 5.54, z, 0.1, 0.22, 3.6);
          put(post, facade, x - side * 2.9, 1.93, z - 1.8, 0.47, 3.86, 0.47);
          put(
            arch,
            theme === 8 ? metal : brass,
            x - side * 2.9,
            3.65,
            z,
            1.76,
            1.51,
            1.75,
            Math.PI / 2,
          );
          for (let k = -2; k <= 2; k++)
            put(box, metal, x - side * 0.44, 2.4, z + k * 0.65, 0.09, 3.84, 0.065, 0, true);
          for (const y of [0.56, 3.35, 4.22])
            put(box, brass, x - side * 0.46, y, z, 0.09, 0.085, 3.3, 0, true);
          put(post, metal, x - side * 1.58, 4.93, z, 0.06, 1, 0.06, 0, true);
          put(post, bulbs, x - side * 1.58, 4.3, z, 0.41, 0.45, 0.41, 0, true);
        }
        if (theme === 7 || theme === 0 || (i % 2 === 0 && theme < 6))
          tree(side * (theme === 7 ? 5.8 : 13.8), z, 4.6 + random() * 3.6);
        if (theme === 6 || theme === 8) {
          for (let k = -3; k <= 3; k++)
            put(box, oak, side * 5.4, 5.95, z + k * 0.5, 2.1, 0.16, 0.12, 0, true);
        }
      }
    }
    for (const { geometry, material, matrices, fine } of batches.values()) {
      const mesh = new T.InstancedMesh(geometry, material, matrices.length);
      matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.castShadow = !fine;
      parent.add(mesh);
      if (fine) details.push(mesh);
    }
  }
  sites.forEach((s, i) => site(s.g, i));
  interiors.forEach((room, i) => {
    room.environment = env;
    site(room, 6 + i);
  });
  const gardens = new T.Group();
  scene.add(gardens);
  // Landscaped plaza promenade framing the central sight line.
  site(gardens, 7);
  gardens.scale.set(2.8, 1.65, 2.6);
  const distant = new T.Group();
  scene.add(distant);
  const peaks = new T.InstancedMesh(new T.ConeGeometry(1, 1, 10), mat(0x556779), 56);
  for (let i = 0; i < 56; i++) {
    const a = (i * 2 * Math.PI) / 56;
    part.position.set(Math.sin(a) * 156, -4, Math.cos(a) * 156);
    part.rotation.set(0, a, random() * 0.45 - 0.22);
    part.scale.set(26 + random() * 22, 25 + random() * 62, 33);
    part.updateMatrix();
    peaks.setMatrixAt(i, part.matrix);
  }
  peaks.frustumCulled = false;
  distant.add(peaks);
  const frustum = new T.Frustum(),
    vp = new T.Matrix4(),
    bounds = new T.Sphere(new T.Vector3(), 23);
  return (p: any, quality: number, cam: any) => {
    frustum.setFromProjectionMatrix(
      vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
    );
    // Normalize graphics tier before indexing distance budgets.
    const tier = Number.isFinite(quality) ? Math.max(0, Math.min(2, Math.round(quality))) : 0;
    const range = [26, 36, 46][tier];
    for (const mesh of details) {
      const b = mesh.parent.position;
      mesh.visible = mesh.parent.isScene || Math.hypot(b.x - p.x, b.z - p.z) < range;
    }
    for (const slot of sites) {
      const b = slot.g.position;
      const distance = Math.hypot(b.x - p.x, b.z - p.z);
      bounds.center.copy(b);
      slot.g.visible = frustum.intersectsSphere(bounds) && distance < [67, 85, 110][tier];
    }
  };
}

// Coalesce static masonry and trim without merging animated or player-built objects.
export function batchSolids(T: any, parents: any[]) {
  for (const parent of parents) {
    const sets = new Map<number, any[]>();
    for (const mesh of parent.children) {
      if (
        mesh.isInstancedMesh ||
        mesh.geometry?.type !== "BoxGeometry" ||
        mesh.material.transparent
      )
        continue;
      if (!sets.has(mesh.material.id)) sets.set(mesh.material.id, []);
      sets.get(mesh.material.id)!.push(mesh);
    }
    for (const group of sets.values()) {
      if (group.length < 4) continue;
      const batch = new T.InstancedMesh(new T.BoxGeometry(), group[0].material, group.length);
      const scale = new T.Vector3(),
        matrix = new T.Matrix4();
      group.forEach((mesh, i) => {
        const { width, height, depth } = mesh.geometry.parameters;
        scale.set(width, height, depth).multiply(mesh.scale);
        matrix.compose(mesh.position, mesh.quaternion, scale);
        batch.setMatrixAt(i, matrix);
        parent.remove(mesh);
        mesh.geometry.dispose();
      });
      batch.frustumCulled = false;
      batch.castShadow = batch.receiveShadow = true;
      parent.add(batch);
    }
  }
}
