# PillarPath 5D development build

## Scope and source

The development base was aa693264cadabea0ab6940ce1dc206101bb6b9ea. The uploaded PillarPath-5D-Code-Only.zip (SHA-256 17cd30b6b0ec449ebea06e6adf25e9eb60c75878571192ab7b22708b433c4f13) identifies its source as the December 13 cut of 18eaeea. The original ZIP was unavailable for independent comparison. The supplied lockfile and migrations match the base. The repository supplied the missing launcher graphics, splash images and videos, Gradle wrapper JAR and existing debug keystore. No schema updates or production deployment were performed.

## Changes

- Reconciled the supplied standalone native bundle, Android portrait and splash configuration, Capacitor App, Browser and Splash Screen plugins, system bars, deep links and test package identity. Bundled the existing brand videos, favicon and logo plus five Fontsource Latin font families with licenses.
- Imported the supplied native bearer API, shared services for family data, fulfillment, roles, OTP and Society status, native CORS, login and reset screens, role gates, deep-link handling, screen locks and mobile layout adjustments. The Stripe webhook imports the extracted fulfillment service. Existing web database migrations are unchanged.
- Integrated the uploaded Plaza into the existing game screen. The normal app and isolated practice build use the same component. The native bundle includes Three.js r128. Fixed duplicate material and frame declarations and visibility-event typing.
- Included the procedural district architecture, animated residents, day cycle, fountains, avatar editor, transit, movement controls, audio and travel directory. Added rain with automatic, clear and manual modes, reduced-motion handling, lower mobile shadow update frequency, adjusted exposure, touch hint placement and camera starting view. Paused simulation behind dialogs.
- The five outdoor destinations are Chore Village, Vault Mountain, Studio Island, Market Harbor and Learning Lagoon. Showcase Gallery, Give Grove and Academy of Tomorrow have separate scenes. Added reflection prompts in the grove and academy. The journal offers a multiple-choice activity per world. These activities cannot grant Units. Vault still requires 50 saved Units and Market requires three completed chores.
- Resolved the Plaza save key at mount and deferred the connected indicator until server state succeeds. Added a build-time practice mode with separate local saves, disabled Unit transactions, no family requests and a separate Android package and URI scheme. Added a Playwright mobile regression script.

## Verification and limits

Web and native TypeScript, Vite web development compilation, full native bundling, practice bundling, both Gradle debug builds and both APK v2 signatures passed. Android minimum API 24 and target API 36. These are debug-signed personal builds. Use practice for testing without a live account. The full app retains the supplied live API default at pillarpath.vercel.app. Do not use real family accounts for QA. Set VITE_PP_API_ORIGIN to a compatible isolated backend for a staging build.

The separate account, sign-in, session, app-data and readiness tests passed 66 of 66. The script suite passed 182 of 195 with the same failures as the base (eight PWA metadata, three environment wrapper, one auth configuration and one migration layout). No changes to tests or auth policy were made to hide those failures.

Native Plaza server adapters for cloud saves, earning, spending, device passes, Crew and Live remain deferred. No physical Android device, authenticated test family, parental restriction walkthrough, cloud restore, live economy test or on-device frame-rate measurement was available. The artwork is procedural. The districts do not all have fully interactive building interiors. This is an alpha.

## Reproduction

Use Node 24, JDK 21, Android SDK 36 and the committed lockfile. Run from the repository root in a clean checkout.

```sh
npm ci
npm run typecheck
npm --prefix native-app run typecheck
npm run build:dev
npm --prefix native-app run build -- --mode practice
export PILLARPATH_APP_ID=com.pillarpath.app.practice
export PILLARPATH_APP_NAME="PillarPath Practice"
export PILLARPATH_VERSION_NAME=1.0.0-5d-practice
npx cap sync android
(cd android && ./gradlew assembleDebug)
```

Serve native-app/dist on local port 3000 and run CHROMIUM_PATH=/usr/bin/chromium node scripts/plaza-practice.mjs. To build the complete app use the normal native-app build without the practice flag, unset the three practice variables and repeat sync and Gradle. Keep PILLARPATH_SHELL_URL and PILLARPATH_WEB_URL unset. The root production build includes migrations and is unnecessary for Android.

## Mobile browser checks

The 390 × 844 Chromium touch test passed on the practice bundle. It completed the tutorial, checked both locked destination labels, attempted the locked Vault mission, tested incorrect and correct Chore Village responses, selected rain, edited and restored the avatar after reload, entered and exited all three interior scenes, opened the grove and planetarium reflections, and started and stopped the ride. It rejected external and API requests and reported no uncaught page errors. This verifies control paths, not rendering speed or physical device behavior.
