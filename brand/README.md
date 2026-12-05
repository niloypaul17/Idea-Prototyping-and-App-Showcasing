# Haatmilao logo

**The idea ("Finder handshake", chosen by the owner on 6 Dec 2026):** two L-shaped brackets, one per person, reach past
each other around one shared square, like the corner eye of a QR code. Two people, one help, confirmed by the QR scan.
The brackets are offset on purpose: a closed frame around a square would look like another company's logo (checked
against the logo library), the open, offset brackets do not.

The previous mark (two QR squares hooked like chain links) is kept in [`old-linked-codes/`](old-linked-codes/).
Icons drawn from the mark: `icons/haatmilao-ai.svg` (Haatmilao AI: the brackets with three small squares),
`icons/active-now.svg`, `icons/quick-scan.svg`.

Board with mockups (old mark): [`board/`](board/) (slides 1–5). Concepts that led to the new mark: [`concepts-2026-12-06/`](concepts-2026-12-06/).

## Files

| Use                                      | File                                                                                             |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Logo on light backgrounds (default)      | `haatmilao-horizontal.svg` · PNG `png/haatmilao-horizontal.png`                                  |
| Logo on green or dark backgrounds        | `haatmilao-horizontal-white.svg` · PNG `png/haatmilao-horizontal-white.png`                      |
| Black only (print, stamps, photocopies)  | `haatmilao-horizontal-black.svg`, `haatmilao-symbol-black.svg`                                   |
| Square spaces (posters, slide title)     | `haatmilao-stacked.svg` · PNG `png/haatmilao-stacked.png`                                        |
| Symbol alone (avatars, small spaces)     | `haatmilao-symbol.svg` (green), `haatmilao-symbol-white.svg`                                     |
| App icon                                 | `haatmilao-app-icon.svg` · PNG `png/haatmilao-app-icon.png`; maskable: `haatmilao-maskable.svg`; iPhone (full-bleed, iOS rounds it): `haatmilao-ios-icon.svg` |
| Under 24 px (favicon)                    | `haatmilao-symbol-small.svg` (white mark on the green tile, checked at 16 px)                    |
| Wordmark alone                           | `haatmilao-wordmark.svg`                                                                         |

The web app uses copies in `public/` (`favicon.svg`, `favicon.ico`, `icons/*.png`) and the same shape in
`src/components/Logo.tsx`.

## Colours

| Name        | HEX       | RGB          | Use                                     |
| ----------- | --------- | ------------ | --------------------------------------- |
| Haat green  | `#0f7a4d` | 15, 122, 77  | Symbol, app icon tile, primary buttons  |
| Ink         | `#1b1a17` | 27, 26, 23   | Wordmark, text                          |
| Paper       | `#f7f6f3` | 247, 246, 243| Background                              |

White on Haat green has a contrast of 5.3 : 1 (passes WCAG AA).

## Type

Wordmark: **Inter Tight SemiBold** (SIL Open Font License, free for logos), tracking −2 %, converted to outlines so no
font is needed to show the logo. The app uses Inter Tight for text and JetBrains Mono for numbers.

## Rules

- **Clear space:** keep empty space around the logo at least the width of one ring's stroke × 2 (about ⅙ of the
  symbol's height) on every side.
- **Minimum size:** horizontal logo 96 px wide on screen / 25 mm in print; symbol 20 px (below that use the small cut).
- **Backgrounds:** green symbol on white or paper; white logo on Haat green, ink or dark photos.
- **Don't:** recolour the rings in two colours, add gradients, shadows or outlines, rotate or stretch it, put the
  green symbol on a busy photo, or retype the word in another font.

## Notes

- A trademark search has not been done; check before any commercial use.
- Built with the `/logo-design` skill: concept round (A linked codes, B handshake finder, C monogram tile), A chosen
  on 3 Dec 2026, then redrawn with true cut-outs and a small-size cut.
