import { test } from 'node:test'
import assert from 'node:assert/strict'
import { joinDate, splitDate } from '../src/lib/dateParts.ts'

test('a finished, real date is joined and padded', () => {
  assert.equal(joinDate('5', '1', '2027'), '2027-01-05')
  assert.equal(joinDate('29', '02', '2028'), '2028-02-29')
})

test('unfinished or impossible dates give nothing', () => {
  for (const [d, m, y] of [['29', '2', '2027'], ['31', '4', '2026'], ['1', '13', '2026'], ['0', '1', '2026'], ['1', '1', '202'], ['', '1', '2026']])
    assert.equal(joinDate(d, m, y), '')
})

test('splitting a saved value fills the boxes', () => {
  assert.deepEqual(splitDate('2026-12-05T10:30'), ['05', '12', '2026'])
  assert.deepEqual(splitDate(''), ['', '', ''])
})
