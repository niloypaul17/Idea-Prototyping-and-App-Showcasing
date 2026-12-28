import { test } from 'node:test'
import assert from 'node:assert/strict'
import { textParts, clampOverlay, hasExtras, overlayProblem, penLine, promptOf, pullToMiddle, timeLeft, twoFingers } from '../src/lib/extras.ts'

test('textParts: links and hashtags (Bangla too) are cut out; a # inside a link stays in the link', () => {
  assert.deepEqual(textParts('go #ঢাকা and https://x.org/a#top now'), ['go ', '#ঢাকা', ' and ', 'https://x.org/a#top', ' now'])
})

test('clampOverlay: stays on the stage and between half and triple size', () => {
  assert.deepEqual(clampOverlay({ t: 'text', x: -1, y: 2, s: 9 }), { t: 'text', x: 0, y: 1, s: 3 })
})

test('hasExtras: empty choices count as nothing', () => {
  assert.equal(hasExtras({ location: '', overlays: [] }, []), false)
  assert.equal(hasExtras({ filter: 'mono' }, []), true)
})

test('a story with nothing added needs no extras call', () => {
  assert.equal(hasExtras({ overlays: undefined, filter: undefined }, []), false)
  assert.equal(hasExtras({ overlays: [] }, []), false)
})

test('two fingers: twice as wide apart is twice as big, a quarter turn is 90 degrees, nearly straight is straight', () => {
  const a = { x: 0, y: 0 }
  assert.deepEqual(twoFingers({ s: 1 }, [a, { x: 100, y: 0 }], [a, { x: 200, y: 0 }]), { s: 2, r: 0 })
  assert.deepEqual(twoFingers({ s: 1, r: 10 }, [a, { x: 100, y: 0 }], [a, { x: 0, y: 100 }]), { s: 1, r: 100 })
  assert.equal(twoFingers({ s: 1, r: 0 }, [a, { x: 100, y: 0 }], [a, { x: 100, y: 5 }]).r, 0)
  assert.equal(twoFingers({ s: 1 }, [a, a], [a, a]).s, 1) // both on one point: no division by zero
})
test('turning past half a circle goes on from the other side, as the database wants it', () => {
  assert.equal(clampOverlay({ t: 'text', x: 0.5, y: 0.5, s: 1, r: 190 }).r, -170)
  assert.equal(clampOverlay({ t: 'text', x: 0.5, y: 0.5, s: 1, r: -200 }).r, 160)
  assert.equal('r' in clampOverlay({ t: 'text', x: 0.5, y: 0.5, s: 1 }), false)
})
test('the middle pulls', () => {
  assert.deepEqual(pullToMiddle(0.51, 0.3), { x: 0.5, y: 0.3, midX: true, midY: false })
})
test('a drawn line: whole numbers inside the stage, few points, a dot is a line too', () => {
  assert.equal(penLine([{ x: 0, y: 0 }, { x: 0.001, y: 0 }, { x: 1.2, y: 1 }]), '0 0 1000 1000')
  assert.equal(penLine([{ x: 0.5, y: 0.5 }]), '500 500 500 500')
})
test('countdown: time in Dhaka', () => {
  const now = Date.parse('2027-01-01T00:00:00Z') // 6 in the morning in Dhaka
  assert.deepEqual(timeLeft('2027-01-02T07:30', now), { d: 1, h: 1, m: 30 })
  assert.equal(timeLeft('2027-01-01T06:00', now), null)
})
test('a poll needs a question and two answers', () => {
  assert.ok(overlayProblem({ t: 'poll', x: 0, y: 0, s: 1, v: 'Cha?', o: ['Yes', ' '] }))
  assert.equal(overlayProblem({ t: 'poll', x: 0, y: 0, s: 1, v: 'Cha?', o: ['Yes', 'No'] }), null)
  assert.ok(overlayProblem({ t: 'countdown', x: 0, y: 0, s: 1, v: 'Exam', a: '2020-01-01T10:00' }))
})
test('one prompt a day', () => {
  assert.notEqual(promptOf('2027-01-01'), promptOf('2027-01-02'))
  assert.ok(promptOf('2027-01-21'))
})
