# Welcome, sign-in and polish pass (4 Dec 2026), short design

Owner's request (approved 4 Dec, "yes start now"): five changes to make the app feel premium.

## 1. Liquid theme lens on the welcome page
- A soft liquid blob follows the cursor (finger while touching on phones). Inside it the page shows in
  the *other* theme (dark if the page is light, light if dark). A peek only: the saved theme never changes.
- Approaches: (a) `backdrop-filter: invert()` blob: cheap but not the app's real dark mode (blue buttons,
  dark glass); (b) **a second, inert copy of the welcome page in the other theme, clipped to the blob**:
  the real dark mode, picked; (c) View-transition clip: only works for a full switch, not a hover peek.
- How: theme CSS gets a `data-scope="dark|light"` attribute that works on any element, not only `<html>`.
  The copy is `inert`, `aria-hidden`, pointer-events none, `visibility:hidden` while the blob is closed.
  Its feature ring has no motion loop of its own: the real ring writes the same transforms to it, so
  they never drift apart. The blob is a `clip-path: polygon()` built each frame: a circle that
  stretches along the movement and wobbles a little, with a thin clear glass rim drawn on top.
  Reduced motion: a still circle with no wobble.

## 2. Concentric corners
- Rule from DESIGN_GUIDE: inner radius = outer radius − the gap between them. Fix nested rounded
  things (panels and their inner sheets, cards and their corner icon tiles, bottom bar and its pill,
  AI panel and its input, sheets and their buttons).

## 3. Home on phones
- Below 768 px: no Active now / Quick scan tiles and no My way card (they are in the top and bottom bars).
  Streak, then Credits + Helped, then the ring and panels. Laptop unchanged.

## 4. Sign in / Sign up with the icon ring
- Tapping Sign in / Sign up on the welcome page uses a View Transition: each feature card shrinks into
  its icon on a ring (shared `view-transition-name` per feature, logo too). Once there, the ring
  grows and starts turning (drag to spin it). Browsers without View Transitions get a fade-in.
- The page has a Back button, a top button that switches to the other mode, the turning icon ring around
  the logo, and three buttons at the bottom: Apple and Google (they do nothing for now, as asked)
  and Email. Email opens a glass sheet with the form (name for sign-up, email, password). You close
  it with ✕, with Esc, by tapping outside or by swiping down.
- Back to welcome runs the same morph in reverse.

## 5. AI opens during the wave
- The panel starts rising about 0.2 s after the wave starts, not 0.7 s. The rings keep spreading
  while it rises, and the text box gets focus as soon as the panel is in.

## Not doing
- No real Apple/Google sign-in yet (owner will decide later).
