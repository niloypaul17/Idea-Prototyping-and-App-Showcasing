// Recording a trip: what is kept, what is dropped, and what is hidden.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build, hideEnds, metres, simplify, stats, upTo, visited, type Ev, type Part, type Pt } from '../src/lib/trip.ts'

const T0 = 1_800_000_000_000
const LAT = 23.8
// a point so many metres east (and north) of the start
const lng = (m: number) => 90.4 + m / (111_195 * Math.cos((LAT * Math.PI) / 180))
const at = (s: number, m: number, acc = 8, north = 0): Ev => ({ t: T0 + s * 1000, lat: LAT + north / 111_195, lng: lng(m), acc })
const near = (a: number, b: number, off: number) => assert.ok(Math.abs(a - b) <= off, `${a} is not about ${b}`)
const walk = (from: number, secs: number, startM: number, speed = 1.4) => Array.from({ length: secs / 5 + 1 }, (_, i) => at(from + i * 5, startM + i * 5 * speed))

test('a plain walk: distance and time', () => {
  const s = stats(build([{ t: T0, mode: 'walk' }, ...walk(0, 600, 0)]).parts)
  near(s.metres, 840, 10)
  near(s.seconds, 600, 5)
  assert.deepEqual(s.by.map((x) => x.mode), ['walk'])
})

test('weak signals and single jumps are dropped', () => {
  const evs: Ev[] = [{ t: T0, mode: 'walk' }, ...walk(0, 300, 0)]
  evs.splice(20, 0, at(96, 900, 400)) // very unsure
  evs.splice(30, 0, at(141, 700)) // sure of itself, but nobody walks 500 m in a second
  near(stats(build(evs).parts).metres, 420, 15)
})

test('standing still adds time but no distance', () => {
  const evs: Ev[] = [{ t: T0, mode: 'walk' }]
  for (let i = 0; i < 60; i++) evs.push(at(i * 5, (i % 3) * 2)) // the usual wobble of a phone on a table
  const s = stats(build(evs).parts)
  assert.equal(s.metres, 0)
  near(s.seconds, 295, 5)
})

test('the bus is not thrown away when somebody forgets to change from walking', () => {
  const s = stats(build([{ t: T0, mode: 'walk' }, ...walk(0, 300, 0, 14)]).parts)
  near(s.metres, 4200, 250)
})

test('screen off for ten minutes: a gap, not a line', () => {
  const r = build([{ t: T0, mode: 'bus' }, ...walk(0, 100, 0, 10), ...walk(700, 100, 7000, 10)])
  assert.equal(r.parts.length, 2)
  near(stats(r.parts).metres, 2000, 20)
  near(stats(r.parts).seconds, 200, 10)
})

test('change keeps the line together, pause does not', () => {
  const change = build([{ t: T0, mode: 'walk' }, ...walk(0, 100, 0), { t: T0 + 101_000, mode: 'rickshaw' }, ...walk(105, 100, 145, 4)])
  assert.deepEqual(change.parts.map((p) => p.m), ['walk', 'rickshaw'])
  assert.deepEqual(change.parts[0].p.at(-1)!.slice(0, 2), change.parts[1].p[0].slice(0, 2))
  const pause = build([{ t: T0, mode: 'walk' }, ...walk(0, 100, 0), { t: T0 + 101_000, pause: true }, ...walk(105, 30, 145), { t: T0 + 200_000, mode: 'walk' }, ...walk(205, 100, 600)])
  assert.equal(pause.parts.length, 2)
  near(stats(pause.parts).metres, 280, 10) // nothing from the pause
  assert.equal(pause.on, true)
})

test('pressing a kind twice, or changing before the first signal, leaves no empty parts', () => {
  const r = build([{ t: T0, mode: 'walk' }, { t: T0 + 1000, mode: 'bus' }, { t: T0 + 2000, mode: 'bus' }, ...walk(5, 100, 0, 9)])
  assert.deepEqual(r.parts.map((p) => p.m), ['bus'])
})

test('a day on the road becomes 500 points and keeps its shape', () => {
  const p: Pt[] = Array.from({ length: 20_000 }, (_, i) => [lng(i * 5), LAT + (Math.sin(i / 300) * 400) / 111_195, i])
  const full: Part[] = [{ m: 'bus', p }, { m: 'walk', p: [p.at(-1)!, [lng(100_100), LAT, 20_100]] }]
  const small = simplify(full)
  assert.ok(small.reduce((n, x) => n + x.p.length, 0) <= 500)
  assert.equal(small.length, 2)
  assert.deepEqual(small[0].p[0], p[0])
  near(stats(small).metres / stats(full).metres, 1, 0.01)
  const many: Part[] = Array.from({ length: 400 }, (_, i) => ({ m: 'bus', p: [[lng(i * 100), LAT, i], [lng(i * 100 + 50), LAT, i + 1]] }))
  assert.ok(simplify(many).reduce((n, x) => n + x.p.length, 0) <= 500)
})

test('home stays hidden: nothing within 200 m of the first or last point, also when passing by', () => {
  const p: Pt[] = []
  for (let i = 0; i <= 200; i++) p.push([lng(i * 10), LAT, i]) // 2 km out
  for (let i = 0; i <= 260; i++) p.push([lng(2000 - i * 10), LAT, 201 + i]) // back, past home, 600 m on
  const home = p[0], end = p.at(-1)!
  const left = hideEnds([{ m: 'walk', p }])
  assert.ok(left.length > 1) // cut in two where it passes home
  for (const x of left.flatMap((y) => y.p)) assert.ok(metres(x, home) >= 200 && metres(x, end) >= 200)
  assert.deepEqual(hideEnds([{ m: 'walk', p: p.slice(0, 15) }]), []) // round the corner only
})

test('replay goes along the line and jumps over a gap', () => {
  const parts: Part[] = [{ m: 'walk', p: [[lng(0), LAT, 0], [lng(100), LAT, 60]] }, { m: 'bus', p: [[lng(1000), LAT, 600], [lng(1200), LAT, 630]] }]
  near(metres(upTo(parts, 50).at(-1)!.p.at(-1)!, parts[0].p[0]), 50, 1)
  const later = upTo(parts, 200)
  assert.equal(later.length, 2)
  near(metres(later[1].p.at(-1)!, parts[1].p[0]), 100, 1)
  assert.deepEqual(upTo(parts, 9999), parts)
})

test('places on the way are found between two far points', () => {
  const parts: Part[] = [{ m: 'bus', p: [[lng(0), LAT, 0], [lng(20_000), LAT, 1200]] }]
  const stop = { name: 'Bridge', lat: LAT + 200 / 111_195, lng: lng(9000) }
  const far = { name: 'Lake', lat: LAT + 5000 / 111_195, lng: lng(9000) }
  assert.deepEqual(visited(parts, [far, stop]).map((x) => x.name), ['Bridge'])
})
