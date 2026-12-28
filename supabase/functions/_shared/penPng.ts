// What somebody drew on a story, as a small black and white PNG: the AI cannot read lines, only pictures, and a drawing can
// hold words. Black lines on white, 270 x 480 dots. No library: a PNG is a header, the packed dots and a checksum for each.
const W = 270, H = 480

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
  return n >>> 0
})
const crc = (b: Uint8Array) => {
  let c = 0xffffffff
  for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(name: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length), v = new DataView(out.buffer)
  v.setUint32(0, data.length)
  out.set(new TextEncoder().encode(name), 4)
  out.set(data, 8)
  v.setUint32(8 + data.length, crc(out.subarray(4, 8 + data.length)))
  return out
}

/** `lines`: "x y x y ..." from 0 to 1000 (penLine in src/lib/extras.ts) */
export function penDots(lines: { d: string; w: number }[]): Uint8Array {
  const dots = new Uint8Array(W * H).fill(255)
  for (const { d, w } of lines) {
    const n = d.split(' ').map(Number)
    const at = (i: number) => [(n[i] / 1000) * (W - 1), (n[i + 1] / 1000) * (H - 1)]
    for (let i = 0; i + 3 < n.length; i += 2) {
      const [x0, y0] = at(i), [x1, y1] = at(i + 2)
      const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)))
      for (let k = 0; k <= steps; k++) {
        const x = Math.round(x0 + ((x1 - x0) * k) / steps), y = Math.round(y0 + ((y1 - y0) * k) / steps)
        for (let dy = -w; dy <= w; dy++) for (let dx = -w; dx <= w; dx++) if (x + dx >= 0 && x + dx < W && y + dy >= 0 && y + dy < H) dots[(y + dy) * W + x + dx] = 0
      }
    }
  }
  return dots
}

export async function penPng(lines: { d: string; w: number }[]): Promise<Uint8Array> {
  const dots = penDots(lines), raw = new Uint8Array((W + 1) * H) // each row starts with 0: not filtered
  for (let y = 0; y < H; y++) raw.set(dots.subarray(y * W, (y + 1) * W), y * (W + 1) + 1)
  const packed = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer())
  const head = new Uint8Array(13), v = new DataView(head.buffer)
  v.setUint32(0, W)
  v.setUint32(4, H)
  head.set([8, 0, 0, 0, 0], 8) // 8 bits, grey
  const parts = [Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk('IHDR', head), chunk('IDAT', packed), chunk('IEND', new Uint8Array())]
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) (out.set(p, at), (at += p.length))
  return out
}
