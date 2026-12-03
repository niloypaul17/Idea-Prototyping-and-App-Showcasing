import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildHistory, type HistoryPost, type HistoryHop, type HistoryApp } from '../src/lib/history.ts'

const ME = 'me'
const post = (o: Partial<HistoryPost>): HistoryPost => ({
  id: 'p',
  title: 't',
  type: 'ask',
  status: 'open',
  author_id: ME,
  requester_id: null,
  helper_id: null,
  created_at: '2026-12-01T10:00:00Z',
  matched_at: null,
  done_at: null,
  ...o,
})

test('my asks, the helps I gave and my offers get the right role', () => {
  const items = buildHistory(ME, {
    posts: [
      post({ id: 'a', title: 'Need a calculator' }),
      post({ id: 'h', author_id: 'x', requester_id: 'x', helper_id: ME, status: 'done', done_at: '2026-12-02T09:00:00Z' }),
      post({ id: 'o', type: 'offer', title: 'Can teach C++' }),
      post({ id: 'o2', type: 'offer', author_id: ME, helper_id: ME, requester_id: 'y', status: 'done' }),
      post({ id: 'x', author_id: 'x', requester_id: 'x' }), // someone else's, not mine
    ],
    hops: [],
    apps: [],
  })
  const role = Object.fromEntries(items.map((i) => [i.key, i.kind]))
  assert.deepEqual(role, { 'post-a': 'asked', 'post-h': 'helped', 'post-o': 'offered', 'post-o2': 'helped' })
})

test('newest first, using when it finished if it did', () => {
  const items = buildHistory(ME, {
    posts: [
      post({ id: 'old', created_at: '2026-11-20T10:00:00Z' }),
      post({ id: 'h', author_id: 'x', helper_id: ME, status: 'done', created_at: '2026-11-01T00:00:00Z', done_at: '2026-12-02T00:00:00Z' }),
    ],
    hops: [
      { id: 'r1', post_id: 'p9', hop_no: 2, status: 'delivered', drop_label: 'Banani', pickup_at: '2026-11-30T08:00:00Z', delivered_at: '2026-11-30T09:00:00Z', credits: 2 },
    ],
    apps: [
      { id: 'ap', status: 'shortlisted', created_at: '2026-12-01T12:00:00Z', listing_id: 'l1', listing: { title: 'UI intern', kind: 'internship' } },
    ],
  })
  assert.deepEqual(items.map((i) => i.key), ['post-h', 'app-ap', 'hop-r1', 'post-old'])
  assert.equal(items[1].status, 'Shortlisted')
  assert.equal(items[1].to, '/opportunities/l1')
  assert.equal(items[2].kind, 'carried')
  assert.equal(items[2].to, '/post/p9')
})

test('statuses read in plain words', () => {
  const items = buildHistory(ME, {
    posts: [post({ id: 'm', status: 'matched' }), post({ id: 'c', status: 'cancelled' })],
    hops: [],
    apps: [],
  })
  assert.deepEqual(items.map((i) => i.status).sort(), ['Cancelled', 'In progress'])
})
