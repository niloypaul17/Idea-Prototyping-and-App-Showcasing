import test from 'node:test'
import assert from 'node:assert/strict'
import { pickOne } from '../src/lib/autoPlay.ts'

test('the video nearest to the middle plays, and only when most of it can be seen', () => {
  assert.equal(pickOne([{ id: 'a', share: 1, middle: 120 }, { id: 'b', share: 0.8, middle: 500 }], 800), 'b')
  assert.equal(pickOne([{ id: 'a', share: 0.7, middle: 100 }, { id: 'b', share: 0.4, middle: 420 }], 800), 'a')
  assert.equal(pickOne([{ id: 'a', share: 0.5, middle: 400 }], 800), null)
  assert.equal(pickOne([], 800), null)
})
