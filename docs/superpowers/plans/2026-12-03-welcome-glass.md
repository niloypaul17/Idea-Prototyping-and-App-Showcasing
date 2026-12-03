# Welcome page + liquid glass Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A living, premium welcome page (moving backdrop with tilt, logo build-up, 3D feature ring, Mac-like buttons) and a liquid-glass look across the whole app.

**Architecture:** Plain React + CSS 3D + SVG. One rAF loop per animated component writes CSS variables / transforms directly (no per-frame React renders). Pure maths lives in `src/lib/ring.ts` and is unit-tested with Node's built-in test runner (no new dependency). Glass is a set of Tailwind utilities in `src/index.css` used by the shared components.

**Tech Stack:** React 19, Tailwind v4, TypeScript, Vite; `node --test` (Node 26 runs `.ts` directly).

**Spec:** `docs/superpowers/specs/2026-12-03-welcome-glass-design.md`

## Global Constraints

- No new libraries, no paid services; approach 1 of the spec (2 and 3 stay on record there).
- No horizontal scroll at 320, 375, 414, 768, 1440 px.
- Animate only `transform` / `opacity`; pause loops when `document.hidden`.
- `prefers-reduced-motion: reduce` → no drift, no auto-turn, no logo animation; ring still swipeable.
- Body text on glass ≥ 4.5:1 contrast. Accent stays `#0f7a4d`.
- After each task: `npm run build` passes, then `npx vercel deploy --prod --yes`, commit as Arnob-HRes.

## Review Focus

- Swipe on the ring must not scroll the page sideways or block vertical page scroll (use `touch-action: pan-y`).
- A tap on a ring card must still work as a tap (drag threshold ~6 px before it counts as a swipe).
- iPhone: tilt permission prompt only from a user tap; denial leaves the drift working.
- Very fast flicks: momentum must decay and snap, never spin forever (friction + clamp velocity).
- Tab hidden / page left: rAF loops stop (no battery drain, no leaked listeners on unmount).

---

### Task 1: Ring maths (tested)

**Files:** Create `src/lib/ring.ts`, `tests/ring.test.ts`; add script `"test": "node --test tests/"` to `package.json`.

**Interfaces — Produces:**
- `wrapAngle(deg: number): number` → (-180, 180]
- `cardOffset(angle: number, index: number, count: number): number` → signed degrees of card `index` from the front
- `cardLook(offsetDeg: number): { scale: number; opacity: number; blur: number }` → front 1/1/0, at ±90° about 0.72/0.35, behind (|off|>110°) opacity 0
- `nearestIndex(angle: number, count: number): number`
- `snapTarget(angle: number, count: number): number` → angle of nearest card

- [ ] Tests: `wrapAngle(190) === -170`, `wrapAngle(-180) === 180`; with count 8, `cardOffset(0, 0, 8) === 0`, `cardOffset(0, 2, 8) === 90`; `nearestIndex(-44, 8) === 1`... (front card is the one whose offset is closest to 0); `cardLook(0).scale === 1`, `cardLook(90).scale < cardLook(30).scale`, `cardLook(150).opacity === 0`; `snapTarget(-50, 8) === -45`.
- [ ] Run `npm test` → fails; implement; run → passes; commit.

### Task 2: FeatureRing + feature cards

**Files:** Create `src/components/FeatureRing.tsx`, `src/components/featureCards.tsx`.
**Consumes:** Task 1. **Produces:** `<FeatureRing />` (no props).

- Ring angle in a ref; rAF loop: auto-turn 6°/s when idle (not reduced-motion), pointer drag (`setPointerCapture`, 6 px threshold, `touch-action: pan-y`), momentum with friction 0.92/frame, velocity clamp 40°/frame, snap to `snapTarget` with easing after 1.2 s idle.
- Each frame sets every card's `transform: rotateY(-offset) translateZ(r) scale(s)` and opacity from `cardLook`; the front card gets `data-active="true"` → CSS restarts its inner keyframes (`[data-active=true] .feat-anim`).
- Cards (9): on-the-way match (route line draws), AI writer (Banglish → card typing), QR handshake (scan line), time credits (counter ticks), Proof of Help (badges stack), urgent blood (soft beat once), Relay Chain (dots hop), Spare Minutes (clock fills), Route Twins (two lines merge). Last three labelled "Coming soon".
- Prev/next buttons + arrow keys for keyboard users; `aria-roledescription="carousel"`, live label "Card n of 9".

### Task 3: Backdrop + LogoAssemble

**Files:** Create `src/components/Backdrop.tsx`, `src/components/LogoAssemble.tsx`.
**Produces:** `<Backdrop variant="live" | "still" />`, `<LogoAssemble />`.

- Backdrop: ~14 objects in 3 depth layers (depth 0.3/0.6/1). Target offset from `deviceorientation` (gamma/beta, clamp ±25°) or pointer; eased 0.06/frame; drift = slow sin/cos over time. Writes `--bx`/`--by` on the root; each layer `translate3d(calc(var(--bx)*depth*24px), …)`. Entrance: staggered `fly-in` keyframes. iPhone: `DeviceOrientationEvent.requestPermission` on first `pointerdown`, once.
- `still`: same shapes, no loop (for app screens).
- LogoAssemble: two `<path>`s from `Logo.tsx` (export `RING_L`, `RING_R`), slide from ±60 px with rotate, 900 ms, then wordmark fade. Only if `localStorage['hm-logo-seen']` unset; then set it.

### Task 4: Glass tokens, Mac buttons, new Landing

**Files:** Modify `src/index.css`, `src/components/ui.tsx`, `src/pages/Landing.tsx`.
- Utilities: `glass` (white 55%, blur 18px saturate 160%, 1px white/60 edge, inner top highlight, soft shadow), `glass-strong` (white 75%), `btn-primary` (green vertical sheen, inner highlight, 1px darker edge, press = translateY(1px)), `btn-glass`.
- Landing: Backdrop live, LogoAssemble in hero, headline, FeatureRing, buttons `btn-primary` / `btn-glass`, stats on glass.
- Verify: build, screenshots 320/375/414/768/1440 (`node scripts/screenshots.mjs`), no sideways scroll; deploy; commit.

### Task 5: Glass across the app

**Files:** `src/components/ui.tsx` (Button, Card, inputClass), `src/components/AppShell.tsx` (bottom bar, side nav, page bg with `<Backdrop variant="still" />`), `src/pages/Auth.tsx` (live backdrop + glass panel), remaining `bg-white` surfaces in pages and `PostCard`/`Qr`.
- Verify: build, screenshots, contrast spot-check; deploy; commit.

### Task 6: Docs

`planning/DESIGN_GUIDE.md` (glass + motion rules), `STATUS.md`, `ROADMAP.md`, `TOMORROWS_PROMPT.txt`, decisions log. Commit.
