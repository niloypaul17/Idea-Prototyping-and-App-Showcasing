/** Reactions under a finger: how big each of `n` faces (each `w` px wide) is and how far it moves sideways when the finger
 *  is at `x`. The nearest grows, its neighbours make room, and the row as a whole keeps its width. */
export function lens(x: number | null, n: number, w: number) {
  const near = Array.from({ length: n }, (_, i) => (x === null ? 0 : Math.max(0, 1 - Math.abs(x - (i + 0.5) * w) / (w * 1.6)) ** 2))
  const base = 1 - near.reduce((a, b) => a + b, 0) / n
  let left = 0
  return near.map((k, i) => {
    const scale = base + k
    const move = left + (scale * w) / 2 - (i + 0.5) * w
    left += scale * w
    return { scale, move }
  })
}
