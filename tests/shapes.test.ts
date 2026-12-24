import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LAYOUTS, boxOf, clipOf, shapes, type Point, type Shape } from '../src/lib/shapes.ts'

const inside = ([x, y]: Point, s: Shape) => {
  let hit = false
  for (let i = 0, j = s.length - 1; i < s.length; j = i++) if (s[i][1] > y !== s[j][1] > y && x < ((s[j][0] - s[i][0]) * (y - s[i][1])) / (s[j][1] - s[i][1]) + s[i][0]) hit = !hit
  return hit
}

for (const { id } of LAYOUTS)
  test(`${id}: 2 to 6 photos fill the whole sheet, and each photo is big enough to see and tap`, () => {
    for (const tall of [16 / 9, 1.25])
      for (let n = 2; n <= 6; n++) {
        const all = shapes(id, n, tall)
        assert.equal(all.length, n)
        const seen = new Array(n).fill(0)
        let empty = 0
        for (let i = 0; i < 40; i++)
          for (let j = 0; j < 40; j++) {
            const p: Point = [(i + 0.5) / 40, (j + 0.5) / 40]
            const top = all.findLastIndex((s) => inside(p, s))
            if (top < 0) empty++
            else seen[top]++
          }
        assert.equal(empty, 0, `${n}: ${empty} points without a photo`)
        assert.ok(Math.min(...seen) / 1600 > 0.06, `${n}: smallest photo ${Math.min(...seen) / 16}%`)
        for (const s of all) for (const [x, y] of s) assert.ok(x >= -1e-9 && x <= 1 + 1e-9 && y >= -1e-9 && y <= 1 + 1e-9, 'stays on the sheet')
      }
  })

test('clipOf: the shape inside its own box', () => {
  const s: Shape = [[0.5, 0], [1, 0], [1, 0.5]]
  assert.equal(clipOf(s, boxOf(s)), 'polygon(0.00% 0.00%,100.00% 0.00%,100.00% 100.00%)')
})
