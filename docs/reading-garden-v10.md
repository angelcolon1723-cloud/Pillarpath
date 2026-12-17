# PillarPath Practice 10 · Orchard Court and the Reading Garden

The Society of Becoming. Better than yesterday.

This is an offline owner test. It opens in Orchard Court. The Plaza menu remains available, including the guided everyday routines from GitHub commit `5532cdb`. This build uses the existing practice app ID and debug signing identity. It can update Practice 9. The educational application, accounts, family and classroom balances, parental approvals and production services are unchanged. Practice does not issue real Units. Units have no cash value and are non-refundable.

## Try the routes from the starting position

- **Appearance** — Open Menu and Customize explorer. Use the top bar for Front, Side, Rear and Face. Choose Complexion from the lower selector and compare Neutral, Court and Garden. Done in the top right returns to play. Choices are saved on this device.
- **Trellis** — Go straight left along the path between the planters. Climb the brass rungs, pause at the top and descend. The trellis has a fixed climb path. You cannot step off the top.
- **Passenger tram** — Go straight right from the start. Board, wait for the gate to close, then leave. This is a parked vehicle with a powered gate. It does not drive around the Court.
- **Books** — Move a few steps right and back toward the rear wall. Pull the book trolley on its rails, then push it back. Movement is constrained to the track.
- **Movement** — Hold the stick partway to walk, near its edge to run and past the ring to sprint. Jump while moving or hop while stationary. Duck, stop and let the pose settle onto one knee. Rise to stand. Walk up the wooden steps on the right, sit and stand.
- **Growing and saving** — Lift the packet from the left table, examine it away from the table, and carry it to the empty pot closer to the entrance. Plant the seeds or return them to the table. These props reset when you leave the scene. Reach the journal inside the Garden to try a seed budget and the solar exhibit to explore photosynthesis.
- **Garden doors** — Approach the middle seam straight on with both hands free. Both palm targets must reach the handles before the assisted swing. The inside approach, offset approach and hands-busy approach have automatic assistance. Walk back through the same doors.
- **Conditions** — The menu cycles clear, cloudy and rainy weather. Allow time for the change. Sound starts off. Enable it to compare stone and wood footsteps. After at least three uninterrupted seconds of gameplay, the menu shows a recent frame rate and 95th-percentile frame interval. A 30 FPS frame budget is about 33 ms. These samples stay on the device.

## What changed

The skin shader retains differences in the source photographs and compresses bright highlights gradually. Dark complexions retain a separate specular response. Hair cutouts write opaque edge pixels on the non-multisampled canvas. Eye highlights, clothing normals and weave have been adjusted. The camera fits the guide between the view controls and the measured palette bounds.

The existing guide bodies and textures remain in use. The MakeHuman bake script now exports the original finger pivots and skin indices alongside the existing binaries. Each hand has 15 added joints. Grip poses curl the fingers together. The two-link solver targets palm centres and drives leg placement on the ladder. Finger-by-finger collision, force feedback and unconstrained object manipulation are outside this implementation. The seed packet follows the solved grip. There can still be gaps, sliding or mesh overlap during blends. Door opening is assisted after initial contact. Foot placement outside the ladder still relies on the gait and floor-height logic.

The Court has a trellis, passenger tram, rail-mounted trolley and circulating water channels. Shaders animate leaf tips, cloud cover and reflected highlights. Fog, light colour and wet paving respond to weather. Footsteps use local filtered audio. Static parts share material batches. The renderer limits initial resolution on touch devices and scales drawing resolution, foliage count and shadow refresh with load. Mobile performance and preferred visual quality still require device testing.

## Verification

- Both TypeScript checks and the Vite practice build passed. The combined APK passed Gradle debug compilation, signing verification, alignment, ZIP integrity and byte comparison of all 50 bundled web assets. No remote server URL is configured in Capacitor. Package `com.pillarpath.app.practice`, version 1.0.10-practice (10), minimum API 24, target 36. SHA-256 `f83d3ac1ca004689399bc00284bf61dc4a71d96e4b114ea45ee80bdfd81ed823`.
- 82 selected tests passed. The separate camera sweep sampled 22,608 poses with the doors open and closed. It found zero lens intersections and a minimum boom radius of 1.65 m. The checks use geometry bounds and cannot rule out every moving obstruction.
- The three real skeletons passed the separate solver test at under 1 mm error for sampled full-contact targets on the doors, ladder, packet, carry, gate and trolley. A closed centre door stayed closed without contact and opened once both targets were reached. These are mathematical attachment points. They do not certify visual fingertip placement.
- Stepped Chromium tests at 320 × 480 and 360 × 640 exercised touch movement, jumping, crouching, stairs, seating, seeds, the ladder, trolley and tram. Other cases covered entry, exit, the journal, both solar lesson branches, workshop gates and restored appearance. Editor hit targets and overflow were also checked at 320 × 504, 360 × 540 and 640 × 320. The stepped tests suppress drawing and cannot measure FPS.
- The 320 × 480 footage combines four separate live Chromium sessions with startup waits trimmed, in order of books, ladder, tram and Garden. The Garden code is identical to the combined APK. The recording predates the additional guided routine menu in the separate Plaza. The software renderer measured 2.93, 5.35, 3.68 and 3.45 FPS during capture. The video file's 25 FPS cadence includes repeated frames. No speedup or generated scenes were used.
- No physical Android device was connected. Android installation, sustained 30 FPS, thermal stability, haptics, actual speaker output and live account or parental enforcement were not verified. No production database or financial flows were exercised.

## Rendered appearance and audio

The combined build produced 90 face crops at 320 × 480 across all three guides, ten tones and three lighting settings. Sampled brightness decreased with each successive swatch in all nine sets. Comparing each swatch to the median sRGB channels in a cheek patch gave mean absolute differences of 2.62 in neutral light, 7.66 in the Court and 8.07 in the Garden on a 0–255 scale. The patch covers columns 77–87 and rows 88–99 of the 120 × 146 crops. The old bright hairline was absent from the inspected ponytail views. The lightest lips can still look pale and the bob can cover one eye. These samples do not establish a match on every display or at every angle.

The 360 × 600 live recording of the combined build shows the view controls, full-body fit, palette extremes, door approach and entry. Both recordings are silent. A separate Chromium check detected 12 Web Audio step buffers spanning wood and rain-dampened stone, then no new footstep buffers after muting. The check observed the audio calls without measuring speaker output.

## Engineering decision

Keep Three.js and Capacitor through device evaluation. They support this small scene, the revised 46-joint guide rig and constrained interactions. The current motor uses swept camera checks, simple collision volumes, gravity and scripted interaction paths. It cannot provide general rigid-body manipulation, arbitrary handholds, moving passengers or full-body balance recovery. Those requirements need an animation authoring and physics pipeline before an eight-land rollout.

First measure the same route on low- and mid-range Android hardware during a 20-minute session. Compare cold start, p95 frame time, touch latency, GPU memory and thermal throttling with normal weather and rain. If performance or the cost of maintaining custom animation tools warrants a change, run a bounded comparison of Unity URP with animation rigging and Godot Mobile with AnimationTree and skeleton modifiers. Each would require new animation import, physics, lighting and Android lifecycle work. Unity adds a licensing and runtime-size review. Godot requires low-end Vulkan and compatibility-renderer trials. The [engine review](garden-engine-review.md) describes the Android boundary and Unreal tradeoffs.

Any proposed engine switch would need owner approval. Keep profile selection, parental policy, verified achievements, store approvals and separate family and classroom ledgers in the host. Send only the allowed scene and appearance snapshot to a private game activity. Recheck eligibility on resume. Accept only allowlisted educational requests and keep practice results outside real progression. No migration or additional land rollout took place.

## Reproducing the checks

Use Node 24 from the repository root. Run the native build in practice mode only. Set CHROMIUM_PATH to the local Chromium executable for browser scripts. Serve native-app/dist on port 3000.

```sh
(cd native-app && VITE_GARDEN_APPROVAL=1 ../node_modules/.bin/vite build --mode practice)
node_modules/.bin/tsc -p native-app
npm run typecheck
node --experimental-transform-types --test --test-isolation=none scripts/{garden-human,garden-camera,plaza-motion,interior-navigation,workshop,check-auth-invariant,sign-out-plan,with-app-env}.test.mjs
node --experimental-transform-types scripts/garden-contact.mjs
node --experimental-transform-types scripts/garden-clearance.mjs
GARDEN_URL=http://127.0.0.1:3000 node scripts/garden-check.mjs
node scripts/garden-lighting.mjs
for route in books ladder tram garden
do
  ROUTE=$route node scripts/garden-record.mjs
done
```

The recording scripts send movement and control inputs against the running game. They assume a slow software renderer. Review the event log and footage before interpreting results on a faster machine.
