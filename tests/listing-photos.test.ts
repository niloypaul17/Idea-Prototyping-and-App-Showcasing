import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_PHOTOS, photoPath, photoSlots } from '../src/lib/opportunities.ts'

const id = '3f2b1c9e-0a4d-4e8f-9b7a-1c2d3e4f5a6b'
// the same rule the database checks (listing_photos_guard in 20261211091000_cv_and_photos.sql)
const dbRule = new RegExp(`^${id}/[0-5]-[a-z0-9]{6,12}\.(jpg|jpeg|png|webp)$`)

test('photo paths pass the database rule', () => {
  for (let i = 0; i < MAX_PHOTOS; i++) assert.match(photoPath(id, i, 'Ab-12_cd!3ef'), dbRule)
})

test('a short or odd random part is padded to a valid name', () => {
  assert.match(photoPath(id, 0, ''), dbRule)
  assert.match(photoPath(id, 0, '__'), dbRule)
})

test('there is no 7th photo', () => {
  assert.throws(() => photoPath(id, 6, 'abcdef12'))
  assert.throws(() => photoPath(id, -1, 'abcdef12'))
})

test('photoSlots keeps the room left for new photos', () => {
  assert.equal(photoSlots(0, 3), 3)
  assert.equal(photoSlots(4, 5), 2)
  assert.equal(photoSlots(6, 1), 0)
})
