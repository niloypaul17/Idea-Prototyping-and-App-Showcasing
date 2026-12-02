# Design Guide

Goal: the app must not look AI-generated. These rules come from the `/unslop` skill and apply to every screen as it is built.
When a screen is finished, run `/unslop` on it as a final check.

## Direction (set 3 Dec 2026)

- **Product:** peer help that rides along the trips and spare minutes that students and commuters in Bangladesh already have.
- **Character:** warm, dependable, quick on its feet.
- **World:** a Dhaka commute: paper bus tickets, a well-used city map, the green of a rickshaw hood. Daylight, read on a phone in the street.
- **Moments:** (1) the map, where the helper's route is drawn as a line that passes the request, with an ETA; (2) the QR handshake screen, a large code on a ticket-like card.
- **Signature:** the **route line**: a dashed accent line with a small end dot and a mono ETA ("8 min · on your way"). It appears wherever a match is explained, and nowhere else.

### Tokens

- **Neutrals:** a warm graphite ramp (`--color-ink-*` in `src/index.css`); light background `#f7f6f3`, surfaces white, hairlines ink at 8%.
- **Accent:** rickshaw green `#0f7a4d` (text and buttons, 5.3:1 on white), light tint `#e7f3ec` for selected states. Used rarely: the primary action, the route line, the selected tab.
- **Semantic:** urgent `#b3261e` (blood/high urgency only), caution `#8a5a00`.
- **Type:** Inter Tight (interface, 400/500/600) + JetBrains Mono (ETAs, codes, credits, distances). Sentence case.
- **Radius:** controls 10, cards 16, sheets 20. **Icons:** lucide, 18px, stroke 1.5.

## Logo

Made with `/logo-design:logo-design`. Concepts are in [logo-concepts/concepts.png](logo-concepts/concepts.png):
A · Linked codes (recommended, used as the temporary app icon), B · Handshake finder, C · hm tile.
**Waiting for the team to pick one**, then the full kit is built (colour, lockups, small-size cut, favicon, PWA icons, usage guide).
Flat, one solid colour, works at 16px and in one colour. No gradient tile, sparkle, glow or glossy ball.

## Mobile rules (JARVIS judges at 375–414px)

- Design at 375px first, check at 414px. **No horizontal scroll anywhere.**
- Bottom navigation bar: 3–5 items, icon + short label, 44px+ touch targets.
- Page edges 16px, cards 16–20px padding, safe-area padding for the bottom bar.
- Text never below 12px in the interface (11px minimum inside previews).

## Craft rules (from unslop)

- **Spacing:** everything on a 4px grid; equal things get equal sizes; space inside a group is smaller than space between groups.
- **Colour:** one neutral ramp for backgrounds, surfaces, borders and text; three text roles (primary, secondary, muted); one accent used rarely; semantic colours only for meaning. No hue gradients, gradient text, glows, coloured shadows or colour blobs.
- **Icons:** lucide only, one size (18px) and one stroke (1.5), coloured like their text. No emoji in the interface.
- **Copy:** says what the app does in plain words; no exclamation marks; no "Welcome back! 👋"; short labels; no hype words (supercharge, seamless, unlock, magic, AI-powered everywhere); no invented claims; realistic demo data.
- **Type:** one family (plus at most a mono for figures); weights 400/500, 600 rarely; sentence case, no uppercase tracked labels; `tabular-nums` for numbers.
- **Layout:** one primary and at most one secondary action per screen.
- **Details:** nested radius (inner = outer − padding); controls 8–10, cards 12–16; quiet hairline borders; visible focus ring; stat cards are just label + number + comparison.
- **Visuals:** no decorative blobs, orbs, robots or holographic brains. Richness comes from real content: avatars, a well-drawn chart, the AI result itself.
- **Motion:** no looping pulse or float, no `transition-all`, no hover scale on cards; name transitions (`transition-colors`); one easing curve; at most one short entrance on load.

## Template check

Swap the app name for another product's. If the screen still fits, push the direction harder in the copy, the visual and the signature detail.
