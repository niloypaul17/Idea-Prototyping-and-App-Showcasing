// The turning ring of feature icons on the sign-in page (IconOrbit.tsx), seen a little from above:
// a flat ellipse where the icon at the front (bottom) is biggest and on top, the back ones small.
// Tested in tests/lens.test.ts.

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
  }
}
