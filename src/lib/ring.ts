// Maths for the feature ring on the welcome page (src/components/FeatureRing.tsx).
// The ring has `count` cards spaced evenly round a circle. `angle` is how far the whole ring is turned,
// in degrees. A card's "offset" is how far it is from the front: 0 = facing the viewer.

/** Bring any angle into the range (-180, 180]. */
export function wrapAngle(deg: number): number {
  let a = ((deg % 360) + 360) % 360
  if (a > 180) a -= 360
  return a + 0 // "+ 0" turns -0 into 0
}

/** How many degrees card `index` is from the front when the ring is turned by `angle`. */
export function cardOffset(angle: number, index: number, count: number): number {
  return wrapAngle(index * (360 / count) + angle)
}

/** Index of the card nearest the front. */
export function nearestIndex(angle: number, count: number): number {
  const step = 360 / count
  const i = Math.round(-angle / step)
  return ((i % count) + count) % count
}

/** The ring angle that puts the nearest card exactly at the front (never spins a full turn). */
export function snapTarget(angle: number, count: number): number {
  const step = 360 / count
  return Math.round(angle / step) * step + 0
}

/** Where a card sits, by its slot `p` = how many card-steps it is from the centre (fractional while
 *  turning; minus = left). Cover-flow layout: the centre card is flat and full size; the two cards on
 *  each side step outwards, turn inward, sink back and shrink, so five cards show; the rest fade out.
 *  Cards stay solid (no see-through overlap); `dim` is a soft veil (0..1) laid over side cards.
 *  `width` = width of the ring area in px.
 *  `smile` (px, Home only): bend the row upward like a smile. The outer cards (slot 2) rise `smile` px
 *  above the centre card and tilt along the curve; the centre sits `smile / 2` below the middle so the
 *  whole arc stays centred. 0 = flat (welcome page). */
export function slotLook(
  p: number,
  width: number,
  smile = 0,
): {
  x: number
  y: number
  z: number
  rotate: number
  tilt: number
  scale: number
  opacity: number
  dim: number
} {
  const a = Math.min(Math.abs(p), 3)
  const side = Math.sign(p)
  // x for slots 0, 1, 2, 3 as a share of the width, joined by straight lines
  const stops = [0, 0.27, 0.44, 0.54]
  const k = Math.min(Math.floor(a), 2)
  const x = width * (stops[k] + (stops[k + 1] - stops[k]) * (a - k))
  const opacity = a <= 2 ? 1 : Math.max(0, 1 - (a - 2) / 0.7)
  // a parabola: rise = smile * (a / 2)^2, so slot 1 rises a quarter as much as slot 2
  const rise = smile * (a / 2) ** 2
  return {
    x: Math.round(side * x) + 0,
    y: Math.round(smile / 2 - rise) + 0,
    z: -Math.round(a * 60) + 0,
    rotate: -side * Math.min(a, 2) * 22 + 0,
    // the curve's slope: steeper further out; right side turns anticlockwise (negative), left clockwise
    tilt: Math.round(-side * a * smile * 0.16 * 10) / 10 + 0,
    scale: 1 - 0.13 * a,
    opacity: Math.round(opacity * 1000) / 1000,
    dim: Math.round(Math.min(a, 2) * 0.17 * 1000) / 1000,
  }
}

/** Speed the ring keeps when a swipe ends (degrees per 16 ms). A finger that stopped moving before
 *  letting go (more than 80 ms since the last move) gives no fling; very fast flicks are capped. */
export function releaseVelocity(velocity: number, msSinceLastMove: number): number {
  if (msSinceLastMove > 80) return 0
  return Math.max(-12, Math.min(12, velocity))
}
