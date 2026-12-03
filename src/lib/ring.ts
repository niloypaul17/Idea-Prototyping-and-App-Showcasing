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

/** Size and visibility of a card by its distance from the front: big in the middle, smaller and
 *  fainter to the sides, hidden behind the ring. */
export function cardLook(offsetDeg: number): { scale: number; opacity: number } {
  const a = Math.abs(offsetDeg)
  if (a >= 120) return { scale: 0.62, opacity: 0 }
  return {
    scale: 1 - 0.3 * Math.min(a / 90, 1.27),
    opacity: 1 - (a / 120) ** 1.6,
  }
}

/** Speed the ring keeps when a swipe ends (degrees per 16 ms). A finger that stopped moving before
 *  letting go (more than 80 ms since the last move) gives no fling; very fast flicks are capped. */
export function releaseVelocity(velocity: number, msSinceLastMove: number): number {
  if (msSinceLastMove > 80) return 0
  return Math.max(-12, Math.min(12, velocity))
}
