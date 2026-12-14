import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import { defineConfig } from "vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/**
 * PillarPath standalone native SPA (Lane 2).
 *
 * The screens are the web app's own components, imported verbatim from
 * ../src through the `@/` alias. Only the server seam is swapped: every
 * `*-server` module (TanStack server functions) and the auth client are
 * aliased to shims in ./src/shims + ./src/lib that talk to the Lane 1
 * REST API at https://pillarpath.vercel.app/api/native/* with a bearer
 * token. Nothing here loads the live site in a frame.
 */
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

const SHIMS: Array<[RegExp, string]> = [
  [/^@\/lib\/pillarpath-server$/, "./src/shims/pillarpath-server.ts"],
  [/^@\/lib\/society-server$/, "./src/shims/society-server.ts"],
  [/^@\/lib\/teacher-server$/, "./src/shims/teacher-server.ts"],
  [/^@\/lib\/roles-server$/, "./src/shims/roles-server.ts"],
  [/^@\/lib\/plaza-pass-server$/, "./src/shims/plaza-pass-server.ts"],
  [/^@\/lib\/fulfillment-server$/, "./src/shims/fulfillment-server.ts"],
  [/^@\/lib\/corporate-server$/, "./src/shims/corporate-server.ts"],
  [/^@\/lib\/auth\/login-otp$/, "./src/shims/login-otp.ts"],
  [/^@\/lib\/auth\/social-providers-list$/, "./src/shims/social-providers-list.ts"],
  [/^@\/lib\/auth\/client$/, "./src/lib/auth-client.ts"],
  [/^@\/lib\/auth\/use-current-user$/, "./src/lib/use-current-user.ts"],
  [/^@\/lib\/auth\/gates$/, "./src/lib/gates.tsx"],
  // Copied where TanStack-router coupling forces it (see README):
  [/^@\/components\/role-gate$/, "./src/lib/RoleGate.tsx"],
];

/**
 * Two surgical rewrites on otherwise-verbatim web components:
 * 1. External navigation (`window.location.href = <checkoutUrl>`,
 *    `window.open(<fileUrl>)`) must never take the bundled app away —
 *    it opens in the Capacitor Browser instead (globalThis hook set in
 *    main.tsx; plain window.open fallback when previewing in a browser).
 * 2. Rank/hallway art under /designs (16MB) is not bundled; point at
 *    the live origin so the Wisdom Room still wears its real art.
 */
function nativeRewrites(): Plugin {
  return {
    name: "pillarpath-native-rewrites",
    enforce: "pre",
    transform(code, id) {
      const sharedRoot = here("../src/").replace(/\\/g, "/");
      if (!id.replace(/\\/g, "/").startsWith(sharedRoot)) return null;
      let out = code;
      out = out.replace(
        /window\.location\.href\s*=\s*([^;\n]+);/g,
        "globalThis.__ppOpenExternal?.($1);",
      );
      out = out.replace(/window\.open\(([^,)]+)[^)]*\);/g, "globalThis.__ppOpenExternal?.($1);");
      out = out.split('"/designs/').join('"https://pillarpath.vercel.app/designs/');
      // Plaza's three.js r128 global build ships in the bundle
      // (public/vendor) instead of loading from a CDN at runtime;
      // the CDN URLs remain as fallbacks in the component.
      out = out.replace(
        '"https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"',
        '"/vendor/three.min.js"',
      );
      return out === code ? null : out;
    },
  };
}

export default defineConfig({
  plugins: [
    {
      name: "native-brand-assets",
      configResolved(config) {
        if (config.mode !== "practice" && config.env.VITE_GARDEN_APPROVAL !== "1") return;
        const expected = readFileSync(here("../scripts/garden-assets.txt"), "utf8")
          .trim()
          .split("\n");
        if (expected.some((name) => !existsSync(here("../public/plaza/" + name)))) {
          execFileSync("python3", [here("../scripts/garden-guides.py")], { stdio: "inherit" });
        }
      },
      generateBundle() {
        for (const fileName of [
          ...readdirSync(here("../public/plaza")).map((name) => "plaza/" + name),
          "splash-launch.mp4",
          "splash-kids.mp4",
          "favicon.svg",
          "logo.png",
        ])
          this.emitFile({
            type: "asset",
            fileName,
            source: readFileSync(here("../public/" + fileName)),
          });
      },
    },
    nativeRewrites(),
    tailwindcss(),
    viteReact(),
  ],
  resolve: {
    alias: [
      ...SHIMS.map(([find, replacement]) => ({ find, replacement: here(replacement) })),
      { find: /^@\/(.*)$/, replacement: here("../src/$1") },
    ],
  },
  build: {
    outDir: "dist",
    // The plaza game + studio make one honest big chunk; it ships in the
    // APK, not over the network, so no code-splitting games for v1.
    chunkSizeWarningLimit: 4000,
  },
  server: { host: "127.0.0.1", port: 5174, strictPort: true },
  preview: { host: "127.0.0.1", port: 5175, strictPort: true },
});
