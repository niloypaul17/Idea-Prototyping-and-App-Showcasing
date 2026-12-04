import { test } from 'node:test'
import assert from 'node:assert/strict'
import { REPORT_REASONS, kindLabel, noteError } from '../src/lib/moderation.ts'

test('the six report reasons, in order, matching the database', () => {
  assert.deepEqual(
    REPORT_REASONS.map((r) => r.value),
    ['spam', 'scam', 'harassment', 'unsafe', 'banned_item', 'other'],
  )
})

test('a note may be up to 280 characters', () => {
  assert.equal(noteError('a'.repeat(280)), null)
  assert.equal(noteError('a'.repeat(281)), 'Keep it under 280 characters')
  assert.equal(noteError(''), null)
})

test('each kind has a plain name', () => {
  assert.equal(kindLabel('place_question'), 'question')
  assert.equal(kindLabel('post'), 'request')
  assert.equal(kindLabel('user'), 'person')
})
