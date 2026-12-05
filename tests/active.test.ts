import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildActive } from '../src/lib/active.ts'

const me = 'me'
const today = '2026-12-03'
const post = (o: Record<string, unknown>) => ({
  id: 'p',
  title: 'Help',
  type: 'ask',
  category: 'study',
  status: 'open',
  author_id: me,
  requester_id: me,
  helper_id: null,
  expires_at: '2026-12-04T00:00:00Z',
  ...o,
})
const now = new Date('2026-12-03T10:00:00Z')

test('nothing going on: empty list', () => {
  assert.deepEqual(buildActive({ me, today, now, posts: [], hops: [], tours: [] }), [])
})

test('labels: helping, getting help, waiting, relay leg, tour on now / upcoming', () => {
  const items = buildActive({
    me,
    today,
    now,
    posts: [
      post({ id: 'wait', status: 'open' }),
      post({ id: 'helping', status: 'matched', author_id: 'x', requester_id: 'x', helper_id: me }),
      post({ id: 'getting', status: 'matched', helper_id: 'y' }),
    ],
    hops: [{ id: 'h1', post_id: 'r1', status: 'carrying', drop_label: 'Farmgate' }],
    tours: [
      {
        id: 't-on',
        title: 'Sajek',
        start_date: '2026-12-02',
        end_date: '2026-12-04',
        status: 'planning',
      },
      {
        id: 't-soon',
        title: 'Cox',
        start_date: '2026-12-10',
        end_date: '2026-12-12',
        status: 'planning',
      },
    ],
  })
  const byId = Object.fromEntries(items.map((i) => [i.id, i]))
  assert.equal(byId['post:helping'].label, 'You are helping')
  assert.equal(byId['post:getting'].label, 'Getting help')
  assert.equal(byId['post:wait'].label, 'Waiting for a helper')
  assert.equal(byId['hop:h1'].label, 'Carrying a relay leg')
  assert.equal(byId['hop:h1'].to, '/post/r1')
  assert.equal(byId['tour:t-on'].label, 'Tour on now')
  assert.equal(byId['tour:t-soon'].label, 'Tour starts Thu 10 Dec')
  assert.equal(byId['tour:t-on'].to, '/tours/t-on')
})

test('order: things that need you now first, waiting and upcoming last', () => {
  const items = buildActive({
    me,
    today,
    now,
    posts: [
      post({ id: 'wait', status: 'open' }),
      post({ id: 'helping', status: 'matched', author_id: 'x', requester_id: 'x', helper_id: me }),
    ],
    hops: [],
    tours: [
      {
        id: 'soon',
        title: 'Cox',
        start_date: '2026-12-10',
        end_date: '2026-12-12',
        status: 'planning',
      },
      {
        id: 'on',
        title: 'Sajek',
        start_date: '2026-12-03',
        end_date: '2026-12-03',
        status: 'planning',
      },
    ],
  })
  assert.deepEqual(
    items.map((i) => i.id),
    ['post:helping', 'tour:on', 'post:wait', 'tour:soon'],
  )
})

test('left out: ended or finished tours, expired open asks, finished relay legs', () => {
  const items = buildActive({
    me,
    today,
    now,
    posts: [post({ id: 'old', status: 'open', expires_at: '2026-12-02T00:00:00Z' })],
    hops: [{ id: 'h', post_id: 'r', status: 'delivered', drop_label: '' }],
    tours: [
      {
        id: 'past',
        title: 'A',
        start_date: '2026-11-20',
        end_date: '2026-11-21',
        status: 'planning',
      },
      { id: 'done', title: 'B', start_date: '2026-12-03', end_date: '2026-12-04', status: 'done' },
    ],
  })
  assert.deepEqual(items, [])
})

test('tour starting today or tomorrow says so', () => {
  const items = buildActive({
    me,
    today,
    now,
    posts: [],
    hops: [],
    tours: [
      {
        id: 'tm',
        title: 'A',
        start_date: '2026-12-04',
        end_date: '2026-12-05',
        status: 'planning',
      },
    ],
  })
  assert.equal(items[0].label, 'Tour starts tomorrow')
})

// The top bar dot flashes only when Active now has something you haven't seen on the Active now screen.
import { hasUnseen, markSeen } from '../src/lib/active.ts'
const it = (id: string) => ({ id, kind: 'help', title: 't', label: 'l', to: '/', rank: 1 }) as never

test('hasUnseen: true only when an item was not seen yet', () => {
  assert.equal(hasUnseen([], []), false)
  assert.equal(hasUnseen([it('post:a')], []), true)
  assert.equal(hasUnseen([it('post:a')], ['post:a']), false)
  assert.equal(hasUnseen([it('post:a'), it('hop:b')], ['post:a']), true)
  assert.equal(hasUnseen(null, []), false) // still loading
})

test('markSeen keeps only the ids still going on', () => {
  assert.deepEqual(markSeen([it('post:a'), it('tour:c')]), ['post:a', 'tour:c'])
  assert.deepEqual(markSeen(null), [])
})
