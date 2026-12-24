import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parentOf } from '../src/components/navItems.ts'

test('parentOf: a page opened from a link goes back to its own section, a section goes Home', () => {
  const want: [string, string][] = [
    ['/games/relay-rush', '/games/daily'], ['/games/g/abc', '/games'], ['/games/daily', '/games'], ['/games/new', '/games'], ['/games', '/'],
    ['/events/new', '/events'], ['/events', '/'], ['/messages/abc', '/messages'], ['/admin/people/abc', '/admin'], ['/admin', '/'], ['/about', '/'], ['/u/abc', '/'], ['/tag/x', '/'],
  ]
  for (const [from, to] of want) assert.equal(parentOf(from), to, from)
})
