# Design Guide

Goal: the app must not look AI-generated. These rules come from the `/unslop` skill and apply to every screen as it is built.
When a screen is finished, run `/unslop` on it as a final check.

## Direction (set 3 Dec 2026)

- **Product:** peer help that rides along the trips and spare minutes that students and commuters in Bangladesh already have.
- **Character:** warm, dependable, quick on its feet.
- **World:** a Dhaka commute: paper bus tickets, a well-used city map, the green of a rickshaw hood. Daylight, read on a phone in the street.
- **Moments:** (1) the map, where the helper's route is drawn as a line that passes the request, with an ETA; (2) the QR handshake screen, a large code on a ticket-like card.
- **Signature:** the **route line**: a dashed accent line with a small end dot and a mono ETA ("8 min · on your way"). It appears wherever a match is explained, and nowhere else.

### One scale (28 Dec 2026, replaces the 4 px grid; `node scripts/design-check.mjs` must say "every size is on the scale")

- **Space:** 8, 16, 24, 32, 48. 4 only inside small parts, 1 and 2 for hairline nudges.
- **Letters:** 13, 15, 17, 20, 24, 30 (`text-xs` to `text-2xl`). Big figures that are the picture of a screen may be larger; the script lists them.
- **Corners:** 4, 8, 12 (controls), 16 (cards), 24 (sheets), round. Inner = outer minus the padding.
- **Layers (z-index):** 1 to 50 inside a page, 890 to 900 the bars, 1000 to 1400 windows and menus, 2000 and up full screens (story, call, skip link).
- **Sunlight:** main text 7:1, small and quiet text 4.5:1, borders of fields (`--color-line`), icons and focus ring 3:1, both themes (`node scripts/contrast-check.mjs`).
- **Glass with blur** only on bars, menus and windows; cards keep the look without blur. The soft shapes behind (`Backdrop`) only on Home, the welcome and the public pages.
- **Keyboard:** `src/lib/keys.ts` does arrows, the focus inside windows and giving it back, for every screen; `node scripts/e2e-keyboard.mjs` tabs through all pages.

### Tokens

- **Neutrals:** a warm graphite ramp (`--color-ink-*` in `src/index.css`); light background `#f7f6f3`, surfaces white, hairlines ink at 8%.
- **Accent (changed 15 Dec by the owner, replaces rickshaw green and orange):** light = Soft Ivory `#FAF8F3`, Midnight Black `#08090B`, Soft Sage `#a8cf63`; dark = Indigo `#0B1325`, Celadon `#A9CDBE`, Gold `#F2B53A`. Lime (light) and gold (dark) are FILLS with `--color-on-accent` text. Never use lime as text, icon or a lone line on ivory (1.2:1): use `--color-accent-strong` (olive / celadon). Tokens live in `src/index.css`; check with `node scripts/contrast-check.mjs`. There is no colour picker any more.
- **Semantic:** urgent `#b3261e` (blood/high urgency only), caution `#8a5a00`.
- **Type:** Inter Tight (interface, 400/500/600) + JetBrains Mono (ETAs, codes, credits, distances). Sentence case.
- **Radius:** controls 10, cards 16, sheets 20. **Icons:** lucide, 18px, stroke 1.5.

## Liquid glass + motion (set 3 Dec 2026, replaces the earlier "flat, no motion" rules)

The user asked for a premium, Mac-like feel. Design + options on record: `docs/superpowers/specs/2026-12-03-welcome-glass-design.md`
(built with approach 1: hand-written CSS 3D + SVG, no libraries; Motion and Three.js kept as options).

- **Backdrop** (`src/components/Backdrop.tsx`): Dhaka-commute objects (QR squares, map pins, rickshaw wheels, bus tickets,
  route dots, the logo's links) in 3 depth layers over soft green/amber washes. Welcome and sign-in: live (fly in, slow
  drift, tilt/mouse parallax). App screens, About, Join: still.
- **Glass surfaces** (utilities in `src/index.css`), clear not misty (diagonal shine, see-through middle, 6 px blur, bright edges; dark mode = see-through dark tint, never a light-gray fill): `glass` (bars, panels, cards), `glass-strong` (forms, long text),
  `glass-lite` (no blur; anything repeated down a list). Blur only on a few large surfaces per screen.
- **Buttons:** `btn-primary` = graphite glass (dark sheen, bright inner top edge, fine rim, 1 px press), `btn-glass` =
  frosted white. Radius 12. Green is the brand colour (logo, route lines, small highlights), not a button colour.
  Use the `Button` component in `ui.tsx`; it maps kinds to these.
- **Dark mode = macOS dark:** neutral system grays (page `#1c1c1e`, cards `#2c2c2e`, fills `#3a3a3c`), `btn-primary` =
  macOS blue default button (`#0a84ff`, white text), `btn-glass` = light-gray push button with white text, selected
  chips and segments deep green (`#1c9160`→`#137a4b`) with white text, sidebar current page green tint, blue focus ring. All in the dark-theme block at the end of `src/index.css`.
- **Navigation:** floating glass tab bar on phones (10 px above the safe area): Home, Nearby, Ask, My way, Profile. Slim glass sidebar on tablets/laptops (208 px, 220 px from 1024 px; 32 px rows, 13 px text), grouped like the macOS Finder: Ask for help · Home, Nearby, My way · Explore (Tours, Spare minutes, Opportunities) · You (Credits, History, Profile) · App (Settings, About), Haatmilao AI at the bottom.
- **Home shows each thing once:** streak, Credits + Helped, the feature ring, My way + In progress, Nearby now (with the open count). No quick-action tiles (they repeated the navigation).
- **Motion allowed:** backdrop fly-in + drift + per-object bob + tilt; logo builds once (links fly in and hook), then every 8 s its lines redraw into two line-drawn hands (green + graphite, Lucide handshake), they shake ("haat milao"), and the lines become the logo again; replays every 7.5 s;
  the feature ring (cover-flow, 5 cards visible, steady self-turn ~6 s per card, swipe, every card's scene loops);
  one short entrance per page. Animate only transform/opacity.
  Motion still plays when the device asks for "reduced motion" (this PC has Windows "Animation effects" off, and
  judges' laptops may too); the backdrop drift is halved then. The ring has a pause button and pauses on hover/focus.
- **Still true:** one accent colour (rickshaw green), no emoji, no hype copy, lucide icons, the one scale above, readable text
  (≥ 4.5:1 on glass), no sideways scroll.

## Logo

**Final: A · Linked codes** (chosen 3 Dec). Two rounded QR squares hooked like chain links: two people, one handshake, one relay.
Files, colours, clear space and rules: [../brand/README.md](../brand/README.md). Concept round: [logo-concepts/concepts.png](logo-concepts/concepts.png).
Flat, one solid colour, works at 16px and in one colour. No gradient tile, sparkle, glow or glossy ball.

## Mobile rules (JARVIS judges at 375–414px)

- Design at 375px first, check at 414px. **No horizontal scroll anywhere.**
- Bottom navigation bar: 3–5 items, icon + short label, 44px+ touch targets.
- Page edges 16px, cards 16–20px padding, safe-area padding for the bottom bar.
- Text never below 12px in the interface (11px minimum inside previews).

## Craft rules (from unslop)

- **Spacing:** everything on the scale above; equal things get equal sizes; space inside a group is smaller than space between groups.
- **Colour:** one neutral ramp for backgrounds, surfaces, borders and text; three text roles (primary, secondary, muted); one accent used rarely; semantic colours only for meaning. No gradient text or neon glows. (Glass sheens, soft backdrop washes and the button's green shadow are allowed: see Liquid glass.)
- **Icons:** lucide only, one size (18px) and one stroke (1.5), coloured like their text. No emoji in the interface.
- **Copy:** says what the app does in plain words; no exclamation marks; no "Welcome back! 👋"; short labels; no hype words (supercharge, seamless, unlock, magic, AI-powered everywhere); no invented claims; realistic demo data.
- **Type:** one family (plus at most a mono for figures); weights 400/500, 600 rarely; sentence case, no uppercase tracked labels; `tabular-nums` for numbers.
- **Layout:** one primary and at most one secondary action per screen.
- **Details:** nested radius (inner = outer − padding); controls 8–10, cards 12–16; quiet hairline borders; visible focus ring; stat cards are just label + number + comparison.
- **Visuals:** no decorative blobs, orbs, robots or holographic brains. Richness comes from real content: avatars, a well-drawn chart, the AI result itself.
- **Motion:** only the motion listed under Liquid glass + motion; no `transition-all`, no hover scale on cards; name transitions (`transition-colors`); one easing curve (`--ease-out`).

## Template check

Swap the app name for another product's. If the screen still fits, push the direction harder in the copy, the visual and the signature detail.

## Top of Home on phones, and videos (2 Jan 2027)

- The top of Home is a picture of Dhaka per section with the section's own object as its panel (rickshaw plate, fair ticket, bus board, ID card, tin sign, shop sign, price tag). Stories and feed lie on a solid sheet with 24 px top corners.
- The panel's drawing, name and button are one piece and move together, each the way such a thing moves (a card swings, a board turns over). Dots show which picture it is.
- Words on a background: drawings stay at the edges, the middle is calm; words are black or white with at least 4.5 contrast, also on a colour people choose.
- Bangla: no letter-spacing; app words wrap, they are never shortened with "…". Only titles people wrote may be.
- A menu that opens over words is solid (`bg-paper`), not glass: words behind words cannot be read.
- Over the whole screen the bar goes away while a video plays and comes back with a tap. A sheet on black is solid too.
