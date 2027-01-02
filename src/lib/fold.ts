// The fold at the top of Home (HomeStage.tsx): one picture closes like pleated cloth while the next one opens. Each pleat
// has two faces, the old picture on one and the new one on the other, and turns a quarter round; the pleats turn one after
// the other, from the side the next picture comes from.
export const PLEATS = 12
const SPREAD = 0.45 // the share of the whole fold that one pleat takes: smaller = a sharper wave
const clamp = (v: number) => Math.min(1, Math.max(0, v))

/** Pleat `i` of `n` when the fold is `p` done (0 to 1). `dir` 1: the next picture comes from the right, -1: from the left.
 *  old: the part of the pleat's width that still shows the old picture; turn: how far it has turned. */
export function pleat(p: number, i: number, n: number, dir: 1 | -1) {
  const wait = (dir > 0 ? n - 1 - i : i) / (n - 1)
  const x = clamp((clamp(p) - wait * (1 - SPREAD)) / SPREAD)
  const turn = x * x * (3 - 2 * x)
  const a = (turn * Math.PI) / 2
  return { turn, old: turn === 1 ? 0 : Math.cos(a) / (Math.cos(a) + Math.sin(a)) }
}

/** Draws the fold. `w`, `h` and the two pictures are in real pixels; `px`: pixels of the screen for one of the page. */
export function drawFold(c: CanvasRenderingContext2D, from: CanvasImageSource, to: CanvasImageSource, p: number, dir: 1 | -1, w: number, h: number, px: number) {
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.clearRect(0, 0, w, h)
  if (p <= 0 || p >= 1) return void c.drawImage(p <= 0 ? from : to, 0, 0)
  for (let i = 0; i < PLEATS; i++) {
    const x0 = Math.round((i * w) / PLEATS), x1 = Math.round(((i + 1) * w) / PLEATS), full = x1 - x0
    const { turn, old } = pleat(p, i, PLEATS, dir)
    const deep = Math.sin(turn * Math.PI) * 9 * px // the edge between the faces stands back
    const oldW = full * old, newW = full - oldW
    const face = (pic: CanvasImageSource, left: number, width: number, dark: number, leftEdge: boolean) => {
      if (width < 0.5) return
      // squeezed to its width, and slanting towards the edge that stands back
      const slant = (deep / full) * (leftEdge ? 1 : -1)
      c.setTransform(width / full, slant, 0, 1, left, leftEdge ? 0 : deep)
      c.drawImage(pic, x0, 0, full, h, 0, 0, full + (width > 1 ? 0.6 * (full / width) : 0), h)
      if (dark > 0.01) {
        c.fillStyle = `rgb(10 14 24 / ${dark.toFixed(3)})`
        c.fillRect(0, 0, full, h)
      }
    }
    const oldFirst = dir > 0
    face(from, oldFirst ? x0 : x0 + newW, oldW, turn * 0.6, oldFirst)
    face(to, oldFirst ? x0 + oldW : x0, newW, (1 - turn) * 0.5, !oldFirst)
  }
  c.setTransform(1, 0, 0, 1, 0, 0)
}

/** For people who asked for less motion: one picture fades into the other. */
export function drawFade(c: CanvasRenderingContext2D, from: CanvasImageSource, to: CanvasImageSource, p: number) {
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = 1
  c.drawImage(from, 0, 0)
  c.globalAlpha = clamp(p)
  c.drawImage(to, 0, 0)
  c.globalAlpha = 1
}
