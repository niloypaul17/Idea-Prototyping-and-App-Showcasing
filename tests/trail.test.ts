import { test } from 'node:test'
import assert from 'node:assert/strict'
import { noted, stepUp, type Step } from '../src/lib/trail.ts'
import { parentOf } from '../src/components/navItems.ts'

/** A pretend browser: the same moves the app makes, so a whole visit can be walked through. */
function visit(...first: string[]) {
  let trail: string[] = [], idx = -1
  const push = (p: string) => void (trail = noted(trail, ++idx, p))
  first.forEach(push)
  return {
    push,
    up() {
      const s: Step = stepUp(trail, idx, trail[idx], parentOf(trail[idx]))
      if ('back' in s) idx -= s.back
      else trail = noted(trail, idx, s.to)
      return trail[idx]
    },
    phoneBack: () => trail[--idx],
  }
}

test('back goes one level up, not to the last page', () => {
  const v = visit('/', '/settings', '/events', '/settings/profile')
  assert.equal(v.up(), '/settings')
  assert.equal(v.up(), '/')
})
test('a page opened from a link: the parent takes its place, so the phone\'s back never returns to the child', () => {
  const v = visit('/u/a', '/games/g/x/edit')
  assert.equal(v.up(), '/games/g/x')
  assert.equal(v.up(), '/games')
  assert.equal(v.phoneBack(), '/u/a')
})
test('pages without a section go back to where they were opened', () => {
  const v = visit('/', '/people', '/u/a')
  assert.equal(v.up(), '/people')
  assert.equal(v.up(), '/')
  assert.equal(visit('/u/a').up(), '/')
})
test('no ping-pong between two pages', () => {
  const v = visit('/', '/people', '/u/a', '/feed/b', '/u/a', '/feed/b')
  assert.deepEqual([v.up(), v.up(), v.up(), v.up(), v.up()], ['/u/a', '/feed/b', '/u/a', '/people', '/'])
})
test('the same page twice in a row counts once', () => {
  assert.equal(visit('/people', '/u/a', '/u/a').up(), '/people')
})
test('a new page over an old visit forgets what came after it', () => {
  assert.deepEqual(noted(['/', '/a', '/b'], 1, '/c'), ['/', '/c'])
  assert.deepEqual(noted(['/', '/a', '/b'], 1, '/a'), ['/', '/a', '/b'])
})
