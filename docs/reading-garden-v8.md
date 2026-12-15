# Reading Garden camera review • Practice 8

PillarPath — The Society of Becoming. Better than yesterday.

## What changed

The phone recording shows steep overhead views around 0:04, 0:14 and 0:56 in Orchard Court. Finger positions and instantaneous device frame rates cannot be inferred from the clip. In Practice 7 the camera shortened the horizontal distance and added up to 2.25 metres of vertical lift near obstacles. A simulated straight approach to the side railing at 30 updates per second reproduced a peak angle of about 86 degrees despite a requested tilt of −2.4 degrees.

The Garden now keeps the requested tilt and searches for a nearby side view, including a short prediction based on actual movement. The camera checks clearance against the live door and scenery bounds, limits the speed of turns, and eases back out. Holding a direction preserves the heading through an automatic camera adjustment. Releasing and pushing again uses the new screen orientation. Manual orbit remains available. The focus is lower to give the feet more room.

## Verification

- Run `node --experimental-transform-types --test --test-isolation=none scripts/{garden-camera,plaza-motion,interior-navigation,workshop,check-auth-invariant,sign-out-plan,with-app-env}.test.mjs` in Bash with Node 24. All 69 selected tests passed. Camera tests cover the rear wall, railing, planter approach, sideways pass, settling, steering and recovery after orbiting. At 10, 30, 60 and 120 simulated updates per second the four approaches retained the commanded pitch and over 2.1 metres of horizontal separation. These are simulations using a subset of the Court collision boxes.
- Both TypeScript checks passed. Build the offline native practice bundle as in worlds-integration.md. Serve the output locally, then run `CHROMIUM_PATH=/usr/bin/chromium GARDEN_URL=http://127.0.0.1:3000 node scripts/garden-check.mjs`. The controlled-clock browser checks passed, including touch input, cancellation, pinch and recenter inputs, Garden entry and exit, the Sun lesson and journal, preferences, gates and the seven customization categories at 320×480, 320×504, 360×540 and 640×320. The checks suppress drawing.
- Android debug assembly passed for com.pillarpath.app.practice 1.0.8-practice (8), minimum API 24, target 36. APK signature and alignment verified. The signer matched Practice 7. All 47 web files matched the practice output and there was no configured server URL. SHA-256 d6b27db3142bd1c6890e00b370a19ba104898165c20307d3a9607fd6791f1487.

## Scope and device checks

Try walking backwards to the court boundary, then sideways between planters. Drag near a rail, release the stick and press recenter. Enter the Garden, approach the brass exhibit, visit the open journal on the left and return outside. Check visibility, delayed recentering and any change in travel direction.

The search uses approximate collision boxes and samples a limited set of angles. Tight corners or an obstacle that changes abruptly can still force a close view. A blocked orbit can pause until space opens. Installation, thermal behaviour, Android frame rate and touch feel on the owner's device remain unverified. This patch covers the Garden renderer. It leaves the older Plaza renderer, character assets, other land designs, production accounts, financial logic and database untouched. Offline practice cannot earn or spend Units. Live family and classroom security were not tested.

## Rendered capture

The final recording uses Chromium at 320×480 with SwiftShader enabled and scripted keyboard input. The first concurrent capture timed out during startup. A separate retry reached the rear wall, entered the Garden, reached the Sun and journal prompts, answered the journal and exited. The MP4 trims the first 16 seconds of startup and retains real-time playback. The rear wall occupies part of the left edge during the automatic turn. The avatar stays visible in the reviewed frames. The run measured 143 animation callbacks in 41.0 seconds (3.49 FPS), below the 30 FPS target. Recording overhead and GPU effects were not isolated. This is not an Android performance measurement.
