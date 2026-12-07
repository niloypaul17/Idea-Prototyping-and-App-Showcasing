import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  applyMention,
  findMentions,
  handlesFor,
  mentionQuery,
  readAiMessage,
  splitMentions,
  suggestMentions,
} from '../src/lib/tourChat.ts'

const people = [
  { id: 'a', name: 'Mitu Rahman' },
  { id: 'b', name: 'Rafi Hasan' },
  { id: 'c', name: 'Rafi Ahmed' },
  { id: 'd', name: 'Sadia' },
]

test('handles: first name, made unique when two people share it', () => {
  const h = handlesFor(people)
  assert.equal(h.get('a'), 'mitu')
  assert.equal(h.get('d'), 'sadia')
  assert.equal(h.get('b'), 'rafihasan')
  assert.equal(h.get('c'), 'rafiahmed')
})

test('mentionQuery: the word being typed after @, at the cursor', () => {
  assert.equal(mentionQuery('hi @mi', 6), 'mi')
  assert.equal(mentionQuery('@', 1), '')
  assert.equal(mentionQuery('hi mi', 5), null)
  assert.equal(mentionQuery('mail@x', 6), null) // an email is not a mention
  assert.equal(mentionQuery('@mitu hello', 11), null) // cursor is past it
})

test('suggestMentions: people, @everyone and @haatmilaoai, filtered by what is typed', () => {
  const all = suggestMentions('', people, 'a')
  assert.ok(all.some((s) => s.handle === 'everyone'))
  assert.ok(all.some((s) => s.handle === 'haatmilaoai'))
  assert.ok(!all.some((s) => s.id === 'a'), 'not myself')
  const r = suggestMentions('ra', people, 'a')
  assert.deepEqual(
    r.map((s) => s.handle),
    ['rafihasan', 'rafiahmed'],
  )
  assert.deepEqual(suggestMentions('haat', people, 'a').map((s) => s.handle), ['haatmilaoai'])
})

test('applyMention puts the handle in place of the typed part', () => {
  assert.deepEqual(applyMention('hi @mi there', 6, 'mitu'), { text: 'hi @mitu  there', caret: 9 })
  assert.deepEqual(applyMention('@', 1, 'everyone'), { text: '@everyone ', caret: 10 })
})

test('findMentions: ids, @everyone and @haatmilaoai, case does not matter', () => {
  const h = handlesFor(people)
  const r = findMentions('@Mitu and @rafihasan, also @everyone. @HaatmilaoAI help', h)
  assert.deepEqual(r.ids.sort(), ['a', 'b'])
  assert.equal(r.all, true)
  assert.equal(r.ai, true)
  const none = findMentions('email me at x@mitu.com', h)
  assert.deepEqual(none.ids, [])
  assert.equal(none.all, false)
})

test('splitMentions marks mention words for highlighting', () => {
  const h = handlesFor(people)
  assert.deepEqual(splitMentions('hey @mitu, see @nobody', h), [
    { text: 'hey ', mention: false },
    { text: '@mitu', mention: true },
    { text: ', see @nobody', mention: false },
  ])
})

test('readAiMessage takes out the [[show:tab]] button', () => {
  assert.deepEqual(readAiMessage('Here is the map. [[show:map]]'), { text: 'Here is the map.', show: 'map' })
  assert.deepEqual(readAiMessage('No button'), { text: 'No button', show: null })
  assert.deepEqual(readAiMessage('Bad [[show:admin]]'), { text: 'Bad', show: null })
})

// ---------- Messenger-style chat (7 Dec) ----------
import { CHAT_BACKGROUNDS, bubbleGroup, quoteOf } from '../src/lib/tourChat.ts'

test('quoteOf: one line, trimmed, cut with an ellipsis', () => {
  assert.equal(quoteOf('  hello\n there  '), 'hello there')
  assert.equal(quoteOf('a'.repeat(100), 10), 'aaaaaaaaa…')
  assert.equal(quoteOf(''), '')
})

test('backgrounds: same ids as the database allows', () => {
  assert.deepEqual(
    CHAT_BACKGROUNDS.map((b) => b.id),
    ['plain', 'mint', 'dusk', 'sand', 'sky', 'rose', 'night', 'dots'],
  )
})

test('bubbleGroup: same author within 5 minutes sticks together', () => {
  const at = (min: number) => new Date(Date.UTC(2026, 11, 7, 10, min)).toISOString()
  const a1 = { author_id: 'a', created_at: at(0) }
  const a2 = { author_id: 'a', created_at: at(2) }
  const a3 = { author_id: 'a', created_at: at(3) }
  const b1 = { author_id: 'b', created_at: at(4) }
  const a4 = { author_id: 'a', created_at: at(30) }
  assert.equal(bubbleGroup(undefined, a1, a2), 'first')
  assert.equal(bubbleGroup(a1, a2, a3), 'middle')
  assert.equal(bubbleGroup(a2, a3, b1), 'last')
  assert.equal(bubbleGroup(a3, b1, undefined), 'single')
  assert.equal(bubbleGroup(a3, a4, undefined), 'single') // 27 minutes later: a new group
})
