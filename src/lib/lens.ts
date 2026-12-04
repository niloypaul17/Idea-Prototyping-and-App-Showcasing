// The liquid lens on the welcome page (ThemeLens.tsx): the outline of a few drops that melt into each
// other like mercury ("metaballs"). Each drop spreads a field r²/d² around it; the outline is where the
// fields add up to exactly 1. Far apart, two drops are two round blobs; close together, the neck
// between them fills in and they flow into one. We trace that outline on a small grid
// ("marching squares") and draw it as a smooth curve.
// Tested in tests/lens.test.ts.

export type Pt = [number, number]
export type Drop = { x: number; y: number; r: number }

/** The outline(s) of the drops, as closed loops of points. cell = grid step in px (smaller = finer). */
export function gooContours(drops: Drop[], cell = 6): Pt[][] {
  const ds = drops.filter((d) => d.r > 0.5)
  if (ds.length === 0) return []
  const maxR = Math.max(...ds.map((d) => d.r))
  const pad = maxR * 2 + cell // far enough out that the field is below 1 at the grid's edge
  const minX = Math.min(...ds.map((d) => d.x)) - pad
  const minY = Math.min(...ds.map((d) => d.y)) - pad
  const nx = Math.ceil((Math.max(...ds.map((d) => d.x)) + pad - minX) / cell) + 1
  const ny = Math.ceil((Math.max(...ds.map((d) => d.y)) + pad - minY) / cell) + 1

  // field - 1 at every grid point (> 0 = inside); the outer border is forced outside so loops close
  const g = new Float32Array(nx * ny)
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      if (i === 0 || j === 0 || i === nx - 1 || j === ny - 1) {
        g[j * nx + i] = -1
        continue
      }
      const x = minX + i * cell
      const y = minY + j * cell
      let f = 0
      for (const d of ds) f += (d.r * d.r) / ((x - d.x) ** 2 + (y - d.y) ** 2 + 1e-6)
      g[j * nx + i] = f - 1
    }
  const at = (i: number, j: number) => g[j * nx + i]

  // edges are numbered: horizontal edge from (i,j) to (i+1,j) = j*nx+i; vertical (i,j)->(i,j+1) = H+j*nx+i
  const H = nx * ny
  const hEdge = (i: number, j: number) => j * nx + i
  const vEdge = (i: number, j: number) => H + j * nx + i
  const point = (e: number): Pt => {
    const vertical = e >= H
    const k = vertical ? e - H : e
    const i = k % nx
    const j = (k - i) / nx
    const a = at(i, j)
    const b = vertical ? at(i, j + 1) : at(i + 1, j)
    const t = a / (a - b) // where the field crosses 1 along the edge
    return vertical
      ? [minX + i * cell, minY + (j + t) * cell]
      : [minX + (i + t) * cell, minY + j * cell]
  }

  // each grid square adds 0, 1 or 2 line pieces between its edges; link them up
  const links = new Map<number, number[]>()
  const link = (a: number, b: number) => {
    links.set(a, [...(links.get(a) ?? []), b])
    links.set(b, [...(links.get(b) ?? []), a])
  }
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const tl = at(i, j) > 0
      const tr = at(i + 1, j) > 0
      const br = at(i + 1, j + 1) > 0
      const bl = at(i, j + 1) > 0
      const c = (tl ? 8 : 0) | (tr ? 4 : 0) | (br ? 2 : 0) | (bl ? 1 : 0)
      if (c === 0 || c === 15) continue
      const T = hEdge(i, j)
      const R = vEdge(i + 1, j)
      const B = hEdge(i, j + 1)
      const L = vEdge(i, j)
      // centre of the square decides the two "saddle" cases
      const centreIn = at(i, j) + at(i + 1, j) + at(i + 1, j + 1) + at(i, j + 1) > 0
      switch (c) {
        case 1:
        case 14:
          link(L, B)
          break
        case 2:
        case 13:
          link(B, R)
          break
        case 3:
        case 12:
          link(L, R)
          break
        case 4:
        case 11:
          link(T, R)
          break
        case 6:
        case 9:
          link(T, B)
          break
        case 7:
        case 8:
          link(L, T)
          break
        case 5: // top-right and bottom-left inside
          if (centreIn) {
            link(L, T)
            link(B, R)
          } else {
            link(T, R)
            link(L, B)
          }
          break
        case 10: // top-left and bottom-right inside
          if (centreIn) {
            link(T, R)
            link(L, B)
          } else {
            link(L, T)
            link(B, R)
          }
          break
      }
    }

  // walk each chain of linked edges round to where it started
  const loops: Pt[][] = []
  const seen = new Set<number>()
  for (const start of links.keys()) {
    if (seen.has(start)) continue
    const loop: Pt[] = []
    let prev = -1
    let cur = start
    while (!seen.has(cur)) {
      seen.add(cur)
      loop.push(point(cur))
      const next = (links.get(cur) ?? []).find((n) => n !== prev && !seen.has(n))
      if (next === undefined) break
      prev = cur
      cur = next
    }
    if (loop.length > 2) loops.push(loop)
  }
  return loops
}

/** Closed loops as one smooth SVG / CSS path (Catmull-Rom curves through every point). */
export function smoothPath(loops: Pt[][]): string {
  const f = (n: number) => n.toFixed(1)
  return loops
    .map((pts) => {
      const n = pts.length
      let d = `M${f(pts[0][0])} ${f(pts[0][1])}`
      for (let i = 0; i < n; i++) {
        const p0 = pts[(i - 1 + n) % n]
        const p1 = pts[i]
        const p2 = pts[(i + 1) % n]
        const p3 = pts[(i + 2) % n]
        d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`
      }
      return d + 'Z'
    })
    .join('')
}
