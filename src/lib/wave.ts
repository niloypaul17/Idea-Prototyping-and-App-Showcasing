// The Haatmilao AI opening wave: thin rings of light that start at the bottom centre of the screen,
// spread out wide and flat like water, reach about halfway up, and fade. Drawn on one screen-sized
// canvas (WaveCanvas in Assistant.tsx): giant CSS rings were too heavy for phones.
// Tested in tests/wave.test.ts.

export const RINGS = 4
const RING_MS = 1150 // how long one ring travels
const GAP_MS = 110 // the next ring starts this much later
export const WAVE_MS = RING_MS + GAP_MS * (RINGS - 1) // about 1.5 s in all

/** Where the rings start: the bottom centre of the screen. */
export const waveCenter = (w: number, h: number) => ({ x: w / 2, y: h })

/**
 * The smooth slow-down the rings move with: CSS cubic-bezier(0.15, 0.55, 0.3, 1), the curve the
 * first version used. p = share of the time gone (0-1) -> share of the way travelled (0-1).
 */
export function ease(p: number) {
  if (p <= 0) return 0
  if (p >= 1) return 1
  const [x1, y1, x2, y2] = [0.15, 0.55, 0.3, 1]
  const at = (a: number, b: number, t: number) =>
    3 * a * (1 - t) ** 2 * t + 3 * b * (1 - t) * t * t + t ** 3
  // find t where the curve's x equals p (it only goes up, so halving the range works)
  let lo = 0
  let hi = 1
  for (let k = 0; k < 30; k++) {
    const mid = (lo + hi) / 2
    if (at(x1, x2, mid) < p) lo = mid
    else hi = mid
  }
  return at(y1, y2, (lo + hi) / 2)
}

export type Ring = { rx: number; ry: number; alpha: number; width: number }

/**
 * Ring number i at t ms after the tap, on a w x h screen; null when it is not on screen.
 * Full size: half the screen height tall above the bottom (a little more, since it fades at the
 * end) and three times as wide, like water seen at an angle. Bright at first, fading out after
 * the middle of its trip, as in the first version.
 */
export function ringAt(t: number, i: number, w: number, h: number): Ring | null {
  const p = (t - i * GAP_MS) / RING_MS
  if (p <= 0 || p >= 1) return null
  const s = ease(p)
  const ry = 0.52 * h * s
  const alpha =
    p < 0.06 ? p / 0.06 : p <= 0.45 ? 1 - (0.15 * (p - 0.06)) / 0.39 : (0.85 * (1 - p)) / 0.55
  return { rx: Math.max(3 * ry, 0.6 * w * s), ry, alpha, width: 2 }
}
