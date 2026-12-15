// Measures the Home ring (src/components/HomeRing.tsx): for each tall-factor, the smallest gap between
// icon boxes over a full turn, so the ring size is chosen by numbers, not by eye. Run: node scripts/ring-check.mjs
const N = Number(process.argv[2] ?? 10), ICON = Number(process.argv[3] ?? 36), LABEL = 14
const orbitRadius = (w) => (w >= 1024 ? 250 : w >= 768 ? 210 : Math.max(110, Math.min(170, (w - 32) / 2 - 30)))
function slot(i, angle, r, tall) {
  const a = ((i * 360) / N + angle) * (Math.PI / 180), d = Math.cos(a)
  return { x: r * Math.sin(a), y: r * 0.36 * d * tall, s: 0.62 + 0.38 * ((d + 1) / 2), d }
}
for (const w of [360, 375, 414]) for (const f of [1.0, 1.1, 1.2]) for (const tall of [0.9, 1.0, 1.1, 1.2, 1.3]) {
  const r = orbitRadius(w) * f
  let worst = 1e9
  for (let ang = 0; ang < 36; ang += 1) {
    const p = Array.from({ length: N }, (_, i) => slot(i, ang, r, tall))
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      // gap between boxes (icon + its label underneath), 0 or less = they touch
      const gx = Math.abs(p[i].x - p[j].x) - (ICON * (p[i].s + p[j].s)) / 2
      // labels show only on the front half (depth > 0.1); back icons are drawn without one
      const hi = (ICON * p[i].s + (p[i].d > 0.1 ? LABEL : 0)) / 2, hj = (ICON * p[j].s + (p[j].d > 0.1 ? LABEL : 0)) / 2
      const gy = Math.abs(p[i].y - p[j].y) - (hi + hj)
      worst = Math.min(worst, Math.max(gx, gy))
    }
  }
  const half = r + ICON / 2
  console.log(`w${w} wide x${f} tall x${tall}: min gap ${worst.toFixed(0)}px, needs ${(half * 2).toFixed(0)}px wide, height ${(2 * r * 0.36 * tall + ICON + LABEL + 24).toFixed(0)}px`)
}
