# PillarPath 5D integration review

The Society of Becoming. Better than yesterday.

The integration branch is based on interactive-worlds 00b026a, which contains the supplied 0f2498d and 5D 4a20af1. Both original refs remain independent.

## Running the test build

Use Node 24, Python 3.12 with NumPy and Pillow and the installed project dependencies. In native-app run `VITE_GARDEN_APPROVAL=1 ../node_modules/.bin/vite build --mode practice`. Serve native-app/dist at the root of the preview. The Android practice package uses com.pillarpath.app.practice, version code 5. It has no live account requirement and may replace an earlier practice build. A modern WebGL2 Android System WebView is needed. No data migration is required.

The native practice build generates the assets if absent. For an offline rebuild, extract the supplied guide asset archive in the repository root or run `python3 scripts/garden-guides.py /path/to/extracted/package`. Without a path this script fetches the SHA-256 pinned makehuman-data 0.0.2 archive from npm, verifies it before extraction, and reads only the model data. The generated 17 files are ignored in Git. Clean regeneration matched the build inputs.

## Asset sources

The guides use the [MakeHuman core asset license](https://static.makehumancommunity.org/about/license.html) covering graphics under CC0. The older [data distribution](https://registry.npmjs.org/makehuman-data/-/makehuman-data-0.0.2.tgz) includes historical AGPL3 labels and references the MakeHuman external tools license. The renderer and conversion code here are new. No MakeHuman application code is bundled. Core model contributions include Manuel Bastioni, Jonas Hauquier, Thomas Larsson and the MakeHuman community. This build uses the standard human base, default skeleton, young-adult shape and expression targets, young skin maps, HighPolyEyes, eyebrow001, ponytail01, short02, bob01, female and male casualsuit01 and shoes05/06.

Three body variants use a common topology. The mobile rig remaps weights to 16 joints, corrects supporting ankle height and varies gait with travel speed. These are procedural motions, without motion capture, finger articulation or terrain IK. Facial controls cover nose width, skin tint, blinking and a small smile. Clothing is limited to fitted casual outfits, tint and shoe choices. Hair is alpha-tested. Eyewear uses fitted wire frames. Check for clipping around shoulders, hair, trousers and ankles during transitions.

## Test route

1. Start in Orchard Court. Drag the view, walk with the pad, then push to the edge to run. Approach the double doors and walk to the rotating exhibit.
2. Open Explore the Sun. Compare both answers. After Sunlight, complete the three experiment steps. This creates a local practice stamp.
3. Use Menu to customize, enable exhibit cues or haptics, cycle the weather or choose a workshop. Each workshop is a variation on the same building, with different materials, sign, exhibit and local lesson. Several share exhibit geometry. They do not replace all existing district landscapes.
4. Go to Pillar Plaza opens the older renderer. Its Explore worlds directory includes Reading Garden in the approval build. Real-world goals and existing rank and district rules remain in the app. In a family session the new screen reads a snapshot of the existing app ledger. It has no spending, earning, classroom, purchase or social API. Practice, guest and pass sessions do not receive a family progress snapshot. Market Harbor and Vault Mountain remain locked in offline practice.
5. The legacy plaza still has separate avatars, activities, account flows and progression. It is not visually unified with the new rooms. Confirm family profile selection, frozen accounts, parental controls, classroom isolation, rank changes and revocation with isolated test accounts before wider distribution.

## Reproducible checks

Run `node --experimental-transform-types --test --test-isolation=none scripts/*.test.mjs` and `node --experimental-transform-types --test --test-isolation=none src/lib/auth/*.test.ts src/lib/account-scope.test.ts`. Against the served approval build run `GARDEN_URL=http://127.0.0.1:3000 CHROMIUM_PATH=/usr/bin/chromium node scripts/garden-check.mjs`. The latter uses touch input with stepped time and suppresses draw calls, so it is a functional test only. Captured wall-clock video is software-rendered Chromium, not Android hardware.

The incoming branch had 13 failing checks across template environment, metadata and auth schema assumptions. The integration suite had the same failure names, with all 11 added tests passing. Physical Android installation, sustained performance, haptics, audio playback and end-to-end online security checks are still open. No production deployment or database changes were made.
