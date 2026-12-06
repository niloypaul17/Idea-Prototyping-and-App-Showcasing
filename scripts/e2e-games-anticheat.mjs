// End-to-end test of the games anti-cheat (owner, 6 Dec) against the real `games` function + database.
// Plays TODAY's real puzzles as the demo user Sadia (the plays stay, like a real demo play), so it needs
// a day on which Sadia has not played yet; otherwise it says so and stops.
//   Safe or Not?  the cards come without answers; no score without answering round by round; a revealed
//                 answer can't change; practice can't ask for today's puzzle; the saved answers are scored
//   How Far?      a guess list sent in one go is refused; round by round is scored
//   Handshake     no start = refused; sent before the song could end = refused; robot-even taps = refused
//   Watch list    a main admin can read it; a member gets nothing
// Run: node scripts/e2e-games-anticheat.mjs
import { loadEnv, demoUser } from './lib/env.mjs'
import { GAMES } from '../supabase/functions/_shared/games/index.ts'
import { dailySeed, dhakaDay } from '../supabase/functions/_shared/games/core.ts'
import { BEST, playLikeTheApp } from './lib/game-answers.mjs'

const env = loadEnv()
const log = (step, detail = '') => console.log(`✔ ${step}${detail ? `: ${detail}` : ''}`)
const fail = (msg) => {
  console.error(`✘ ${msg}`)
  process.exitCode = 1
  throw new Error(msg)
}
const refused = (r, what, status) => {
  const got = r.error?.context?.status
  if (!r.error || (status && got !== status)) fail(`${what} should be refused${status ? ` with ${status}` : ''} (got ${got ?? 'success'})`)
  log(`${what}: refused`, String(got))
}

const sadia = await demoUser(env, { email: 'sadia.demo@haatmilao.test', name: 'Sadia Islam' })
const call = (body) => sadia.client.functions.invoke('games', { body })
const day = dhakaDay()
const puzzleOf = (id) => GAMES[id].make(dailySeed(id, day))

const { data: summary } = await sadia.client.rpc('my_game_summary')
const played = new Set((summary?.plays_today ?? []).map((p) => p.game))
for (const id of ['safe-or-not', 'how-far', 'handshake-beat'])
  if (played.has(id)) {
    console.log(`Sadia already played ${id} today; run this again tomorrow.`)
    process.exit(0)
  }

// --- Safe or Not? ---
const cards = await call({ op: 'puzzle', game: 'safe-or-not' })
if (cards.error) fail(`puzzle: ${cards.error.message}`)
const text = JSON.stringify(cards.data.puzzle)
if (text.includes('"safe"') || text.includes('"tip"')) fail('the cards must come without answers')
if (cards.data.puzzle.cards.length !== 5) fail('5 cards expected')
log('Safe or Not?: cards come without answers or tips')

refused(await call({ game: 'safe-or-not', answer: [true, true, true, true, true] }), 'Safe or Not? sent in one go', 400)

const safe = puzzleOf('safe-or-not')
const picks = safe.cards.map((c, i) => (i === 0 ? !c.safe : c.safe)) // one wrong on purpose
const first = await call({ op: 'reveal', game: 'safe-or-not', index: 0, answer: picks[0] })
if (first.error || first.data.reveal.safe !== safe.cards[0].safe) fail('reveal should give the right answer')
log('Safe or Not?: reveal gives the answer after the pick is saved')
refused(await call({ op: 'reveal', game: 'safe-or-not', index: 0, answer: !picks[0] }), 'changing a revealed answer', 409)
refused(await call({ op: 'reveal', game: 'safe-or-not', index: 3, answer: true }), 'skipping ahead', 409)
refused(
  await call({ op: 'reveal', game: 'safe-or-not', index: 0, answer: true, seed: dailySeed('safe-or-not', day) }),
  "practice reveal of today's puzzle",
  400,
)
const practice = await call({ op: 'puzzle', game: 'safe-or-not', practice: true })
if (practice.error || typeof practice.data.seed !== 'number') fail('practice puzzle should come with a seed')
log('Safe or Not?: practice puzzle has its own seed')

for (let i = 1; i < 5; i++) {
  const r = await call({ op: 'reveal', game: 'safe-or-not', index: i, answer: picks[i] })
  if (r.error) fail(`reveal ${i}: ${r.error.message}`)
}
// what is sent now does not matter: the saved picks are scored (4 of 5 right)
const sent = await call({ game: 'safe-or-not', answer: [true, true, true, true, true] })
if (sent.error) fail(`Safe or Not? submit: ${sent.error.message}`)
if (sent.data.result.score !== 8) fail(`the saved picks (4 of 5) should be scored, got ${sent.data.result.score}`)
log('Safe or Not?: the saved round-by-round picks are scored', sent.data.result.detail)

// --- How Far? ---
const far = puzzleOf('how-far')
refused(await call({ game: 'how-far', answer: BEST['how-far'](far) }), 'How Far? sent in one go', 400)
const farPlay = await playLikeTheApp(sadia.client, 'how-far', far, BEST['how-far'](far))
if (farPlay.error) fail(`How Far? round by round: ${farPlay.error.message}`)
log('How Far?: round by round is scored', farPlay.data.result.detail)

// --- Handshake Beat ---
const beat = puzzleOf('handshake-beat')
const human = BEST['handshake-beat'](beat)
refused(await call({ game: 'handshake-beat', answer: human }), 'Handshake Beat without a start', 400)
const started = await call({ op: 'start', game: 'handshake-beat' })
if (started.error) fail(`start: ${started.error.message}`)
refused(await call({ game: 'handshake-beat', answer: human }), 'Handshake Beat sent before the song could end', 400)
console.log(`  (waiting ${Math.round(beat.endMs / 1000)} s, as long as the song)`)
await new Promise((done) => setTimeout(done, beat.endMs + 200))
refused(await call({ game: 'handshake-beat', answer: beat.beats.map((b) => b + 7) }), 'robot-even taps', 400)
const beatPlay = await call({ game: 'handshake-beat', answer: human })
if (beatPlay.error) fail(`Handshake Beat after the song: ${beatPlay.error.message}`)
log('Handshake Beat: a real-time human play is scored', beatPlay.data.result.detail)

// --- watch list ---
const member = await sadia.client.rpc('game_watch_list')
if (member.error || member.data.length !== 0) fail('a member should get an empty watch list')
log('watch list: empty for a member')
const adminOne = await demoUser(env, { email: 'admin.one@haatmilao.test', name: 'Haatmilao Admin' })
const adminList = await adminOne.client.rpc('game_watch_list')
if (adminList.error) fail(`watch list for admin: ${adminList.error.message}`)
log('watch list: readable by a main admin', `${adminList.data.length} people`)

console.log('\nAll anti-cheat checks passed.')
