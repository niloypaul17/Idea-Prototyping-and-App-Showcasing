import test from 'node:test'
import assert from 'node:assert/strict'
import { isBannedItem, itemProblem, MAX_ITEM_VALUE } from '../src/lib/relayItem.ts'

test('banned things are refused, in English and Bangla', () => {
  for (const t of ['my phone charger and phone', 'a laptop bag', 'some cash for rent', 'ওষুধ', 'পাসপোর্ট কপি', 'medicine for mum'])
    assert.equal(isBannedItem(t), true, t)
})

test('ordinary small items pass', () => {
  for (const t of ['a book and a notebook', 'lunch box', 'a printed poster', 'ক্যালকুলেটর'])
    assert.equal(isBannedItem(t), false, t)
})

test('a word inside another word is not banned', () => {
  assert.equal(isBannedItem('a string of lights'), false) // contains "ring"
  assert.equal(isBannedItem('a discard pile'), false) // contains "card"
})

test('itemProblem: description and value limits', () => {
  assert.match(itemProblem('', 100), /Describe/)
  assert.match(itemProblem('a book', null), /up to/)
  assert.match(itemProblem('a book', MAX_ITEM_VALUE + 1), /up to/)
  assert.match(itemProblem('cash envelope', 100), /does not carry/)
  assert.equal(itemProblem('a book', 300), '')
})
