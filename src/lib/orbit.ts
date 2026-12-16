// The turning ring of feature icons on the sign-in page (IconOrbit.tsx), seen a little from above:
// a flat ellipse where the icon at the front (bottom) is biggest and on top, the back ones small.
// Tested in tests/orbit.test.ts.

/** Where icon i of count sits when the ring has turned angleDeg; radius in px (half the width). */
export function orbitSlot(i: number, count: number, angleDeg: number, radius: number) {
  const a = ((i * 360) / count + angleDeg) * (Math.PI / 180)
  const depth = Math.cos(a) // 1 = front, -1 = back
  return {
    x: radius * Math.sin(a),
    y: radius * 0.36 * depth,
    scale: 0.62 + 0.38 * ((depth + 1) / 2),
    z: Math.round((depth + 1) * 50),
    depth,
    opacity: 0.5 + 0.5 * ((depth + 1) / 2), // back icons fainter
  }
}

/** Ring radius from the window width: fits a phone screen; tablets and laptops get a wider ring.
 *  Used by the sign-in ring and by the welcome ring as it folds into icons, so the two match. */
export function orbitRadius(w: number) {
  return w >= 1024 ? 250 : w >= 768 ? 210 : Math.max(110, Math.min(170, (w - 32) / 2 - 30))
}

/** The sign-in ring starts this small, then grows to full size (auth.css .orbit-ring uses the same). */
export const ORBIT_START_SCALE = 0.84
