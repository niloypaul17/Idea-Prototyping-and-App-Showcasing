import { test } from 'node:test'
import assert from 'node:assert/strict'
import { coord, hoursOf } from '../api/weather.ts'
import { hourNow, roughly, townNear } from '../src/lib/weather.ts'

const now = Date.parse('2027-01-02T10:40:00Z')
const hour = (h: number, c: number) => ({ at: `2027-01-02T${String(h).padStart(2, '0')}:00:00Z`, c, sky: 'cloudy' })

test('the hour it is now is shown, also from an answer that is some hours old', () => {
  assert.equal(hourNow([hour(8, 20), hour(9, 22), hour(10, 24), hour(11, 25)], now)?.c, 24)
  assert.equal(hourNow([hour(11, 25)], now)?.c, 25)
  assert.equal(hourNow([hour(2, 15)], now), null, 'too old')
  assert.equal(hourNow([], now), null)
})
test('only a rough place leaves the phone', () => {
  assert.deepEqual(roughly({ lat: 23.82234, lng: 90.42731 }), { lat: 23.8, lng: 90.4 })
})
test('the town comes from our own list', () => {
  const list = [{ name: 'Dhaka', kind: 'city', lat: 23.81, lng: 90.41 }, { name: 'Savar', kind: 'town', lat: 23.85, lng: 90.26 }, { name: 'Ratargul', kind: 'spot', lat: 23.8, lng: 90.4 }] as const
  assert.equal(townNear({ lat: 23.8, lng: 90.4 }, [...list]), 'Dhaka')
  assert.equal(townNear({ lat: 51.5, lng: 0 }, [...list]), '')
})
test('the server takes nothing but two numbers in range', () => {
  assert.equal(coord('23.8223', 90), 23.8)
  assert.equal(coord('-91', 90), null)
  for (const bad of ['', 'x', '1e9', '23.8&lon=1', ['23'], undefined, 'NaN', ' 2']) assert.equal(coord(bad, 90), null)
})
test('a strange answer gives no hours', () => {
  for (const x of [null, {}, { properties: {} }, { properties: { timeseries: [{}, { time: 'x', data: {} }] } }]) assert.deepEqual(hoursOf(x), [])
  const step = { time: 't', data: { instant: { details: { air_temperature: 24.4 } }, next_1_hours: { summary: { symbol_code: 'fair_day' } } } }
  assert.deepEqual(hoursOf({ properties: { timeseries: [step] } }), [{ at: 't', c: 24, sky: 'fair_day' }])
})
