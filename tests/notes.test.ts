import { test } from 'node:test'
import assert from 'node:assert/strict'
import { noteInBangla } from '../supabase/functions/_shared/notes.ts'

test('push messages in Bangla keep names, titles and comments as they are', () => {
  assert.equal(noteInBangla('Mitu Rahman and 3 others reacted to your post.'), 'Mitu Rahman এবং আরও ৩ জন আপনার পোস্টে রিঅ্যাক্ট করেছেন।')
  assert.equal(noteInBangla('Mitu Rahman reacted to your post.'), 'Mitu Rahman আপনার পোস্টে রিঅ্যাক্ট করেছেন।')
  assert.equal(noteInBangla('Tomorrow: Rooftop 7'), 'আগামীকাল: Rooftop 7')
  assert.equal(noteInBangla('Missed call'), 'মিসড কল')
  assert.equal(noteInBangla('Rafi Hasan: Carry a box'), 'Rafi Hasan: Carry a box')
})
