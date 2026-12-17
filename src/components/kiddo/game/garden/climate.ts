import * as T from "three";

// A single tile of periodic value noise. Different octaves drift separately
// in the sky and in the reflected highlights on the irrigation channels.
function noiseTile() {
  const size = 128,
    bytes = new Uint8Array(size * size);
  let seed = 2141;
  const grid = Array.from({ length: 256 }, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
  const at = (x: number, y: number) => grid[(x & 15) + 16 * (y & 15)];
  const smooth = (x: number) => x * x * (3 - 2 * x);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x >> 3,
        v = y >> 3,
        dx = smooth((x % 8) / 8),
        dy = smooth((y % 8) / 8);
      const mix = (v: number) => at(u, v) * (1 - dx) + at(u + 1, v) * dx;
      bytes[y * size + x] = 255 * (mix(v) * (1 - dy) + mix(v + 1) * dy);
    }
  const texture = new T.DataTexture(bytes, size, size, T.RedFormat);
  texture.magFilter = texture.minFilter = T.LinearFilter;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

export function climate(scene: T.Scene) {
  const noise = noiseTile(),
    time = { value: 0 },
    cover = { value: 0 },
    skyLight = { value: 1 };
  const clouds = new T.Mesh(
    new T.PlaneGeometry(110, 110),
    new T.ShaderMaterial({
      uniforms: { noiseMap: { value: noise }, clockTime: time, cover, skyLight },
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 v;
      void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v;
      uniform sampler2D noiseMap;
      uniform float clockTime,cover,skyLight;
      void main(){
        vec2 p=v*1.35+vec2(clockTime*.002,0.);
        float n=texture2D(noiseMap,p).r*.66+texture2D(noiseMap,p*2.7+clockTime*.001).r*.24+texture2D(noiseMap,p*7.2).r*.1;
        float density=smoothstep(.58-cover*.48,.83-cover*.4,n);
        gl_FragColor=vec4(mix(vec3(.25,.32,.42),vec3(1.,.97,.89),skyLight*n),density*.83);
        #include <colorspace_fragment>
      }`,
    }),
  );
  clouds.rotation.x = Math.PI / 2;
  clouds.position.y = 15;
  clouds.renderOrder = -2;
  scene.add(clouds);
  const channel = new T.MeshStandardMaterial({ color: 0x408986, roughness: 0.16, metalness: 0.47 });
  channel.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { noiseMap: { value: noise }, clockTime: time });
    s.fragmentShader =
      "uniform sampler2D noiseMap; uniform float clockTime;\n" +
      s.fragmentShader.replace(
        "#include <normal_fragment_maps>",
        `
      vec3 world=(vec4(vViewPosition,0.)*viewMatrix).xyz-cameraPosition;
      vec2 stream=world.xz;
      float a=texture2D(noiseMap,stream*.36+vec2(.03,.07)*clockTime).r;
      float b=texture2D(noiseMap,stream*.63-vec2(.046,.01)*clockTime).r;
      normal=normalize(normal+mat3(viewMatrix)*vec3(a-.5,0.,b-.5)*.32);
    `,
      );
  };
  const fog = scene.fog as T.FogExp2;
  const warm = new T.Color(0xffe4c7),
    cool = new T.Color(0x97b1bc);
  const skySun = new T.Color(0xffe2ba),
    skyOvercast = new T.Color(0xd6e7ff);
  return {
    channel,
    dispose() {
      noise.dispose();
    },
    step(
      dt: number,
      wind: number,
      cloud: number,
      rain: number,
      daylight: number,
      sun: T.DirectionalLight,
    ) {
      time.value += dt * wind * 4;
      cover.value = cloud;
      skyLight.value = daylight;
      fog.density = 0.018 + 0.013 * cloud + 0.015 * rain;
      fog.color
        .copy(warm)
        .lerp(cool, cloud)
        .multiplyScalar(0.42 + 0.65 * daylight);
      scene.backgroundIntensity = 0.32 + 0.81 * daylight;
      sun.color.copy(skySun).lerp(skyOvercast, cloud);
    },
  };
}

// Make short, distance-paced impacts from the unlocked local wind buffer.
// No audio downloads or microphone access.
export function footfall(
  ac: AudioContext,
  buffer: AudioBuffer,
  wood: boolean,
  wet: number,
  side: number,
) {
  const hit = ac.createBufferSource(),
    band = ac.createBiquadFilter(),
    gain = ac.createGain(),
    pan = ac.createStereoPanner();
  hit.buffer = buffer;
  band.type = "lowpass";
  band.frequency.value = wood ? 410 : 1150 + wet * 640;
  band.Q.value = wood ? 3 : 1;
  const t = ac.currentTime;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(wood ? 0.21 : 0.16, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.145);
  pan.pan.value = side * 0.18;
  hit.connect(band).connect(gain).connect(pan).connect(ac.destination);
  hit.start(t, Math.random() * (buffer.duration - 0.2), 0.155);
}
