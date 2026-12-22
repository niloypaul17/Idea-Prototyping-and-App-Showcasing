import { test } from 'node:test'
import assert from 'node:assert/strict'
import { settleUp, tourPhase, inviteLink, datesLabel } from '../src/lib/tours.ts'

test('settleUp: one person paid everything, the others pay them back their share', () => {
  const r = settleUp(['a', 'b', 'c'], [{ paid_by: 'a', amount: 900 }])
  assert.equal(r.total, 900)
  assert.equal(r.share, 300)
  assert.deepEqual(r.balances, { a: 600, b: -300, c: -300 })
  assert.deepEqual(r.transfers, [
    { from: 'b', to: 'a', amount: 300 },
    { from: 'c', to: 'a', amount: 300 },
  ])
})

test('settleUp: mixed payments need the fewest simple transfers', () => {
  const r = settleUp(
    ['a', 'b', 'c', 'd'],
    [
      { paid_by: 'a', amount: 1000 },
      { paid_by: 'b', amount: 200 },
      { paid_by: 'a', amount: 400 },
    ],
  )
  // total 1600, share 400: a +1000, b -200, c -400, d -400
  assert.equal(r.share, 400)
  const paidTo = r.transfers.filter((t) => t.to === 'a').reduce((s, t) => s + t.amount, 0)
  assert.equal(paidTo, 1000)
  assert.equal(r.transfers.length, 3)
})

test('settleUp: uneven split keeps every poisha (no money lost to rounding)', () => {
  const r = settleUp(['a', 'b', 'c'], [{ paid_by: 'a', amount: 100 }])
  // b and c each owe a third of 100; together that is what a gets back
  const owed = r.transfers.reduce((s, t) => s + t.amount, 0)
  assert.ok(Math.abs(owed - 66.67) < 0.02)
  const sum = Object.values(r.balances).reduce((s, v) => s + v, 0)
  assert.ok(Math.abs(sum) < 0.001)
})

test('settleUp: nothing spent, nothing to settle', () => {
  const r = settleUp(['a', 'b'], [])
  assert.equal(r.total, 0)
  assert.deepEqual(r.transfers, [])
})

test('settleUp: money paid by someone who left still counts for them', () => {
  const r = settleUp(['a', 'b'], [{ paid_by: 'x', amount: 200 }])
  assert.equal(r.share, 100)
  assert.deepEqual(r.balances, { a: -100, b: -100, x: 200 })
})

test('tourPhase: before, during and after the trip (dates in Dhaka)', () => {
  assert.equal(tourPhase('2026-12-10', '2026-12-12', '2026-12-09'), 'upcoming')
  assert.equal(tourPhase('2026-12-10', '2026-12-12', '2026-12-10'), 'on')
  assert.equal(tourPhase('2026-12-10', '2026-12-12', '2026-12-12'), 'on')
  assert.equal(tourPhase('2026-12-10', '2026-12-12', '2026-12-13'), 'ended')
})

test('inviteLink: a join link with the code', () => {
  assert.equal(
    inviteLink('https://haatmilao.vercel.app', 'K7Q2M9XA'),
    'https://haatmilao.vercel.app/events/join/K7Q2M9XA',
  )
})

test('datesLabel: one day, or first and last day', () => {
  assert.equal(datesLabel({ start_date: '2026-12-12', end_date: '2026-12-12' }), 'Sat 12 Dec')
  assert.equal(
    datesLabel({ start_date: '2026-12-12', end_date: '2026-12-14' }),
    'Sat 12 Dec – Mon 14 Dec',
  )
})
