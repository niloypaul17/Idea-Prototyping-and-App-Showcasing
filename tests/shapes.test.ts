import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LAYOUTS, rows, boxOf, clipOf, shapes, type Point, type Shape } from '../src/lib/shapes.ts'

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

test('rows: nothing is cut, the order stays, and no row is a thin strip', () => {
  assert.deepEqual(rows([]), [])
  assert.deepEqual(rows([0.75, 0.75]), [2], 'two upright photos stand side by side')
  assert.deepEqual(rows([1.78, 1.78]), [1, 1], 'two wide ones lie under each other')
  for (const list of [[0.75, 1.5, 1.5], [0.46, 0.46, 0.46, 0.46], [1.78, 0.75, 1.33, 1, 0.56], [1, 1, 1, 1, 1], [4, 0.4, 4]]) {
    const plan = rows(list)
    assert.equal(plan.reduce((a, b) => a + b, 0), list.length)
    let at = 0
    for (const n of plan) {
      const high = 1 / list.slice(at, (at += n)).reduce((a, b) => a + b, 0) // height of the row for a width of 1
      assert.ok(high >= 0.2 && high <= 1.35, `${list} in ${plan}: a row of ${high.toFixed(2)}`)
    }
  }
})
