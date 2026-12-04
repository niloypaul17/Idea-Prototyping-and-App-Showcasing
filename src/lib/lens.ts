// The liquid lens on the welcome page (ThemeLens.tsx): the outline of a soft blob, as points.
// It is a circle that stretches along the way the pointer moves (like a drop being pulled),
// gets a little thinner across it, and wobbles slightly so it looks liquid.
// Tested in tests/lens.test.ts.

export type Pt = [number, number]

/**
 * n points round the blob.
 * cx, cy: centre (px). r: radius (px). vx, vy: how fast the pointer moves (px per frame).
 * t: time in seconds (drives the wobble). wobble: off for "reduce motion".
 */
export function lensPoints(
  cx: number,
  cy: number,
  r: number,
  vx: number,
  vy: number,
  t: number,
  wobble = true,
  n = 48,
): Pt[] {
  const speed = Math.hypot(vx, vy)
  const stretch = Math.min(0.35, speed / 100) // at most 35% longer along the motion
  const dir = Math.atan2(vy, vx)
  const pts: Pt[] = []
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2
    const c = Math.cos(a - dir)
    const along = c * c // 1 on the motion line, 0 across it
    let k1 = 1 + stretch * along - 0.4 * stretch * (1 - along)
    if (wobble) k1 += 0.035 * (0.6 * Math.sin(3 * a + t * 2.1) + 0.4 * Math.sin(5 * a - t * 1.4))
    pts.push([cx + Math.cos(a) * r * k1, cy + Math.sin(a) * r * k1])
  }
  return pts
}

/** The points as a CSS clip-path polygon. */
export function lensPolygon(pts: Pt[]): string {
  return `polygon(${pts.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(', ')})`
}

/** The same outline as a smooth SVG path (for the glass rim drawn on top). */
export function lensPath(pts: Pt[]): string {
  const n = pts.length
  if (!n) return ''
  // Catmull-Rom through every point, as cubic Béziers
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n]
    const p1 = pts[i]
    const p2 = pts[(i + 1) % n]
    const p3 = pts[(i + 2) % n]
    const c1x = p1[0] + (p2[0] - p0[0]) / 6
    const c1y = p1[1] + (p2[1] - p0[1]) / 6
    const c2x = p2[0] - (p3[0] - p1[0]) / 6
    const c2y = p2[1] - (p3[1] - p1[1]) / 6
    d += `C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`
  }
  return d + 'Z'
}
