// The 17 UN Sustainable Development Goals, for the spinning wheel on the About page (SdgWheel.tsx).
// Colours are the goals' official colours; the wheel itself is drawn by us (no UN logo file).
// Tested in tests/sdg.test.ts.

export type Goal = { n: number; name: string; color: string }

export const SDG_GOALS: Goal[] = [
  { n: 1, name: 'No poverty', color: '#E5243B' },
  { n: 2, name: 'Zero hunger', color: '#DDA63A' },
  { n: 3, name: 'Good health', color: '#4C9F38' },
  { n: 4, name: 'Quality education', color: '#C5192D' },
  { n: 5, name: 'Gender equality', color: '#FF3A21' },
  { n: 6, name: 'Clean water', color: '#26BDE2' },
  { n: 7, name: 'Clean energy', color: '#FCC30B' },
  { n: 8, name: 'Decent work', color: '#A21942' },
  { n: 9, name: 'Industry and innovation', color: '#FD6925' },
  { n: 10, name: 'Reduced inequalities', color: '#DD1367' },
  { n: 11, name: 'Sustainable cities', color: '#FD9D24' },
  { n: 12, name: 'Responsible consumption', color: '#BF8B2E' },
  { n: 13, name: 'Climate action', color: '#3F7E44' },
  { n: 14, name: 'Life below water', color: '#0A97D9' },
  { n: 15, name: 'Life on land', color: '#56C02B' },
  { n: 16, name: 'Peace and justice', color: '#00689D' },
  { n: 17, name: 'Partnerships', color: '#19486A' },
]

// the goals Haatmilao works on (same as the list on the About page)
export const SERVED = new Set([3, 4, 5, 8, 10, 11, 12, 13])

// A point on a circle of radius r, at `deg` degrees clockwise from straight up (SVG y points down).
function at(r: number, deg: number) {
  const a = (deg * Math.PI) / 180
  return { x: r * Math.sin(a), y: -r * Math.cos(a) }
}
const f = (v: number) => (Math.abs(v) < 0.005 ? 0 : v).toFixed(2)

// n equal ring slices between radius r0 (inside) and r1 (outside), the first starting at the top,
// going clockwise. Each has its SVG path and a label point in the middle of the slice.
export function wheelSegments(n: number, r0: number, r1: number) {
  const step = 360 / n
  return Array.from({ length: n }, (_, i) => {
    const a0 = i * step
    const a1 = a0 + step
    const o0 = at(r1, a0)
    const o1 = at(r1, a1)
    const i1 = at(r0, a1)
    const i0 = at(r0, a0)
    const d =
      `M${f(o0.x)} ${f(o0.y)} A${r1} ${r1} 0 0 1 ${f(o1.x)} ${f(o1.y)} ` +
      `L${f(i1.x)} ${f(i1.y)} A${r0} ${r0} 0 0 0 ${f(i0.x)} ${f(i0.y)} Z`
    return { d, label: at((r0 + r1) / 2, a0 + step / 2), angle: a0 + step / 2 }
  })
}
