import test from 'node:test'
import assert from 'node:assert/strict'
import { PAPERS, inkOn, onPaper, paperOf } from '../src/lib/papers.ts'

test('a background is only for a few words with nothing else in the post', () => {
  assert.equal(onPaper('rain', 'Hello', []), true)
  assert.equal(onPaper('#0b6f65', 'Hello', []), true)
  assert.equal(onPaper('photo', 'Hello', [{ kind: 'photo' }]), true)
  for (const [id, text, files] of [[undefined, 'Hello', []], ['rain', ' ', []], ['rain', 'a'.repeat(281), []], ['rain', 'a\n'.repeat(11), []], ['rain', 'Hello', [{ kind: 'photo' }]], ['photo', 'Hello', []], ['photo', 'Hello', [{ kind: 'video' }]], ['unknown', 'Hello', []]] as const)
    assert.equal(onPaper(id, text, [...files]), false, `${id} ${text.length} ${files.length}`)
})
test('words can be read on every background and every colour', () => {
  const light = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
  const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
  for (const p of PAPERS) assert.ok(contrast(p.colour, paperOf(p.id)!.letters) >= 4.5, p.id)
  for (let i = 0; i < 4096; i++) { const c = `#${[i >> 8, (i >> 4) & 15, i & 15].map((x) => x.toString(16).repeat(2)).join('')}`; assert.ok(contrast(c, paperOf(c)!.letters) >= 4.5, `${c} ${inkOn(c)}`) }
})
test('a drawing is well-formed and always the same', () => {
  for (const p of PAPERS) { const svg = paperOf(p.id)!.svg(1066.67); assert.equal(svg, paperOf(p.id)!.svg(1066.67)); assert.doesNotMatch(svg, /NaN|undefined/) }
  assert.equal(paperOf('"><script>'), null)
})
