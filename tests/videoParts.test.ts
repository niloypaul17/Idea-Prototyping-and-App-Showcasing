import test from 'node:test'
import assert from 'node:assert/strict'
import { plan, type Stretch } from '../src/lib/videoParts.ts'

const film = (sizes: number[], unclean: number[] = []): Stretch[] => sizes.map((bytes, i) => ({ start: i, bytes, clean: !unclean.includes(i) }))

test('a short film stays one part', () => assert.deepEqual(plan(film([3, 3]), 2, 10), [{ start: 0, end: 2, bytes: 6 }]))
test('parts follow each other without a gap and none is too big', () => {
  const cuts = plan(film([4, 4, 4, 4, 4, 4, 4]), 7, 10)
  assert.deepEqual(cuts.map((c) => [c.start, c.end, c.bytes]), [[0, 2, 8], [2, 4, 8], [4, 6, 8], [6, 7, 4]])
})
test('it ends a part before a clean key frame when there is one', () => {
  assert.deepEqual(plan(film([3, 3, 3, 3, 3], [3]), 5, 10).map((c) => [c.start, c.end, c.bytes]), [[0, 2, 6], [2, 5, 9]])
  assert.deepEqual(plan(film([3, 3, 3, 3, 3], [1, 2, 3, 4]), 5, 10).map((c) => c.start), [0, 3], 'none is clean: cut anyway')
})
test('one stretch bigger than a part stands alone, to be recorded again', () => {
  assert.deepEqual(plan(film([3, 50, 3]), 3, 10).map((c) => [c.start, c.end, c.bytes]), [[0, 1, 3], [1, 2, 50], [2, 3, 3]])
})
