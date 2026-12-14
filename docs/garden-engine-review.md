# Pillar Plaza | Reading Garden approval build

This native practice entry uses the shared PillarPath character, architecture and controls code in src/components/kiddo/game/garden. Build from native-app with `VITE_GARDEN_APPROVAL=1 ../node_modules/.bin/vite build --mode practice` for direct entry. It mounts only in the offline practice variant. Leave garden opens the previous practice plaza. The regular application, authentication and databases have no new integration dependency. The garden stores three palette choices on this device. It neither awards Units nor changes unlocks.

## Rendering decision

Keep the plaza approval slice in Three.js while measuring on Android. It uses the installed r186 module, independent of the previous global r128 renderer. WebGL2 in an up-to-date Android System WebView is required. This approach supports authored glTF skins, PBR, animation blending, compressed textures and lighting. API level alone does not establish driver support. CPU overhead, texture memory, shader warmup and thermal limits need measurements. Neither procedural construction nor changing engines supplies a professional art pipeline.

| Option | Benefits for this scene | Integration cost and risks |
| --- | --- | --- |
| Three.js in Capacitor | Reuses camera math, controls and browser asset pipeline. Small incremental runtime. | WebView GPU variability. Author LODs, bake indirect light and manage loading and resource lifetimes explicitly. |
| Unity URP | Strong skeletal animation tools, baked lighting, profiling, Android adaptive performance and asset import. Best dedicated candidate if the device trials fail. | Export a Gradle library, launch a full-screen player, coordinate pause and memory release. Adds runtime size, C# maintenance and licensing review. |
| Godot Mobile | MIT license, scene composition, animation trees and Android library embedding. | Validate Vulkan drivers, compatibility renderer and shaders on entry devices. Rebuild movement and accessibility bridges. |
| Unreal mobile forward | Capable material and animation pipeline, mobile lighting tiers. | Larger build and shader costs. Requires specialized packaging and a separate native lifecycle. Desktop rendering features cannot be assumed on Android. |

## Dedicated engine boundary

1. Keep sign-in, child profile selection, parental controls, time limits, educational records, purchases and all progression in the host. The host checks permissions before opening an unexported game activity and again on resume. A revoked or expired session closes the activity.
2. Send a short-lived session handle, locale, permitted destinations, appearance and accessibility settings through a versioned local bridge. No account credentials, family details, database keys or external navigation in the game. Dispose of snapshots on identity change.
3. The game can request a learning activity by allowlisted ID. The host checks eligibility and opens the existing education UI. Only server-verified real accomplishments may refresh ranks, non-cash Units and world access. Reject stale, replayed or unauthorized requests. Practice remains local.
4. Pause the WebView before loading the player. Restore focus, audio, back navigation and the existing route on exit. Test process death, rotation, offline use, parent revocation and profile switching before enabling a feature flag.

## Approval gates

Review the same character close-up, courtyard approach, threshold, side aisles and solar exercise against the approved references before commissioning other worlds. Replace procedurally tailored assets with artist-reviewed retopology, expression shapes, cloth textures and authored motion where the comparison falls short. Budget for lightmaps, KTX2 maps and model LODs. Use the same content and camera path in any engine comparison.

Profile cold start, frame-time percentiles, peak graphics memory and 20-minute sustained performance on low and mid-range Android hardware. Proposed minimum target is 30 fps with p95 frame time under 33.3 ms. Repeat with touch cancellation, simultaneous look and walk, stationary camera, backgrounding and parent lock. No Android performance result is implied by desktop capture.
