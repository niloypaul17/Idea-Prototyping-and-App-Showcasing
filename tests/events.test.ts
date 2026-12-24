import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EXAMPLES, foodFor, hasTool, headCount, inOrder, moved, pinnedFirst, webLink } from '../src/lib/events.ts'
import bn from '../src/lib/bn.ts'
import { datesLabel, tourPhase } from '../src/lib/tours.ts'
import { readPayload } from '../src/lib/tourChat.ts'

test('each kind of event has its own tools', () => {
  assert.ok(hasTool('tour', 'stay') && !hasTool('party', 'stay'))
  assert.ok(hasTool('party', 'food') && !hasTool('study', 'food'))
  assert.ok(hasTool('study', 'tasks') && !hasTool('tour', 'tasks'))
  assert.ok(hasTool('direct', 'poll') && !hasTool('direct', 'code') && !hasTool('direct', 'people'))
  assert.ok(hasTool(undefined, 'plan'), 'a group from before is a tour')
})

test('only a tour speaks of tickets, hotels and travel', () => {
  for (const type of ['party', 'study', 'other'] as const) {
    for (const tool of ['stay', 'travel', 'tickets', 'ticket', 'plan']) assert.ok(!hasTool(type, tool), `${type} ${tool}`)
    assert.doesNotMatch(Object.values(EXAMPLES[type]).join(' '), /ticket|hotel|bus|first-aid/i)
  }
  assert.match(EXAMPLES.tour.costs, /bus tickets/i)
  assert.match(EXAMPLES.study.costs, /study materials/i)
  for (const text of Object.values(EXAMPLES).flatMap((x) => Object.values(x))) assert.ok(bn[text], `no Bangla: ${text}`)
})

test('pinned events come first, the newest pin on top, the rest keeps its order', () => {
  const list = [{ id: 'a' }, { id: 'b', pinned_at: '2026-12-01T00:00:00+00:00' }, { id: 'c', pinned_at: null }, { id: 'd', pinned_at: '2026-12-02T00:00:00+00:00' }]
  assert.deepEqual(pinnedFirst(list).map((x) => x.id), ['d', 'b', 'a', 'c'])
})

test('head count: people with their guests', () => {
  const c = headCount([{ rsvp: 'going', extra_guests: 2 }, { rsvp: 'going' }, { rsvp: 'maybe', extra_guests: 1 }, { rsvp: 'no' }, {}])
  assert.deepEqual(c, { going: 4, maybe: 2, no: 1, waiting: 1 })
  assert.equal(foodFor(0.1, 3), 0.3)
  assert.equal(foodFor(2, 0), 2)
})

test('order: dragged ones first, then the default', () => {
  const list = [{ id: 'c' }, { id: 'a', position: 2 }, { id: 'b', position: 1 }, { id: 'a2' }]
  assert.deepEqual(inOrder(list, (a, b) => a.id.localeCompare(b.id)).map((x) => x.id), ['b', 'a', 'a2', 'c'])
  assert.deepEqual(moved(['a', 'b', 'c'], 0, 2), ['b', 'c', 'a'])
  assert.deepEqual(moved(['a', 'b', 'c'], 2, -4), ['c', 'a', 'b'])
})

test('links: only web pages', () => {
  assert.equal(webLink('docs.google.com/a'), 'https://docs.google.com/a')
  assert.equal(webLink('javascript:alert(1)'), null)
  assert.equal(webLink('hello'), null)
})

test('an event without dates is not over', () => {
  assert.equal(tourPhase(null, null, '2026-12-23'), 'open')
  assert.equal(datesLabel({ start_date: null, end_date: null }), 'No date yet')
})

test('a locked message keeps its poll and vote, and drops what does not fit', () => {
  assert.deepEqual(readPayload({ t: 'Where?', poll: { o: ['Sylhet', 'Sajek'] } })?.poll, { o: ['Sylhet', 'Sajek'] })
  assert.deepEqual(readPayload({ t: '', vote: { p: 'abc', i: 1 } })?.vote, { p: 'abc', i: 1 })
  assert.equal(readPayload({ t: 'x', poll: { o: ['only one'] } })?.poll, undefined)
  assert.equal(readPayload({ t: 'x', poll: { o: Array(50).fill('a') } })?.poll, undefined)
  assert.equal(readPayload({ t: '', vote: { p: 'abc', i: -1 } })?.vote, undefined)
  assert.equal(readPayload({ x: 1 }), null)
})
