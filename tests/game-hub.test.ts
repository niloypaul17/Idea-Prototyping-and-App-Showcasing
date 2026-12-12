import test from 'node:test'
import assert from 'node:assert/strict'
import { checkDownload, checkHtml, checkImage, pageTheme, readableOn, rating, storagePath } from '../src/lib/gameHub.ts'

const file = (name: string, size: number, type = '') => ({ name, size, type }) as File

test('letters are readable on dark and light pages', () => {
  assert.equal(readableOn('#101820'), '#ffffff')
  assert.equal(readableOn('#fafaf7'), '#111111')
  assert.equal(readableOn('nonsense'), '#111111')
})

test('page theme only accepts hex colours', () => {
  assert.deepEqual(pageTheme({ bg: 'url(javascript:x)', accent: '#ff7a00' }).bg, '#fafaf7')
  assert.equal(pageTheme({ bg: '#000000', accent: '#ff7a00' }).fg, '#ffffff')
})

test('file checks: html, downloads and pictures', () => {
  assert.equal(checkHtml(file('game.html', 1000)).ok, true)
  assert.equal(checkHtml(file('game.exe', 1000)).ok, false)
  assert.equal(checkHtml(file('game.html', 7 * 1048576)).ok, false)
  assert.equal(checkDownload(file('a.zip', 1000)).ok, true)
  assert.equal(checkDownload(file('setup.exe', 1000)).ok, false)
  assert.equal(checkDownload(file('a.apk', 50 * 1048576)).ok, false)
  assert.equal(checkImage(file('a.png', 1000, 'image/png')).ok, true)
  assert.equal(checkImage(file('a.svg', 1000, 'image/svg+xml')).ok, false)
})

test('storage paths stay in my folder and have a safe name', () => {
  assert.equal(storagePath('u1', 'f1', 'my game (1).zip'), 'u1/f1/my_game__1_.zip')
})

test('rating average', () => {
  assert.equal(rating({ rating_sum: 0, rating_count: 0 }), null)
  assert.equal(rating({ rating_sum: 14, rating_count: 3 }), 4.7)
})
