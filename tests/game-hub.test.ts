import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { changesOf, checkDownload, checkHtml, checkImage, lookOf, pageTheme, readableOn, rating, siteName, storagePath, trailerOk, withDraft, type GameDraft, type HubGame } from '../src/lib/gameHub.ts'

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

test('links: named after their site, only sites on the list', () => {
  assert.equal(siteName('https://me.itch.io/tiny'), 'itch.io')
  assert.equal(siteName('https://store.steampowered.com/app/1/x'), 'Steam')
  assert.equal(siteName('https://www.gog.com/en/game/x'), 'GOG')
  assert.equal(siteName('https://apps.microsoft.com/detail/x'), 'Microsoft Store')
  for (const bad of ['http://itch.io/x', 'https://bit.ly/x', 'https://itch.io.evil.com/x', 'https://evil.com/itch.io', 'https://itch.io@evil.com/', 'javascript:alert(1)', 'itch.io/x', ''])
    assert.equal(siteName(bad), null, bad)
})

test('the app and the database have the same list of sites', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20270105090000_game_drafts.sql', import.meta.url), 'utf8')
  const hosts = /\*\((itch[^)]*)\)\(\/\|\$\)/.exec(sql)![1].replaceAll('\\', '').split('|')
  for (const h of hosts) assert.ok(siteName(`https://${h}/x`), h)
  assert.equal(hosts.length, 15)
})

test('trailers: YouTube or Vimeo only', () => {
  assert.ok(trailerOk('https://www.youtube.com/watch?v=abcdefgh123') && trailerOk('https://youtu.be/abcdefgh123?t=5') && trailerOk('https://vimeo.com/123456789'))
  assert.ok(!trailerOk('https://evil.com/watch?v=abcdefgh123') && !trailerOk('https://www.youtube.com/@channel'))
})

test('looks: only the fixed choices', () => {
  assert.deepEqual(lookOf({ layout: 'poster', font: 'url(x)' as never }), { layout: 'poster', font: 'clean', button: 'solid', shots: 'grid' })
  assert.equal(lookOf(null).layout, 'classic')
})

test('a draft: what the page would be, and what changed', () => {
  const g = { title: 'Dash', version: '1.0', tags: ['a'], links: [], web_file: 'u/f/1.html', extra: { controls: 'Keys' }, scan_status: 'clean', plays: 4 } as unknown as HubGame
  const d = { data: { title: 'Dash', version: '1.1', tags: ['a'], links: ['https://itch.io/x'], web_file: 'u/f/2.html', extra: {} }, scan_status: 'none', scan_note: '' } as unknown as GameDraft
  assert.equal(withDraft(g, d).version, '1.1')
  assert.equal(withDraft(g, d).plays, 4)
  assert.deepEqual(changesOf(g, d.data).map((c) => [c.label, c.from, c.to, c.file]), [
    ['Version', '1.0', '1.1', false], ['Browser game', 'u/f/1.html', 'u/f/2.html', true], ['Links', '', 'https://itch.io/x', false], ['Controls', 'Keys', '', false],
  ])
})
