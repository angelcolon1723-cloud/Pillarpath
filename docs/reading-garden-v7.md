# PillarPath Practice 7
The Society of Becoming. Better than yesterday.

This is an offline Garden review build. Android package com.pillarpath.app.practice, version 1.0.7-practice, minimum API 24, target API 36. The debug signer matches Practice 6. The APK has no configured remote server URL. All 47 bundled web files matched the tested build byte for byte. APK SHA-256 was adeb26d87bcee295ecc2ceedba82d6d3dc52b91b752b6efc05c1fdd8bb8f75f0.

## Test route

From Orchard Court, drag to orbit, pinch with two fingers to zoom and use the ring beside Menu to face the direction of travel. Walk through the hinged doors. Try backing up against a planter, circling a shelf and looking up through the entrance. Approach the brass solar exhibit, then the open journal by the left bookshelves. Answer the budgeting question, try a different answer and return to the court. The journal has no ledger access and awards no Units. The solar lesson still gives a local practice stamp. Customize the guide from Menu and try the new Pine shoes and Silver glasses. Sound is opt-in.

## Checks and scope

- The native TypeScript check and Vite practice build passed. Follow the practice build steps in worlds-integration.md with version code 7. Gradle assembleDebug and signature verification passed. No physical Android device was connected.
- Run Node 24 with `node --experimental-transform-types --test scripts/{plaza-motion,interior-navigation,workshop,check-auth-invariant,sign-out-plan,with-app-env}.test.mjs` in Bash. 64 tests passed. The template auth-off case now uses its own fixture. The repository defaults to auth on. No application authentication settings changed.
- Run `CHROMIUM_PATH=/usr/bin/chromium GARDEN_URL=http://127.0.0.1:3000 node scripts/garden-check.mjs` against the practice dist. This uses a controlled clock and disables drawing for deterministic input checks. It exercised the lesson, reading stand, entry and exit, pinch and recenter inputs, cancellation, persistence, locked destinations and all seven editor categories at 320×480, 320×504, 360×540 and 640×320. Input dispatch alone does not verify visual smoothness.
- A separate recorded Chromium run at 320×480 with drawing enabled produced 114 animation callbacks in 43.5 seconds (2.62 FPS) during entry, reading and exit. It used scripted keyboard input, SwiftShader enabled and Playwright video capture. It was below 30 FPS. The result cannot establish phone performance. Capture overhead and GPU performance were not isolated. Device profiling, thermal testing, sound, haptics and hardware touch verification remain open.
- The shared Plaza boom sweeps padded boxes and uses a higher viewpoint against obstructions. Garden-specific coverage includes the door leaves, header, roof bounds, plants, desk and bookcases. This is an approximation. The legacy Plaza uses its existing coarser blocker list. Oblique corners, fast turns, animation foot slip and changing aspect ratios still need hands-on review. The Garden avatar is the existing rig with updated gait and reading pose. No new human model, residence, NPC system, sitting animation or additional land redesign is included.
- No production deployment, real ledger tests, authenticated family or classroom sessions, purchases or database changes were performed. Unit tests of gates and sign-out are not an account security audit.
