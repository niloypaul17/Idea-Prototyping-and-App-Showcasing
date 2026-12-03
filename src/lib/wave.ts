// The Haatmilao AI opening wave: rings of light that start in the middle of the AI panel (near the
// bottom) and travel up through the whole page, past the top, then fade. Drawn on one screen-sized
// canvas (WaveCanvas in Assistant.tsx). Giant CSS rings were too heavy for phones: each one was
// painted at full size (thousands of pixels across) and phones stuttered or froze.
// Tested in tests/wave.test.ts.

export const RINGS = 4
const RING_MS = 1400 // how long one ring travels
const GAP_MS = 100 // the next ring starts this much later
export const WAVE_MS = RING_MS + GAP_MS * (RINGS - 1) // 1.7 s in all

/** The middle of the AI panel (.ai-dock: 12 px above the bottom, 27% of the height, 220-300 px tall). */
export function waveCenter(w: number, h: number) {
  const half = Math.min(150, Math.max(110, 0.135 * h))
  return { x: w / 2, y: h - 12 - half }
}

export type Ring = { rx: number; ry: number; alpha: number; width: number }

/**
 * Ring number i at t ms after the tap, on a w x h screen; null when it is not on screen.
 * At full size the ellipse is 1 screen height tall above its centre (so it passes the top) and
 * wider than tall, like water seen at an angle. It moves fast first and slows a little, stays
 * bright while it crosses the page, and fades in its last quarter.
 */
export function ringAt(t: number, i: number, w: number, h: number): Ring | null {
  const p = (t - i * GAP_MS) / RING_MS
  if (p <= 0 || p >= 1) return null
  const s = 1 - (1 - p) ** 1.7 // size, 0 -> 1
  const alpha =
    p < 0.06 ? p / 0.06 : p <= 0.75 ? 1 - (0.15 * (p - 0.06)) / 0.69 : (0.85 * (1 - p)) / 0.25
  return {
    rx: Math.max(1.4 * w, 1.2 * h) * s,
    ry: h * s,
    alpha,
    width: 2 + 4 * s, // thicker as it travels
  }
}
