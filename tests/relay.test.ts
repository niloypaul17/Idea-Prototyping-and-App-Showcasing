// Tests for the Relay Chain planner (supabase/functions/_shared/relay.ts). Run with `npm test`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { planRelay, type TripIn } from '../supabase/functions/_shared/relay.ts'

// Points on a straight north-south line in Dhaka; 0.01° latitude ≈ 1.1 km.
const at = (km: number) => ({ lat: 23.8 + km / 110.54, lng: 90.4 })
const trip = (
  id: string,
  fromKm: number,
  toKm: number,
  departMin: number,
  userId = id,
  speed = 300, // metres per minute (bus)
): TripIn => ({
  id,
  userId,
  name: id,
  from: at(fromKm),
  to: at(toKm),
  fromLabel: `${fromKm} km`,
  toLabel: `${toKm} km`,
  departMin,
  speed,
})

const A = at(0) // pickup
const B = at(9) // drop-off
const now = 9 * 60 // 9:00

test('one trip that passes the pickup and then the drop-off is a 1-hop relay', () => {
  const plan = planRelay(A, B, [trip('rafi', -1, 10, now + 10)], { nowMin: now })
  assert.ok(plan)
  assert.equal(plan.hops.length, 1)
  assert.equal(plan.hops[0].userId, 'rafi')
  // passes A after about 1 km (3–4 min), reaches B after 10 km
  assert.ok(plan.hops[0].pickupMin >= now + 10 && plan.hops[0].pickupMin <= now + 15)
  assert.ok(plan.arriveMin > plan.hops[0].pickupMin)
})

test('two trips that meet in the middle make a 2-hop chain in time order', () => {
  const plan = planRelay(
    A,
    B,
    [trip('rafi', 0, 4, now + 5), trip('mitu', 4, 9, now + 40)],
    { nowMin: now },
  )
  assert.ok(plan)
  assert.deepEqual(
    plan.hops.map((h) => h.userId),
    ['rafi', 'mitu'],
  )
  // the hand-over point is where rafi's trip ends and mitu's starts
  assert.equal(plan.hops[0].dropLabel, '4 km')
  assert.ok(plan.hops[1].pickupMin >= plan.hops[0].dropMin)
})

test('a second carrier who leaves before the item arrives cannot be used', () => {
  const plan = planRelay(
    A,
    B,
    [trip('rafi', 0, 4, now + 30), trip('mitu', 4, 9, now + 10)],
    { nowMin: now },
  )
  assert.equal(plan, null)
})

test('a trip going the wrong way (drop-off before pickup) is not a relay', () => {
  assert.equal(planRelay(A, B, [trip('rafi', 10, -1, now + 5)], { nowMin: now }), null)
})

test('fewer hops win over a faster but longer chain', () => {
  const plan = planRelay(
    A,
    B,
    [trip('rafi', 0, 4, now), trip('mitu', 4, 9, now + 15), trip('tanvir', -1, 10, now + 60)],
    { nowMin: now },
  )
  assert.ok(plan)
  assert.equal(plan.hops.length, 1)
  assert.equal(plan.hops[0].userId, 'tanvir')
})

test('the same person is never two hops of one chain', () => {
  const plan = planRelay(
    A,
    B,
    [trip('a', 0, 4, now + 5, 'rafi'), trip('b', 4, 9, now + 40, 'rafi')],
    { nowMin: now },
  )
  assert.equal(plan, null)
})

test('up to 3 hops are planned; a chain that needs 4 is not', () => {
  const three = [
    trip('h1', 0, 3, now + 5),
    trip('h2', 3, 6, now + 30),
    trip('h3', 6, 9, now + 60),
  ]
  assert.equal(planRelay(A, B, three, { nowMin: now })?.hops.length, 3)
  const four = [
    trip('h1', 0, 2, now + 5),
    trip('h2', 2, 4, now + 30),
    trip('h3', 4, 6, now + 60),
    trip('h4', 6, 9, now + 90),
  ]
  assert.equal(planRelay(A, B, four, { nowMin: now }), null)
})

test('a carrier whose trip already passed the pickup is skipped', () => {
  assert.equal(planRelay(A, B, [trip('rafi', -1, 10, now - 60)], { nowMin: now }), null)
})
