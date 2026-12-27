# Ring morph (phase 1 of 4) Implementation Plan

**Goal:** on scroll the 8 buttons fold into the ring and the ring travels into the corner dock; compact ring on phones; 44 px buttons.
**Spec:** approved plan of 16 Dec (decisions copied into PROJECT_DETAILS.md). Phases 2-4: profile passport, attachments, story editor.
**Constraints:** transform/opacity only; motion plays with reduced motion on (owner's PC); 44 px touch targets; no sideways scroll at 375/414.
**Review focus:** folded items must not catch taps; scrolling back restores everything; a short page must not leave a broken half state.

- [ ] `src/lib/orbit.ts`: `foldProgress(top, height, edge = 72)` and `stagger(p, i)`, tests in `tests/orbit.test.ts`
- [ ] `src/components/RingDock.tsx`: scroll-linked fold of `[data-fold="ring"]` and `[data-fold="button"]`; dock appears at the end
- [ ] `src/components/HomeRing.tsx`: phones use the sign-in geometry (no WIDE, TALL 1, 44 px icons, 80 px logo)
- [ ] `src/pages/Dashboard.tsx`: 44 px buttons; `src/index.css`: drop the reduced-motion block for the dock
- [ ] build, tests, screenshots at 375/414 at several scroll positions
