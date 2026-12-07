import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tripKm, summarize, MODE_GROUP } from '../src/lib/tripStats.ts'

// Kuril bus stop -> Banani (about 3.3 km apart in a straight line)
const kuril = { from_lat: 23.8203, from_lng: 90.4219 }
const banani = { to_lat: 23.7937, to_lng: 90.4066 }
const trip = (mode: string, leaves_at: string) => ({ ...kuril, ...banani, mode, leaves_at }) as Parameters<typeof tripKm>[0] & { mode: string; leaves_at: string }

test('tripKm is the straight-line distance in km, one decimal', () => {
  assert.equal(tripKm(trip('walk', '2026-12-07T03:00:00Z')), 3.3)
})

test('modes are grouped the way people talk about them', () => {
  assert.equal(MODE_GROUP.walk, 'walk')
  assert.equal(MODE_GROUP.rickshaw, 'ride')
  assert.equal(MODE_GROUP.bike, 'ride')
  assert.equal(MODE_GROUP.bus, 'bus')
  assert.equal(MODE_GROUP.car, 'car')
})

test('summarize counts only trips in the last 7 days that have started, per mode and per day', () => {
  const now = new Date('2026-12-07T12:00:00Z') // Monday 6 PM in Dhaka
  const s = summarize(
    [
      trip('walk', '2026-12-07T03:00:00Z'), // today
      trip('bus', '2026-12-06T03:00:00Z'), // yesterday
      trip('rickshaw', '2026-12-06T10:00:00Z'), // yesterday
      trip('car', '2026-11-20T03:00:00Z'), // too old
      trip('walk', '2026-12-08T03:00:00Z'), // not yet
    ],
    now,
  )
  assert.equal(s.trips, 3)
  assert.deepEqual(s.km, { walk: 3.3, ride: 3.3, bus: 3.3, car: 0 })
  assert.equal(s.totalKm, 9.9)
  assert.equal(s.perDay.length, 7)
  assert.equal(s.perDay[6], 3.3) // today is last
  assert.equal(s.perDay[5], 6.6) // yesterday
  assert.equal(s.perDay.slice(0, 5).reduce((a, b) => a + b, 0), 0)
})

test('CO2 saved compares with going the same way by car', () => {
  const now = new Date('2026-12-07T12:00:00Z')
  const s = summarize([trip('walk', '2026-12-07T03:00:00Z'), trip('bus', '2026-12-07T04:00:00Z'), trip('car', '2026-12-07T05:00:00Z')], now)
  // walk saves 3.3 x 0.17, bus saves 3.3 x (0.17 - 0.10), the car saves nothing
  assert.equal(s.co2SavedKg, Math.round((3.3 * 0.17 + 3.3 * 0.07) * 10) / 10)
})

test('no trips gives zeros, not NaN', () => {
  const s = summarize([], new Date('2026-12-07T12:00:00Z'))
  assert.equal(s.trips, 0)
  assert.equal(s.totalKm, 0)
  assert.equal(s.co2SavedKg, 0)
  assert.deepEqual(s.perDay, [0, 0, 0, 0, 0, 0, 0])
})
