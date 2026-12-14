import type { CapacitorConfig } from '@capacitor/cli';

/**
 * PillarPath Android packaging — STANDALONE by default (King's ruling
 * 2026-12-13: a real app like Instagram/Facebook, not a shell loading
 * the live site in a frame).
 *
 * Default build = the bundled native SPA in `native-app/dist` (screens
 * ship inside the APK; data comes from the live /api/native/* API with
 * a bearer token). There is deliberately NO `server.url`, so the app
 * can never silently turn back into a web-page frame.
 *
 * v1 test identity: appId `com.pillarpath.app.test`, name
 * "PillarPath Test" — installs BESIDE King's working shell beta
 * (`com.pillarpath.app`) instead of replacing it. The matching
 * applicationId / label / version live in android/app/build.gradle
 * (env-overridable there too); keep the two in step.
 *
 *   cd native-app && ../node_modules/.bin/vite build
 *   npx cap sync android
 *
 * Shell road (kept working, no longer the default): to rebuild the old
 * beta shell that loads the deployed site, set PILLARPATH_SHELL_URL
 * (legacy name PILLARPATH_WEB_URL still honored) for `cap sync`, and
 * build Gradle with PILLARPATH_APP_ID=com.pillarpath.app
 * PILLARPATH_APP_NAME=Pillarpath:
 *
 *   PILLARPATH_SHELL_URL=https://pillarpath.vercel.app npx cap sync android
 */
const shellUrl = process.env.PILLARPATH_SHELL_URL ?? process.env.PILLARPATH_WEB_URL;

const plugins: CapacitorConfig['plugins'] = {
  SplashScreen: {
    // Native medallion splash stays up until the app paints and hides
    // it (native-app/src/main.tsx; shell: HideNativeSplash in
    // src/routes/__root.tsx).
    launchAutoHide: false,
    backgroundColor: '#060614',
  },
  SystemBars: {
    // DARK = light icons/text on the dark brand bars. Edge-to-edge
    // with safe-area insets handled in CSS (viewport-fit=cover +
    // env(safe-area-inset-*)).
    style: 'DARK',
    insetsHandling: 'css',
    initialViewportFitValueHint: 'cover',
  },
};

const config: CapacitorConfig = shellUrl
  ? {
      appId: process.env.PILLARPATH_APP_ID ?? 'com.pillarpath.app',
      appName: process.env.PILLARPATH_APP_NAME ?? 'Pillarpath',
      webDir: 'dist',
      bundledWebRuntime: false,
      server: {
        url: shellUrl,
        androidScheme: 'https',
        cleartext: false,
      },
      android: {
        backgroundColor: '#060614',
      },
      plugins,
    }
  : {
      appId: process.env.PILLARPATH_APP_ID ?? 'com.pillarpath.app.test',
      appName: process.env.PILLARPATH_APP_NAME ?? 'PillarPath Test',
      webDir: 'native-app/dist',
      bundledWebRuntime: false,
      server: {
        // No url: bundled screens only. androidScheme https makes the
        // WebView origin https://localhost, which the live API trusts
        // (CORS + Better Auth trustedOrigins, Lane 1).
        androidScheme: 'https',
        cleartext: false,
      },
      android: {
        // Deep-space brand color so the WebView never flashes black or
        // white while the bundle paints.
        backgroundColor: '#060614',
      },
      plugins,
    };

export default config;
