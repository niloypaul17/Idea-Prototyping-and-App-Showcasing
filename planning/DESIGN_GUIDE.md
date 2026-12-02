# Design Guide

Goal: the app must not look AI-generated. These rules come from the `/unslop` skill and apply to every screen as it is built.
When a screen is finished, run `/unslop` on it as a final check.

## Direction (fill in once the project is known)

- **Product:** _what it does and for whom, one plain sentence_
- **Character:** _two or three concrete words. Not "clean, modern, sleek, minimal, premium"._
- **World:** _the place or material the product belongs to, e.g. a campus library, notebook paper, a notice board_
- **Moments:** _one or two places that get rich colour and detail, e.g. a match card, a skill chart_
- **Signature:** _one small detail only this app has, used consistently_

## Logo

Made with `/logo-design:logo-design` once the name is known. Flat, one solid colour, works at 16px and in one colour.
No gradient tile, sparkle, glow or glossy ball. Deliver SVG + favicon + PWA icons (192, 512, maskable).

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
