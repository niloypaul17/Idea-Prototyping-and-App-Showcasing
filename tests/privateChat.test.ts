// The chat's own rules: hidden control messages (reactions, edits, votes, moves), the two games, the recovery code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { foldControls, readPayload } from '../src/lib/tourChat.ts'
import { playGame } from '../src/lib/chatGames.ts'
import { cleanCode, makeBackup, newCode, openBackup } from '../src/lib/recovery.ts'

const m = (id: string, author_id: string | null, p: object) => ({ id, author_id, p: readPayload({ t: '', ...p }) })

test('reactions: the last one of each person counts, an empty one takes it back', () => {
  const c = foldControls([m('1', 'a', { t: 'hi' }), m('2', 'b', { re: { m: '1', k: 'love' } }), m('3', 'a', { re: { m: '1', k: 'haha' } }), m('4', 'b', { re: { m: '1', k: 'angry' } }), m('5', 'a', { re: { m: '1', k: '' } })])
  assert.deepEqual({ ...c.reactions['1'] }, { b: 'angry' })
})

test('edits: only the author changes a message, and the last edit wins', () => {
  const c = foldControls([m('1', 'a', { t: 'hi' }), m('2', 'b', { ed: { m: '1', t: 'hacked' } }), m('3', 'a', { ed: { m: '1', t: 'hello' } }), m('4', 'a', { ed: { m: '1', t: 'hello!' } }), m('5', 'b', { ed: { m: 'gone', t: 'x' } })])
  assert.deepEqual({ ...c.edits }, { '1': 'hello!' })
})

test('votes and moves are collected', () => {
  const c = foldControls([m('1', 'a', { t: 'q', poll: { o: ['x', 'y'] } }), m('2', 'b', { vote: { p: '1', i: 1 } }), m('3', 'a', { game: 'three' }), m('4', 'a', { mv: { m: '3', c: 4 } })])
  assert.deepEqual({ ...c.votes['1'] }, { b: 1 })
  assert.deepEqual(c.moves['3'], [{ by: 'a', c: 4 }])
})

test('nothing from another phone is trusted', () => {
  assert.equal(readPayload({ t: '', re: { m: '1', k: '<img>' } })?.re, undefined)
  assert.equal(readPayload({ t: '', game: 'chess' })?.game, undefined)
  assert.equal(readPayload({ t: '', mv: { m: '1', c: 1.5 } })?.mv, undefined)
  assert.equal(readPayload({ t: '', mv: { m: '1', c: 99 } })?.mv, undefined)
  assert.equal(readPayload({ t: '', ed: { m: '1', t: 'x'.repeat(5000) } })?.ed?.t.length, 1500)
  assert.equal(readPayload({ t: 'x', fw: true })?.fw, true)
  const c = foldControls([m('1', 'a', { t: 'hi' }), m('2', 'b', { re: { m: '__proto__', k: 'love' } })])
  assert.equal(({} as Record<string, unknown>).b, undefined)
  assert.equal(Object.keys(c.reactions).length, 1)
})

test('three in a row: turns, taken squares, a win ends it', () => {
  const g = playGame('three', 'a', [
    { by: 'b', c: 0 }, // the starter goes first
    { by: 'a', c: 0 }, { by: 'a', c: 1 }, // twice in a row
    { by: 'b', c: 0 }, // taken
    { by: 'b', c: 4 }, { by: 'c', c: 2 }, // a third person
    { by: 'a', c: 1 }, { by: 'b', c: 5 }, { by: 'a', c: 2 }, { by: 'b', c: 3 },
  ])
  assert.equal(g.winner, 'a')
  assert.deepEqual([...g.line].sort(), [0, 1, 2])
  assert.deepEqual(g.players, ['a', 'b'])
  assert.equal(g.cells[3], null) // after the end nothing counts
  const draw = playGame('three', 'a', [0, 1, 2, 4, 3, 5, 7, 6, 8].map((c, i) => ({ by: i % 2 ? 'b' : 'a', c })))
  assert.ok(draw.over && !draw.winner)
})

test('four in a row: pieces fall, a full column is refused, diagonals win', () => {
  const g = playGame('four', 'a', [0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3].map((c, i) => ({ by: i % 2 ? 'b' : 'a', c })))
  assert.equal(g.winner, 'a')
  assert.equal(g.line.length, 4)
  assert.equal(g.cells[5 * 7], 'a') // bottom left
  const full = playGame('four', 'a', [0, 0, 0, 0, 0, 0, 0].map((c, i) => ({ by: i % 2 ? 'b' : 'a', c })))
  assert.equal(full.cells.filter(Boolean).length, 6)
  assert.equal(full.turn, 'a') // the seventh did not count
  assert.equal(playGame('four', 'a', [{ by: 'a', c: 7 }, { by: 'a', c: -1 }]).turn, 'a')
})

test('recovery code: typed carelessly it still opens, a wrong one does not', async () => {
  const code = newCode()
  assert.match(code, /^([0-9A-HJKMNP-TV-Z]{4}-){5}[0-9A-HJKMNP-TV-Z]{4}$/)
  assert.notEqual(code, newCode())
  assert.equal(cleanCode(' oOiL-abcd efgh jkmn pqrs tvwx '), '0011ABCDEFGHJKMNPQRSTVWX')
  assert.equal(cleanCode('ABC'), '')
  assert.equal(cleanCode('U'.repeat(24)), '')
  const b = await makeBackup(code)
  assert.match(b.publicKey, /^[A-Za-z0-9+/]{86}[A-Za-z0-9+/=]{2}$/) // what the database accepts
  assert.ok(b.locked.length >= 100 && b.locked.length <= 600 && b.salt.length >= 20)
  assert.ok(await openBackup(code.toLowerCase().replace(/-/g, ' '), b.salt, b.locked))
  assert.equal(await openBackup(newCode(), b.salt, b.locked), null)
  assert.equal(await openBackup('nonsense', b.salt, b.locked), null)
})
