import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bestPlan, planMinutes, spareDash } from '../supabase/functions/_shared/games/spare-dash.ts'

test('make: 7 tasks around the bus stop, 15 minutes; same seed, same puzzle', () => {
  const p = spareDash.make(3)
  assert.equal(p.tasks.length, 7)
  assert.equal(p.minutes, 15)
  assert.equal(new Set(p.tasks.map((t) => `${t.x},${t.y}`)).size, 7, 'no two tasks on one spot')
  assert.ok(p.tasks.every((t) => !(t.x === 0 && t.y === 0)), 'no task on the stop itself')
  assert.deepEqual(spareDash.make(3), p)
})

test('planMinutes: walk (1 block = 1 min) + task time + the walk back to the stop', () => {
  const p = {
    minutes: 15,
    tasks: [
      { id: 0, title: 'a', x: 2, y: 0, minutes: 3, value: 2 },
      { id: 1, title: 'b', x: 2, y: 1, minutes: 2, value: 1 },
    ],
  }
  assert.equal(planMinutes(p, [0]), 2 + 3 + 2)
  assert.equal(planMinutes(p, [0, 1]), 2 + 3 + 1 + 2 + 3)
  assert.equal(planMinutes(p, []), 0)
})

test('bestPlan: the most help that fits, found by trying every order', () => {
  const p = spareDash.make(12)
  const best = bestPlan(p)
  assert.ok(best.value > 0)
  assert.ok(planMinutes(p, best.order) <= p.minutes)
})

test('check: distinct task numbers, and the plan must fit the minutes', () => {
  const p = spareDash.make(12)
  const best = bestPlan(p)
  assert.deepEqual(spareDash.check(p, best.order), best.order)
  assert.deepEqual(spareDash.check(p, []), [])
  assert.equal(spareDash.check(p, [0, 0]), null)
  assert.equal(spareDash.check(p, [9]), null)
  assert.equal(spareDash.check(p, [0, 1, 2, 3, 4, 5, 6]), null, 'all seven never fit in 15 minutes')
  assert.equal(spareDash.check(p, 'go'), null)
})

test('score: the best plan scores 10 and wins; doing nothing scores 0', () => {
  const p = spareDash.make(12)
  const best = spareDash.score(p, bestPlan(p).order)
  assert.equal(best.score, 10)
  assert.ok(best.won)
  const none = spareDash.score(p, [])
  assert.equal(none.score, 0)
  assert.equal(none.won, false)
})
