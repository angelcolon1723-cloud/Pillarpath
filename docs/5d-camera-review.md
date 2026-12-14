# PillarPath 5D camera and rendering review

This is a development candidate for physical testing. Base commit 68176439f1c3bcf76d81037d55325e87f45e1ba3. The changes are confined to the game, native asset packaging, art, tests and this review.

## Evidence and changes

- The old Shift code assigned a sinusoidal camera roll of up to 0.07 radians (4 degrees). The follow camera smoothed its position separately from its aim, so direction changes could also pitch the view. The new rig applies a filtered yaw, pitch and arm length to the actor's horizontal position. The aim stays at a fixed height. Walking bob and jumps cannot drive the camera. Shift retains its game effects without rolling the view.
- The original pointer code rotated on every movement but classified a walk by the final displacement alone. A drag returning to its start could trigger a walk. The second pointer could also take over orbit tracking with stale coordinates during a pinch. There is now an eight-pixel threshold, exclusive pinch handling, pointer capture and cancellation on blur. Tilt was already opt-in. Its behavior on physical gyroscopes still needs testing.
- A shared motor integrates acceleration and braking for both room and outdoor movement. It respects analog stick magnitude and limits diagonal speed. It clamps long stalls at 100 ms to avoid giant leaps. At sustained rates below 10 FPS simulation time slows. World navigation plans around fixed architecture, fountains and locked zones. The collision approximation uses padded boxes. Curved surfaces, decorative meshes and new player construction can still clip. Rail supports are offset from the village entrances. Labels fade near the camera.
- The outdoor districts have themed arcades with masonry, timber trim, columns, frames, lights, and plantings. The Plaza has a fluted monument, stone paving and landscaped approaches. The Gallery uses the project's existing artwork, a vaulted aisle and framed exhibits. Give Grove has timber pergolas. The Academy has illuminated arches and an enclosed planet exhibit. Six CC0 Poly Haven assets provide materials and lighting. The artwork remains stylized with procedural characters and buildings. Some rooms reuse a common architectural kit. Most outdoor buildings still lack walkable interiors.
- Repeated trim and compatible static boxes share instanced draws. Distant details, actors and off-camera district groups are culled. The mobile renderer measures active frame intervals in two-second windows. Two slow windows lower resolution and detail. Four fast windows raise them. WebP reduces download and APK size, but decoded textures still consume GPU memory. No GPU-native KTX2 compression is claimed.

## Engine decision

Keep the existing Three.js WebView for this correction. The gesture bugs and unwanted roll occurred in application code. An engine change would carry over those problems without a controller redesign. The current build still loads a legacy r128 global while the package manifest advertises a newer Three.js version. Consolidate on a pinned modern module in a separate branch before investing in art production. Validate WebGL 2 support across target WebViews, color space, shader output, texture formats and startup memory. Move hero buildings and characters to authored glTF with skeletal animation and measured LOD budgets. Use KTX2/Basis after testing device support. Profile actual frame time and draw calls before selecting a different runtime.

If representative phones still miss 33.3 ms per frame at the intended visual quality, evaluate a small equivalent scene in Godot or Unity. A native engine adds Android packaging, lifecycle, memory, download and bridge maintenance. Authentication, parent restrictions, save ownership, unlock checks and Unit accounting must remain with the educational app. Compare identical routes and assets on the same phones before committing to a migration.

## QA and outstanding acceptance gates

Run `node scripts/plaza-motion.test.mjs` for idle, analog, timing, collision and route tests. Build the practice SPA, serve its dist directory on localhost port 3000, and run `CHROMIUM_PATH=/usr/bin/chromium node scripts/plaza-gestures.cjs`. Set PLAZA_CAPTURE_DIR to an existing directory for destination images. This diagnostic injects a fixed clock and skips intermediate GPU renders. Use the existing plaza-practice.mjs for the unmodified touch smoke path.

The recordings use Chromium in a 390 by 844 viewport. The fixed-step clip contains actual rendered gameplay sampled every 100 ms of game time. The wall-clock clip records the software renderer and is visibly slow. Neither is a phone benchmark. The test machine lacks a hardware GPU and a connected phone. Visual approval, long-session thermal stability, interaction on physical Android touchscreens, tilt, camera clipping over every approach, authenticated saves, restricted family accounts and positive unlocking with real accomplishments remain open. The practice account cannot earn Units or enter Vault Mountain or Market Harbor. No production data is required to repeat these tests.

## Asset provenance

Poly Haven CC0 assets, converted to WebP for this build

- https://polyhaven.com/a/aerial_grass_rock
- https://polyhaven.com/a/brown_planks_03
- https://polyhaven.com/a/cobblestone_floor_01
- https://polyhaven.com/a/sandstone_blocks_05
- https://polyhaven.com/a/stone_brick_wall_001
- https://polyhaven.com/a/kloppenheim_06

The other two WebP images come from public/designs/better-than-yesterday.png and public/designs/cosmic-rocket.png in this project.
