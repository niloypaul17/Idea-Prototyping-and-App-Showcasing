import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BAR_ROWS, DRAWER_ROWS, PARTS, SHORTCUTS, parentOf } from '../src/components/navItems.ts'

test('parentOf: a page opened from a link goes back to its own section, a section goes Home', () => {
  const want: [string, string][] = [
    ['/games/relay-rush', '/games/daily'], ['/games/g/abc', '/games'], ['/games/daily', '/games'], ['/games/new', '/games'], ['/games', '/'],
    ['/events/new', '/events'], ['/events', '/'], ['/messages/abc', '/messages'], ['/settings/profile', '/settings'], ['/settings', '/'], ['/admin/people/abc', '/admin'], ['/admin', '/'], ['/about', '/'], ['/u/abc', '/'], ['/tag/x', '/'], ['/feed/abc', '/'], ['/post/abc', '/nearby'], ['/games/g/abc/edit', '/games/g/abc'], ['/notifications', '/'], ['/people', '/'], ['/wallet', '/'], ['/history', '/'],
  ]
  for (const [from, to] of want) assert.equal(parentOf(from), to, from)
})

test('the phone side bar has nothing that is on Home or in a bar', () => {
  const taken = new Set([...PARTS, ...BAR_ROWS].map((r) => r.to))
  assert.deepEqual([...SHORTCUTS, ...DRAWER_ROWS].filter((r) => taken.has(r.to)).map((r) => r.to), [])
  assert.deepEqual(BAR_ROWS.map((r) => r.to), ['/', '/messages', '/nearby', '/games', '/events', '/me'])
})
