// Originals are uploaded untouched (full quality, HDR), so the place where they were taken has to come out of the file
// itself. The bytes are blanked where they are, nothing moves, so the picture and its HDR layer stay exactly the same.
// null = "I cannot be sure the place is gone": then the original is not used.

const text = (b: Uint8Array) => new TextDecoder('latin1').decode(b) // one letter per byte, so positions match

/** The GPS part of one TIFF block (that is what EXIF is). false = not a readable TIFF block. */
function blankTiff(b: Uint8Array, at: number): boolean {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  if (at + 8 > b.length) return false
  const little = b[at] === 0x49 && b[at + 1] === 0x49
  if (!little && !(b[at] === 0x4d && b[at + 1] === 0x4d)) return false
  if (v.getUint16(at + 2, little) !== 42) return false
  const list = (off: number) => {
    const start = at + off
    if (start + 2 > b.length) return null
    const n = v.getUint16(start, little)
    return start + 2 + n * 12 + 4 > b.length ? null : { start, n }
  }
  const main = list(v.getUint32(at + 4, little))
  if (!main) return false
  for (let i = 0; i < main.n; i++) {
    const tag = main.start + 2 + i * 12
    if (v.getUint16(tag, little) !== 0x8825) continue
    const gps = list(v.getUint32(tag + 8, little))
    if (!gps) return false
    for (let k = 0; k < gps.n; k++) {
      const e = gps.start + 2 + k * 12
      const size = ([0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8][v.getUint16(e + 2, little)] ?? 1) * v.getUint32(e + 4, little)
      const off = at + v.getUint32(e + 8, little)
      if (size > 4) b.fill(0, Math.min(off, b.length), Math.min(off + size, b.length))
    }
    b.fill(0, gps.start, gps.start + 2 + gps.n * 12 + 4)
  }
  return true
}

/** A JPEG or HEIC photo, changed in place. */
export function dropPhotoPlace(b: Uint8Array): Uint8Array | null {
  const jpeg = b[0] === 0xff && b[1] === 0xd8
  const heic = text(b.subarray(4, 8)) === 'ftyp'
  if (!jpeg && !heic) return null
  const s = text(b)
  let blocks = 0
  // a JPEG names its EXIF block, and an HDR JPEG holds a second picture with its own
  for (let i = s.indexOf('Exif\0\0'); i >= 0; i = s.indexOf('Exif\0\0', i + 6)) {
    if (!blankTiff(b, i + 6)) return null
    blocks++
  }
  if (heic) {
    // HEIC may leave the name out: look for the start of the block itself (it always lists its tags right after)
    for (const start of ['MM\0*\0\0\0\x08', 'II*\0\x08\0\0\0'])
      for (let i = s.indexOf(start); i >= 0; i = s.indexOf(start, i + 8)) if (blankTiff(b, i)) blocks++
    if (!blocks && s.slice(0, 65536).includes('Exif')) return null
  }
  for (const m of s.matchAll(/exif:GPS\w+(?:\s*=\s*["']|>)([^"'<]*)/g)) {
    const from = m.index + m[0].length - m[1].length
    for (let i = from; i < from + m[1].length; i++) if (b[i] >= 48 && b[i] <= 57) b[i] = 48
  }
  return b
}

/** An MP4 or MOV video. Only its index (the "moov" part) is read, so a 50 MB video does not fill the phone's memory. */
export async function dropVideoPlace(file: Blob): Promise<Blob | null> {
  for (let at = 0; at + 8 <= file.size; ) {
    const head = new DataView(await file.slice(at, at + 16).arrayBuffer())
    let size = head.getUint32(0)
    if (size === 1 && head.byteLength >= 16) size = Number(head.getBigUint64(8))
    if (size === 0) size = file.size - at
    if (size < 8 || at + size > file.size) return null
    if (head.getUint32(4) === 0x6d6f6f76) {
      const b = new Uint8Array(await file.slice(at, at + size).arrayBuffer())
      const s = text(b)
      // "+23.8103+090.4125+012.000/" becomes "+00.0000+000.0000+000.000/"
      for (const m of s.matchAll(/[+-]\d{2,6}(?:\.\d+)?[+-]\d{3,7}(?:\.\d+)?(?:[+-]\d+(?:\.\d+)?)?\//g))
        for (let i = m.index; i < m.index + m[0].length; i++) if (b[i] >= 48 && b[i] <= 57) b[i] = 48
      for (let i = s.indexOf('loci'); i >= 0; i = s.indexOf('loci', i + 4)) b.fill(0, i + 4, Math.min(b.length, i - 4 + new DataView(b.buffer).getUint32(Math.max(0, i - 4)))) // 3GP's own kind
      return new Blob([file.slice(0, at), b, file.slice(at + size)], { type: file.type })
    }
    at += size
  }
  return null
}
