// Database sentences: the app's words, and names or numbers found again inside a sentence.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import bn from '../src/lib/bn.ts'
import { appWords, dbText, matchTemplate, noteText } from '../src/lib/dbText.ts'

test('circle is community and tour is event', () => {
  assert.equal(appWords('Only the tour admin can delete the tour'), 'Only the event admin can delete the event')
  assert.equal(dbText('Circle not found'), 'Community not found')
  assert.equal(dbText('You have 2 credits and this needs 3. Help someone to earn more.'), 'You have 2 credits and this needs 3. Help someone to earn more.')
})

test('templates: names and numbers are taken out', () => {
  assert.deepEqual(matchTemplate('Mitu Rahman wants to join Tea tour.', ['{name} wants to join {title}.']), ['{name} wants to join {title}.', { name: 'Mitu Rahman', title: 'Tea tour' }])
  assert.equal(matchTemplate('You need many credits for this.', ['You need {n} credits for this.']), null)
  assert.equal(noteText('Cancelled: Tea tour'), 'Cancelled: Tea tour') // a name is never changed
})

test('every sentence the database can show has Bangla', () => {
  const dir = new URL('../supabase/migrations/', import.meta.url)
  const all = new Set<string>()
  for (const f of readdirSync(dir)) for (const m of readFileSync(new URL(f, dir), 'utf8').matchAll(/raise exception\s+'((?:[^']|'')+)'/g)) all.add(m[1].replaceAll("''", "'"))
  const skip = /check this migration|^approve or reject$|%/ // for developers, or a template (dbText.ts)
  const missing = [...all].filter((s) => !skip.test(s) && !(appWords(s) in bn))
  assert.deepEqual(missing, [])
})
