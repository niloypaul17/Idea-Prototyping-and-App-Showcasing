# Welcome, sign-in and polish pass Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (owner: agents only when asked, so native).

**Goal:** Liquid theme lens on welcome, concentric corners, cleaner phone Home, icon-ring sign-in/up, AI panel during the wave.
**Architecture:** Theme CSS gets a scope attribute so a second inert copy of the welcome page can render in the other theme,
clipped to a JS-built blob polygon. Sign-in uses View Transitions with one shared name per feature (card → icon).
**Tech Stack:** React 19, React Router 8 (`viewTransition`), Tailwind 4, Vitest.
**Spec:** `docs/superpowers/specs/2026-12-04-welcome-auth-polish-design.md`

## Global Constraints
- Mobile-first 375–414 px, no sideways scroll; laptops good too. Glass stays clear (also dark). 100% free, no new deps.
- `npm run build` + `npm test` pass after each task; deploy, commit as Arnob-HRes, pull, push.

## Review Focus
- Touch on phones: the lens must not block taps, swipes on the ring or page scroll (pointer-events none on the copy).
- Duplicate `view-transition-name` (copy of the page, Home ring) would cancel the morph: names only on the real welcome ring.
- Browsers without View Transitions (older Firefox): sign-in still works, icons fade in.
- Reduced motion: no wobble, no spin-up, ring turns slowly or stands still.
- Email sheet: keyboard on phones must not hide the fields; Esc and ✕ close it; errors show.

---

### Task 1: Lens shape (testable maths) — `src/lib/lens.ts`, `tests/lens.test.ts`
- `lensPoints(cx, cy, r, vx, vy, t, wobble=true, n=48): [number, number][]`: a circle stretched along velocity
  (up to +35 %), squeezed across it, plus a small wobble (≤ 4 % of r); r=0 → all points at the centre.
- `lensPolygon(points): string` → `polygon(x px y px, …)`.
- Tests: n points; r=0 collapses; still (v=0, wobble off) gives a circle; fast move is longer along the motion than across it.

### Task 2: Theme scope + liquid lens on welcome
- `src/index.css` (+ welcome.css, assistant.css): each `html[data-theme='dark'] X` also works under `[data-scope='dark']` and
  not under `[data-scope='light']`; light/dark colour variables also set on `[data-scope=…]`.
- `src/components/FeatureRing.tsx`: `mirror?: boolean` (no loop; the real ring writes to it) and `vtNames?: boolean`.
- `src/components/ThemeLens.tsx`: renders the inert copy + rim SVG, runs the blob loop.
- `src/pages/Landing.tsx`: body split into `WelcomeBody` so it can render twice.

### Task 3: Sign in / Sign up page — `src/pages/Auth.tsx`, `src/components/IconOrbit.tsx`, `src/components/auth.css`
- Orbit positions in `src/lib/orbit.ts` `orbitSlot(i, count, angleDeg, radius)` → `{x, y, scale, z}` (tests: front item biggest, opposite smallest).
- Top bar: back + mode switch; orbit around the logo; Apple / Google (no action) / Email; email sheet with the form.
- Welcome Sign in/up links use `viewTransition`; ring cards and orbit icons share `vt-<key>` names.

### Task 4: Home on phones — `src/pages/Dashboard.tsx`: NowTiles and My way card `hidden md:block`.

### Task 5: AI timing — `src/components/Assistant.tsx`, `assistant.css`: dock-in delay 0.2 s; burst kept until the wave ends
  (separate `burst` state); `open` (focus) at 0.6 s.

### Task 6: Concentric corners — panels, cards with corner tiles, bottom bar, AI dock input, sheets.

### Task 7: Verify (build, tests, screenshots 375/414/1440), deploy, live check, planning docs, commit, push.
