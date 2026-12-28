import test from 'node:test'
import assert from 'node:assert/strict'
import { crc32, inflateSync } from 'node:zlib'
import { penDots, penPng } from '../supabase/functions/_shared/penPng.ts'

test('a drawing becomes a real PNG with the line in it', async () => {
  const lines = [{ d: '0 500 1000 500', w: 1 }]
  const png = Buffer.from(await penPng(lines))
  assert.equal(png.subarray(1, 4).toString(), 'PNG')
  let at = 8, packed = Buffer.alloc(0)
  while (at < png.length) {
    const size = png.readUInt32BE(at)
    assert.equal(png.readUInt32BE(at + 8 + size), crc32(png.subarray(at + 4, at + 8 + size)), 'checksum')
    if (png.subarray(at + 4, at + 8).toString() === 'IDAT') packed = png.subarray(at + 8, at + 8 + size)
    at += 12 + size
  }
  const raw = inflateSync(packed)
  assert.equal(raw.length, 271 * 480)
  assert.equal(raw[271 * 240 + 100], 0, 'black in the middle')
  assert.equal(raw[271 * 10 + 100], 255, 'white above')
  assert.equal(penDots([{ d: '0 0 1000 1000', w: 3 }]).length, 270 * 480) // nothing is written past the edge
})
