// Haatmilao AI: the first questions.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { startersFor } from '../src/lib/starters.ts'

test('the first questions fit the page', () => {
  const labels = (path: string) => startersFor(path).map((s) => s.label)
  assert.ok(labels('/games/mine').includes('How do I upload a game?'))
  assert.ok(labels('/events/123').includes('Message my tour group'))
  assert.deepEqual(startersFor('/'), startersFor('/about'))
})
