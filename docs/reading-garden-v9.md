# PillarPath Practice 9

The Society of Becoming. Better than yesterday.

## Review route

The offline practice package opens in Orchard Court. It uses the same application ID and debug signer as Practice 8, so installing it can update that practice copy. The educational app has a separate identity. This build does not connect to family accounts or transact in Units.

1. Open Menu, Customize explorer, then Complexion. Pick any of the ten swatches, then compare Neutral, Court and Garden in the adjacent selector. Changes save locally in the same profile scope. Older tint choices migrate to the new palette.
2. Drag to look, pinch to zoom and use the ring to recenter. Walk by moving the joystick partway, run near its edge and pull past the ring for a sprint. Tap Duck to crouch, Rise to stand, or Jump to hop in place or jump while moving.
3. From the start, go right and walk forward up the wooden steps. Sit on the reading bench and stand again.
4. Cross to the table on the left. Lift the packet, walk away and choose Examine seeds. Carry it to the empty pot nearer the doors on the same side. Plant seeds to grow a sprout. Return seeds is available back at the table before planting. This local prop resets when the scene reloads. The existing lesson stamps are separate.
5. Approach the double doors down the centre. Check the reach gesture, then pass into the Reading Garden. Try the solar exhibit and the seed fund journal beside the left shelves. Walk back outside. Look around the planters, windows and door frame.

## Implementation and test boundaries

- The former swatches multiplied already pigmented photographs. The skin shader decodes those textures in linear light, normalizes each guide against its sampled reference, preserves local variations and limits warm colour spill. The architecture still uses ACES. Skin uses controlled highlights and a separate response before output conversion to sRGB. Cloth uses a filtered weave and stronger normal detail. The fitted hair and eyes have updated shading. The three original models remain.
- The Garden camera uses a wider sweep, accounts for trim and furniture and searches beyond the local arc when a close obstacle threatens to hide the character. A sudden blockage can still force a fast angle change. The available phone clip shows a planter and rails near 1:04. The precise near-total obstruction described by the owner was not reproducible at that timestamp.
- The new movement state drives the existing skeleton. It handles gravity, landing, crouch, steps, balance pose, sitting and prop ownership. Two-link arm inverse kinematics guides the wrists. Centre-door approach triggers a reach before the assisted swing. Coming from indoors or off centre can still use automatic opening. Finger grip, hand contact, foot contact and garment fit are approximate. The hand does not drive door physics.
- Tests cover a bounded Court and Garden experience. The older Plaza renderer remains separate. No new land, transport, ladder, unrestricted climbing, household chores, general pushing and pulling, or animation system for arbitrary objects has been added. No account, parental approval, financial, classroom, database or production changes. Practice has no real Unit reward.

## Reproduction

Use Node 24. Run the practice build in native-app with `VITE_GARDEN_APPROVAL=1 ../node_modules/.bin/vite build --mode practice`. Serve that directory's dist folder. With CHROMIUM_PATH pointing to Chromium and GARDEN_URL pointing to the server, run `node scripts/garden-check.mjs` for stepped touch checks and `node scripts/garden-lighting.mjs` for rendered face crops. The first suppresses drawing. Neither measures frame rate.

- Native and root TypeScript checks passed. 79 selected tests passed with `node --experimental-transform-types --test --test-isolation=none scripts/{garden-human,garden-camera,plaza-motion,interior-navigation,workshop,check-auth-invariant,sign-out-plan,with-app-env}.test.mjs` in Bash.
- `node --experimental-transform-types scripts/garden-clearance.mjs` sampled 24,304 initial camera poses in the actual room with doors open and closed. No eye intersected a tested padded box. Minimum camera radius was 1.65 metres. The test stubs texture loading and sign drawing. It cannot rule out every oblique view, animation or mesh occlusion.
- Touch checks passed at 320×480 and 360×640 for the seed task, seat and controls. The editor also passed overflow checks at 320×504, 360×540 and 640×320. Browser tests covered lesson responses, the journal, entry and exit, cancellation, preference restoration and gated workshops.
- Gradle debug assembly passed. APK 1.0.9-practice (9), com.pillarpath.app.practice, minimum API 24, target API 36. Signature and alignment passed. All 47 bundled web files matched the preview. The APK has no server URL. SHA-256 20deda915581cad5efe098fa0472a1f58d56892eda534a846696eae94f07ac78.
- ADB listed no hardware. Installation, compact Android camera behaviour, touch latency, sustained performance, haptic feedback, temperature and live account security remain unverified.

## Rendered complexion comparisons

The comparison contains 90 canvas crops from the 320×480 browser viewport, covering ten tones on Amara, Eli and Mei in Neutral, Court and Garden. The captures use a stepped clock and the same skin shader as the APK. They were taken before the final drawing-buffer timing change. The guide can blink and turn slightly.

For a repeatable spot check, take the median sRGB value of each channel in columns 77 through 87 and rows 88 through 99 of each 120×146 crop, near the cheek on the viewer's right. The average absolute difference from the corresponding CSS swatch across channels was 4.07 out of 255 in neutral lighting, 5.55 outdoors and 8.91 in the Garden. The sampled mean RGB brightness decreased for each successive swatch in all nine sets. These numbers measure a small area and do not establish perceptual matching on a particular phone. Lighting and pose still affect the result. The ponytail can show a pale hairline and the bob covers one eye.

## Screen visibility

An early capture had a 0.40-second flat teal interval during character loading. Changing the output resolution after rendering cleared the canvas until the next frame. Quality adjustments and orientation changes now schedule the buffer resize before drawing. The touch regression suite checks for post-draw buffer assignments on every controlled step. This is a separate finding from the reported planter obstruction.

Run `node scripts/garden-record.mjs` to capture the practice route using Playwright, real frame timing, keyboard input and button clicks. Events are frame-count based and the path depends on rendering speed. Review the logged prompts to check the actual route.

The final 320×480 Chromium recording showed the step and seat route, the seed task, entry into the Garden, the Sun prompt and the return outside. The MP4 retains real-time playback after trimming 20 seconds of startup. The captured route logged 251 animation callbacks in 84.72 seconds (2.96 FPS). SwiftShader was enabled and recording overhead was not isolated. This is below the 30 FPS target. The video encoding rate is not the gameplay rate.

A scan of the 2,703 source frames found no uniformly blank central region after the initial page load. The scan sampled the 220×180 centre at 22×18 resolution and flagged frames whose spatial standard deviation was under 3 in every RGB channel. This detects flat frames, not every possible obstruction. Android device confirmation is still necessary.
