// The light that runs round the screen when Haatmilao AI opens (EdgeLight in Assistant.tsx). It starts at the
// screen edge nearest the pressed button, runs both ways round and meets on the far side. Each straight piece is
// one bar that only grows (a transform), so a phone can do it at full speed. Tested in tests/edge.test.ts.

export const EDGE_MS = 800
type Side = 'top' | 'right' | 'bottom' | 'left'
export type Bar = {
  side: Side
  from: number // where it lies on its side, in shares of that side (0 to 1, from the left or the top)
  size: number
  back: boolean // grows towards the left or the top
  delay: number // shares of the whole run
  time: number
  colors: [string, string] // at its left/top end and at its right/bottom end
}

// rickshaw-art colours, once round the screen
const PAINT = ['#f7c948', '#f5a623', '#ef5b41', '#1f9a90', '#1a76ab']
function colorAt(share: number) {
  const p = (((share % 1) + 1) % 1) * PAINT.length
  const i = Math.floor(p)
  return `color-mix(in srgb, ${PAINT[i]} ${Math.round(100 - (p - i) * 100)}%, ${PAINT[(i + 1) % PAINT.length]})`
}

/** The bars of the run, for a press at x, y on a w x h screen. */
export function edgeRun(x: number, y: number, w: number, h: number): Bar[] {
  x = Math.min(w, Math.max(0, x))
  y = Math.min(h, Math.max(0, y))
  const all = 2 * (w + h)
  // the way round, clockwise from the top left corner
  const sides: { side: Side; at: number; len: number; turned: boolean }[] = [
    { side: 'top', at: 0, len: w, turned: false },
    { side: 'right', at: w, len: h, turned: false },
    { side: 'bottom', at: w + h, len: w, turned: true },
    { side: 'left', at: 2 * w + h, len: h, turned: true },
  ]
  const near = [y, w - x, h - y, x]
  const first = near.indexOf(Math.min(...near))
  const start = sides[first].at + [x, y, w - x, h - y][first]

  const bars: Bar[] = []
  for (const way of [1, -1]) {
    let gone = 0
    let i = first
    let inSide = start - sides[first].at // how far along this side, clockwise
    while (all / 2 - gone > 0.5) {
      const s = sides[i]
      const len = Math.min(way > 0 ? s.len - inSide : inSide, all / 2 - gone)
      const a = way > 0 ? inSide : inSide - len // its clockwise start
      if (len > 0.5) {
        const ends: [string, string] = [colorAt((s.at + a) / all), colorAt((s.at + a + len) / all)]
        bars.push({
          side: s.side,
          from: (s.turned ? s.len - a - len : a) / s.len,
          size: len / s.len,
          back: way > 0 === s.turned,
          delay: gone / (all / 2),
          time: len / (all / 2),
          colors: s.turned ? [ends[1], ends[0]] : ends,
        })
      }
      gone += len
      i = (i + way + 4) % 4
      inSide = way > 0 ? 0 : sides[i].len
    }
  }
  return bars
}
