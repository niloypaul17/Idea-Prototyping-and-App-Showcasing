// End-to-end test of the minigames against the real project (the `games` Edge Function + database):
// Rafi plays today's puzzle of each registered game with the best answer -> it is scored on the server,
// points are stored; a second play the same day is a repeat (nothing paid twice); a malformed answer and
// an unknown game are refused; the summary and the circle leaderboard show the points.
// Note: this uses TODAY's real puzzles for the demo user Rafi (the plays stay, like a real demo play).
// Run: node scripts/e2e-games.mjs
import { loadEnv, demoUser, must } from './lib/env.mjs'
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

const rafi = await demoUser(env, { email: 'rafi.demo@haatmilao.test', name: 'Rafi Hasan' })
const circleId = must(await rafi.client.rpc('join_circle', { p_code: 'AIUB26' }), 'circle')
const play = (game, answer) => rafi.client.functions.invoke('games', { body: { game, answer } })

const day = dhakaDay()
for (const [id, def] of Object.entries(GAMES)) {
  const puzzle = def.make(dailySeed(id, day))
  const best = BEST[id](puzzle)
  const first = await playLikeTheApp(rafi.client, id, puzzle, best)
  if (first.error) fail(`${id}: ${first.error.message}`)
  const r = first.data
  if (r.day !== day) fail(`${id}: server day ${r.day} is not ${day} (time zones?)`)
  if (!r.result.won) fail(`${id}: the best answer should win (${r.result.detail})`)
  log(`${id}: scored on the server`, `${r.result.score}/${r.result.max}, ${r.repeat ? 'already played today' : `+${r.points} points`}`)

  const again = await play(id, best)
  if (again.error || !again.data.repeat || again.data.points !== 0) fail(`${id}: a second play must be a repeat`)
  log(`${id}: second play is a repeat, nothing paid twice`)

  const bad = await play(id, 'not an answer')
  if (!bad.error) fail(`${id}: a malformed answer should be refused`)
  log(`${id}: malformed answer refused`)
}

const unknown = await play('chess', [])
if (!unknown.error) fail('an unknown game should be refused')
log('unknown game refused')

// an answer to another day's puzzle (started before midnight, sent after) is refused with 409, not stored
const stale = await rafi.client.functions.invoke('games', { body: { game: 'how-far', answer: [1, 2, 3, 4, 5], day: '2000-01-01' } })
if (stale.error?.context?.status !== 409) fail(`an answer for another day should get 409, got ${stale.error?.context?.status ?? 'success'}`)
log('answer for another day refused (409, new day)')

const odd = await rafi.client.functions.invoke('games', { body: { game: 'constructor', answer: [] } })
if (odd.error?.context?.status !== 400) fail(`game "constructor" should get 400, got ${odd.error?.context?.status}`)
log('odd game name refused (400)')

const summary = must(await rafi.client.rpc('my_game_summary'), 'summary')
if (summary.plays_today.length < Object.keys(GAMES).length) fail('summary should list today\'s plays')
log('summary', `streak ${summary.streak}, ${summary.points_today} points today`)

const board = must(await rafi.client.rpc('game_leaderboard', { p_circle: circleId }), 'leaderboard')
if (!board.some((row) => row.user_id === rafi.id)) fail('Rafi should be on the leaderboard')
log('leaderboard', board.map((b) => `${b.place}. ${b.first_name} ${b.points}`).join(', '))
