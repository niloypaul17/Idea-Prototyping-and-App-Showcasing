import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fitSpareMinutes, reachMeters, type SparePost } from '../src/lib/spare.ts'

const here = { lat: 23.8223, lng: 90.4273 }
// about 111 m per 0.001 degree of latitude
const north = (m: number) => ({ lat: here.lat + m / 111_000, lng: here.lng })
const p = (o: Partial<SparePost>): SparePost => ({
  id: 'x',
  author_id: 'other',
  type: 'ask',
  status: 'open',
  minutes: 10,
  approx_lat: here.lat,
  approx_lng: here.lng,
  ...o,
})

test('reach: walking there and back must fit in the time left after the task', () => {
  assert.equal(reachMeters(15, 5), 400) // (15-5)/2 min x 80 m/min
  assert.equal(reachMeters(10, 10), 150) // no time to walk: only right here
})

test('keeps open asks by others that fit the time and the walk, nearest first', () => {
  const posts = [
    p({ id: 'far', minutes: 5, ...latLng(north(900)) }),
    p({ id: 'near', minutes: 5, ...latLng(north(100)) }),
    p({ id: 'mid', minutes: 5, ...latLng(north(300)) }),
    p({ id: 'long', minutes: 20 }),
    p({ id: 'mine', author_id: 'me' }),
    p({ id: 'offer', type: 'offer' }),
    p({ id: 'taken', status: 'matched' }),
  ]
  const got = fitSpareMinutes(posts, here, 15, 'me')
  assert.deepEqual(got.map((g) => g.post.id), ['near', 'mid'])
  assert.ok(got[0].distance > 80 && got[0].distance < 120)
})

function latLng(x: { lat: number; lng: number }) {
  return { approx_lat: x.lat, approx_lng: x.lng }
}
