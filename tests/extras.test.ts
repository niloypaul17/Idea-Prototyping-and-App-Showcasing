import { test } from 'node:test'
import assert from 'node:assert/strict'
import { textParts, clampOverlay, hasExtras } from '../src/lib/extras.ts'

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
