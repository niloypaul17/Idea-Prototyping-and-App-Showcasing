// "Download my data": which words of a chat message go into the PDF, and reading more than 1000 rows.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allRows, wordsOf } from '../src/lib/messageWords.ts'

test('written things are kept, silent ones are not', () => {
  assert.equal(wordsOf({ t: 'Meet at 6' }), 'Meet at 6')
  assert.equal(wordsOf({ t: '', n: 'plan.pdf' }), '(file: plan.pdf)')
  assert.equal(wordsOf({ t: 'Where?', poll: { o: ['Sylhet', 'Bandarban'] } }), 'Where? (choices: Sylhet, Bandarban)')
  assert.equal(wordsOf({ t: '', ed: { m: 'x', t: 'Meet at 7' } }), '(changed to) Meet at 7')
  assert.equal(wordsOf({ t: '', call: 'video' }), '(video call)')
  assert.equal(wordsOf({ t: '', vote: { p: 'x', i: 1 } }), '')
  assert.equal(wordsOf({ t: '', re: { m: 'x', k: '' } }), '')
})

test('all rows are read, 1000 at a time', async () => {
  const table = Array.from({ length: 2300 }, (_, i) => i)
  const got = await allRows<number>(async (a, b) => ({ data: table.slice(a, b + 1), error: null }))
  assert.deepEqual(got, table)
  await assert.rejects(allRows(async () => ({ data: null, error: new Error('offline') })), /offline/)
})
