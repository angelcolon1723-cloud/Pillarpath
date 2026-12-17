import * as T from "three";

// Swatches are sRGB skin colours, never multipliers for the source photographs.
export const tones = [
  "#f1d4c5",
  "#e4bfa9",
  "#d4ac94",
  "#c69e80",
  "#b58c73",
  "#a47b62",
  "#906750",
  "#795444",
  "#614338",
  "#48312d",
];
export const guideDefaults = [tones[7], tones[2], tones[3]];
export function migrateTone(tone: string, guide: number) {
  const legacy = ["#ffffff", "#e6b6a0", "#ba8468", "#986248"].indexOf(tone);
  if (legacy < 0) return tone;
  return legacy === 0 ? guideDefaults[guide] : tones[Math.min(9, [7, 2, 3][guide] + 2 * legacy)];
}

// Median skin texels measured on each bundled UV map. Three decodes the map
// and the material colour from sRGB before the shader sees them.
const source = ["#693b2b", "#e4af8e", "#e1af89"];
export function skinMaterial(m: T.MeshStandardMaterial, guide: number) {
  m.toneMapped = false;
  m.roughness = 0.52;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.skinBase = { value: new T.Color(source[guide]) };
    shader.fragmentShader =
      "uniform vec3 skinBase;\n" +
      shader.fragmentShader
        .replace(
          "#include <map_fragment>",
          `
      vec3 detail = texture2D(map, vMapUv).rgb / skinBase;
      float value = dot(detail,vec3(0.27,0.59,0.14));
      // Retain lips, brows, creases and differences in local pigmentation.
      // Compress the photographic highlights gradually, keeping the
      // slope continuous through the cheek and forehead midtones.
      float lightSkin = smoothstep(.22,.79,diffuseColor.g);
      float high = max(0.,value-1.);
      float luma = pow(max(.001,min(value,1.)),1.14) + high/(1.+2.45*high);
      vec3 pigment = detail/max(value,.015);
      diffuseColor.rgb *= luma * mix(vec3(1.),pigment,.48);
    `,
        )
        .replace(
          "#include <opaque_fragment>",
          `
      // Preserve the direction and shadows of the scene lights without
      // applying the architectural warm grade a second time to skin.
      vec3 lightRatio=totalDiffuse/max(diffuseColor.rgb,vec3(0.008));
      float lightLevel=dot(lightRatio,vec3(.2126,.7152,.0722));
      float shade=.30+1.33*lightLevel/(.97+lightLevel);
      vec3 tint=mix(vec3(1.),lightRatio/max(lightLevel,.05),.16);
      vec3 skin=diffuseColor.rgb*shade*tint;
      // Keep a separate sheen even on deep complexions. Roll off the
      // brightest channels before converting the result back to sRGB.
      skin += totalSpecular * mix(.81,.41,lightSkin)/(1.+totalSpecular*5.);
      vec3 excess = max(skin-.69,0.);
      outgoingLight=min(skin,vec3(.69))+excess/(1.+excess*3.23);
      #include <opaque_fragment>
    `,
        );
  };
}
