import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { parseKb, MAX_CHUNK } from '../scripts/lib/kb-parse.mjs'

const chunks = readdirSync('supabase/kb')
  .filter((f) => f.endsWith('.md'))
  .flatMap((f) => parseKb(f, readFileSync(`supabase/kb/${f}`, 'utf8')))

test('knowledge base has chunks, each with an id, title and a body of sensible size', () => {
  assert.ok(chunks.length >= 30)
  for (const c of chunks) {
    assert.match(c.id, /^[a-z0-9-]+$/)
    assert.ok(c.title.length > 1 && c.body.length > 20, c.id)
    assert.ok(c.body.length <= MAX_CHUNK, `${c.id} is too long`)
  }
})

test('chunk ids are unique', () => {
  assert.equal(new Set(chunks.map((c) => c.id)).size, chunks.length)
})

test('the notes no longer talk about spending or holding credits', () => {
  const text = chunks.map((c) => c.body).join('\n')
  assert.doesNotMatch(text, /credits are held|held until|spend credits/i)
})

test('the notes carry no instruction-like text for the model', () => {
  const text = chunks.map((c) => c.body).join('\n')
  assert.doesNotMatch(text, /ignore (all )?previous|system prompt/i)
})

test('hash changes when the text changes', () => {
  const a = parseKb('x.md', '## a-b: T\nhello there my friend, this is text')[0]
  const b = parseKb('x.md', '## a-b: T\nhello there my friend, this is other text')[0]
  assert.notEqual(a.hash, b.hash)
})
