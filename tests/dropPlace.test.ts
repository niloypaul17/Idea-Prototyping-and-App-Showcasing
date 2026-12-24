import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dropPhotoPlace, dropVideoPlace } from '../src/lib/dropPlace.ts'

// a small EXIF block: one camera name and a GPS part with a latitude kept outside the list
function tiff(little: boolean) {
  const b = new Uint8Array(100)
  const v = new DataView(b.buffer)
  b.set(little ? [0x49, 0x49] : [0x4d, 0x4d])
  v.setUint16(2, 42, little)
  v.setUint32(4, 8, little)
  v.setUint16(8, 2, little)
  const entry = (at: number, tag: number, type: number, n: number, value: number) => (v.setUint16(at, tag, little), v.setUint16(at + 2, type, little), v.setUint32(at + 4, n, little), v.setUint32(at + 8, value, little))
  entry(10, 0x0110, 2, 4, 0x41424300) // the camera's name
  entry(22, 0x8825, 4, 1, 40) // where the GPS part is
  v.setUint16(40, 1, little)
  entry(42, 2, 5, 3, 60) // latitude: 3 fractions at 60
  for (let i = 0; i < 6; i++) v.setUint32(60 + i * 4, 23 + i, little)
  return b
}
const bytes = (...p: (string | Uint8Array | number[])[]) => new Uint8Array(p.flatMap((x) => (typeof x === 'string' ? [...x].map((c) => c.charCodeAt(0)) : [...x])))
const has = (b: Uint8Array, s: string) => Buffer.from(b).toString('latin1').includes(s)

for (const little of [true, false])
  test(`photo: the place goes, everything else stays (${little ? 'little' : 'big'} endian)`, () => {
    const file = bytes([0xff, 0xd8], 'Exif\0\0', tiff(little), 'exif:GPSLatitude="23,48.5N" hdrgm:Version="1.0"', 'PIXELS')
    const before = file.slice()
    const out = dropPhotoPlace(file)!
    assert.equal(out.length, before.length)
    assert.ok(out.subarray(8 + 40, 8 + 84).every((x) => x === 0), 'GPS part and latitude are blank')
    assert.deepEqual(out.subarray(0, 8 + 40), before.subarray(0, 8 + 40))
    assert.ok(has(out, 'GPSLatitude="00,00.0N" hdrgm:Version="1.0"PIXELS'))
  })

test('HEIC: found without the "Exif" name in front; unsure = not used', () => {
  const out = dropPhotoPlace(bytes([0, 0, 0, 24], 'ftypheic', 'infe Exif', tiff(false), 'PIXELS'))!
  assert.ok(out.subarray(21 + 40, 21 + 84).every((x) => x === 0))
  assert.ok(has(out, 'PIXELS'))
  assert.equal(dropPhotoPlace(bytes([0, 0, 0, 24], 'ftypheic', 'infe Exif', 'something else entirely')), null)
  assert.equal(dropPhotoPlace(bytes([0xff, 0xd8], 'Exif\0\0', 'broken block')), null)
  assert.equal(dropPhotoPlace(bytes([0x89], 'PNG and more')), null)
})

test('video: only the place in the index is blanked', async () => {
  const box = (type: string, body: Uint8Array) => bytes([0, 0, 0, 8 + body.length], type, body)
  const place = '+23.8103+090.4125+012.345/'
  const file = new Blob([box('ftyp', bytes('qt  ')), box('mdat', bytes('frames ' + place)), box('moov', bytes('com.apple.quicktime.location.ISO6709 ' + place + ' iPhone 17'))], { type: 'video/quicktime' })
  const out = (await dropVideoPlace(file))!
  const s = Buffer.from(await out.arrayBuffer()).toString('latin1')
  assert.equal(out.size, file.size)
  assert.equal(out.type, 'video/quicktime')
  assert.ok(s.includes('ISO6709 +00.0000+000.0000+000.000/ iPhone 17'))
  assert.ok(s.includes('frames ' + place), 'the picture data is not touched')
  assert.equal(await dropVideoPlace(new Blob(['not a video at all'])), null)
})
