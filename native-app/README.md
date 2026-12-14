# PillarPath standalone native SPA (Lane 2)

Screens ship **in the APK**: this Vite bundle is the app. It never loads
the live site in a frame. Data comes from the Lane 1 REST API at
`https://pillarpath.vercel.app/api/native/*` with a bearer token
(localStorage key `grok-auth.bearer-token`, same as the old shell).
In-app Origin is `https://localhost` — the server must trust it for
both `/api/native/*` (CORS) and `/api/auth/*` (Better Auth
trustedOrigins); without that, email sign-in returns
`403 INVALID_ORIGIN` (verified 2026-12-13; fake creds without the
Origin header return the expected `401`).

## Build

```sh
cd native-app
../node_modules/.bin/vite build   # -> native-app/dist (Capacitor webDir)
../node_modules/.bin/tsc --noEmit -p tsconfig.json
```

Deps come from the repo root `node_modules` (vite, @vitejs/plugin-react,
@tailwindcss/vite, react, capacitor all already present). The web build
is untouched: root tsconfig includes only `src`/`server`, and nothing
here is imported by the web app.

## How reuse works

`@/` aliases to `../src`, so components, kiddo/*, ui/*, commerce,
pillarpath-app shell, splash, styles.css, and the ledger/social/teacher
stores are imported **verbatim**. Only the server seam is swapped via
aliases in `vite.config.ts`:

- `src/shims/*-server.ts`, `login-otp.ts`, `social-providers-list.ts` —
  same export names/signatures as the TanStack server functions,
  backed by Lane 1 endpoints. No endpoint yet ⇒ honest deferred error
  (writes) or empty state the UI already degrades on (reads). No fake
  data anywhere.
- `src/lib/auth-client.ts` — Better Auth at the live origin, bearer in
  localStorage, Google via `/auth/app-start` in Capacitor Browser,
  `pillarpath://auth` deep link stores the token and goes home
  (no `/auth/app-cookie` transplant). Sign-out ends the server session
  and clears local state. Forgot-password reset link lands on the web
  reset page (v1).
- `src/lib/use-current-user.ts`, `src/lib/gates.tsx` — same shapes/look.
- `src/App.tsx` — tiny state router: boot → Login (signed out) or
  RoleGate → shell (signed in). Launch splash once per launch and the
  kids splash/consent gate live inside the verbatim shell.

**Copied** (router coupling only, bodies verbatim, noted in-file):
`src/lib/Login.tsx` (from `src/routes/login.tsx`),
`src/lib/RoleGate.tsx` (from `src/components/role-gate.tsx`).

**Build-time rewrites** on verbatim components (vite plugin):
checkout/file `window.location.href`/`window.open` → Capacitor Browser;
`/designs/*` rank/hallway art → live-origin URL (16MB not bundled);
plaza three.js r128 → bundled `public/vendor/three.min.js` (CDN stays
as fallback).

## Bundled assets

`splash-launch.mp4`, `splash-kids.mp4`, `logo.png`, `favicon.svg`,
self-hosted latin woff2 fonts (Outfit 400/500/600, Baloo 2 600/700/800,
IBM Plex Mono 500, Orbitron 600/700/800, Caveat 500/600/700 — variable
files, one per family; Fraunces is loaded by web but used nowhere, so
not bundled), `vendor/three.min.js`. Locked viewport meta,
theme-color `#060614`, safe-area insets, overflow-x clip / pan-y /
overscroll none.

## Deferred in v1 (honest errors, use the website)

Teacher workspace + live chalkboard + library + family messages,
Society/corporate admin (doorway opens live `/society` in Browser;
`getSocietyStatus` uses `GET society-status`), plaza cloud
save/crew/friends/Live + kid-device passes (game plays local solo),
Future Units, Studio checkout/save, marketing campaigns/promos. Contract-backed: bootstrap, role,
OTP, social providers, products/cart/checkout, orders, shipping
address, unit purchase, children, load Units, Units transactions,
savings goals, spending insights, money moments, family invites,
profile save (`PUT me/profile`), Gift Mode (`gift-wishes*`). Shim
paths cross-checked against Lane 1's route table 2026-12-13.
