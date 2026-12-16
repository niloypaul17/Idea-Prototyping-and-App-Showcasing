import { test } from 'node:test'
import assert from 'node:assert/strict'
import { orbitSlot, orbitRadius, foldProgress, stagger } from '../src/lib/orbit.ts'

test('orbitSlot: the front item (angle 0) is lowest, biggest and on top', () => {
  const front = orbitSlot(0, 10, 0, 120)
  const back = orbitSlot(5, 10, 0, 120)
  assert.ok(Math.abs(front.x) < 1e-6)
  assert.ok(front.y > back.y, 'front sits lower on screen')
  assert.ok(front.scale > back.scale)
  assert.ok(front.z > back.z)
})

test('orbitSlot: turning the ring by one step moves item 1 to the front', () => {
  const a = orbitSlot(1, 10, -36, 120)
  assert.ok(Math.abs(a.x) < 1e-6)
  assert.equal(a.z, orbitSlot(0, 10, 0, 120).z)
})

test('orbitRadius: fits a phone, wider on tablets and laptops', () => {
  assert.equal(orbitRadius(375), 141.5)
  assert.equal(orbitRadius(320), 114)
  assert.equal(orbitRadius(800), 210)
  assert.equal(orbitRadius(1440), 250)
})

test('foldProgress: 0 until the hero reaches the top bar, 1 once almost all of it has passed', () => {
  assert.equal(foldProgress(120, 320), 0)
  assert.equal(foldProgress(72, 320), 0)
  assert.equal(foldProgress(72 - 140, 320), 0.5)
  assert.equal(foldProgress(-900, 320), 1)
})

test('stagger: each button starts a little later and all have arrived before the end', () => {
  assert.equal(stagger(0, 0), 0)
  assert.ok(stagger(0.2, 0) > stagger(0.2, 7))
  for (let i = 0; i < 8; i++) assert.equal(stagger(0.75, i), 1)
})
