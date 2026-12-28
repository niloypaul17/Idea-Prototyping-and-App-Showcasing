import test from 'node:test'
import assert from 'node:assert/strict'
import { wrap } from '../src/lib/shareCard.ts'

const fits = (n: number) => (s: string) => [...s].length <= n
test('words go into lines that fit', () => {
  assert.deepEqual(wrap('Rooftop dinner on Friday', fits(14), 5), ['Rooftop dinner', 'on Friday'])
  assert.deepEqual(wrap('', fits(5), 3), [])
  assert.deepEqual(wrap('one', fits(5), 3), ['one'])
})
test('too long: cut with an ellipsis, never too many lines, never endless', () => {
  assert.deepEqual(wrap('a b c d e f', fits(1), 3), ['a', 'b', 'c…'])
  assert.deepEqual(wrap('Supercalifragilistic day', fits(6), 3), ['Super…', 'day'])
  assert.equal(wrap('x'.repeat(300), fits(10), 2).length, 1)
})
