# Welcome page + liquid glass theme: design

Date: 3 Dec 2026 · Approved by the user in chat ("go for 1 … start working").

## Why

The welcome page looked flat ("so dull"), the example card was confusing, and the buttons looked cheap.
Judges and new students see this page first, so it should feel premium (Mac-like) and alive, and show
everything the app does at a glance.

## Goals

1. **Moving background**: floating objects drawn in code (QR squares, map pins, a rickshaw wheel, bus-ticket stubs,
   dotted route lines), frosted. They fly in on first load, then drift slowly over time, and move more when the
   phone is tilted (near objects move more than far ones = depth). On laptops the mouse does the same.
2. **Logo build-up**: on a person's first ever visit, the two links slide in from the sides and hook together.
   Later visits show the logo still. Stored in `localStorage` (`hm-logo-seen`).
3. **Feature ring**: a 3D ring of feature cards. The centre card is big; side cards get smaller and dimmer with
   distance. It turns slowly on its own, can be swiped (with momentum), and never ends. The content inside a card
   animates every time that card reaches the centre.
4. **Premium buttons**: Mac-like: soft vertical sheen, inner top highlight, fine edge, gentle press.
5. **Liquid glass across the app**: frosted translucent surfaces (cards, bars, sheets, inputs) over a soft
   background, applied through the shared tokens and components so every screen gets it.

## Non-goals / anti-goals

- No video file (heavy on mobile data, breaks the offline app).
- No new libraries (see Approaches). No paid service. Everything stays free.
- Must not stutter on a cheap Android phone, must not cause sideways scroll at 320–414 px, and must respect
  "reduce motion" (then: no drift, no auto-turn, no logo animation; everything still usable).
- Text must stay readable on glass (contrast ≥ 4.5:1 for body text).

## Constraints

- iPhone Safari only gives tilt data after a tap and a permission prompt; tilt starts after the first tap there.
  Android gives it straight away. Desktop uses the pointer.
- `backdrop-filter` blur is costly on low-end phones: blur only a handful of large surfaces, not every list row;
  keep blur radius moderate; animate only `transform` and `opacity`.
- Users must be able to explain every file in Q&A: small, commented components.

## Approaches (kept on record; the user may switch later)

| # | Approach | Trade-offs | Status |
|---|----------|------------|--------|
| 1 | **Hand-written CSS 3D + SVG + small JS**, no new libraries | ~0 KB extra, smooth on cheap phones, all our own code (easy to explain); swipe momentum written by hand | **Chosen** |
| 2 | **Motion** library (motion.dev, MIT, ~35 KB) for springs, drag and the logo | Springier feel with less code; one more library to explain, a bit heavier | Kept as an option |
| 3 | **Three.js** (MIT, 150 KB+) for real 3D glass objects with refraction | Most "wow"; heavy on mobile data, battery, stutters on low-end phones, hard to explain in 5 days | Kept as an option |

If the user asks "what were the other options", show this table.

## Design

- `src/components/Backdrop.tsx`: absolutely positioned SVG/DOM objects in 3 depth layers. One
  `requestAnimationFrame` loop eases a shared offset toward a target from tilt (`deviceorientation`) or pointer,
  plus a slow time-based drift; writes CSS variables, so React does not re-render each frame. Pauses when the tab
  is hidden. Entrance: each object flies in with a staggered CSS animation.
- `src/components/LogoAssemble.tsx`: the two ring paths from `Logo.tsx` animate in from left/right with the shared
  easing; then the wordmark fades in. First visit only.
- `src/components/FeatureRing.tsx`: N cards placed on a ring with `rotateY(i·360/N) translateZ(r)`; the ring's angle
  is driven by JS (auto-turn + drag + momentum, snaps gently to the nearest card when idle). Each card's scale and
  opacity follow its distance from the front. The front card gets `data-active`, which restarts its inner animation.
  Cards: on-the-way match, AI writer (Bangla/Banglish), QR handshake, time credits, Proof of Help, urgent blood
  request, Relay Chain, Spare Minutes, Route Twins (the last three are planned features shown as previews).
- Glass tokens in `src/index.css`: `glass` / `glass-strong` utilities (translucent white, blur + saturate, hairline
  light edge, inner highlight), `btn-primary` / `btn-glass` utilities; `ui.tsx` Button/Card/inputs, `AppShell` bars
  and the page background switch to them. App screens get a quiet static version of the backdrop.
- `planning/DESIGN_GUIDE.md` updated: glass direction, allowed motion (backdrop drift, ring, logo), still no
  emoji/hype copy, one accent colour.

## Left to the builder

Exact object shapes and positions, blur strengths, ring radius per screen width, card copy.
