// games: scores one daily minigame play and pays its points, streak, badges and credit.
//
// Why on the server: if the app sent a score, anyone could send any score and take the leaderboard and
// the streak credit. The app sends only the ANSWER (moves, picks, taps). This function rebuilds today's
// puzzle from the same shared code (../_shared/games/, unit-tested), scores the answer itself, and
// stores it with record_game_play (service role only; one scored play per game per Dhaka day).
//
// Anti-cheat (owner, 6 Dec; table game_progress, migration 20261209090000_games_anticheat.sql):
//   - Safe or Not?: the app never gets the answers. It asks for the cards ('puzzle') and for one answer at
//     a time ('reveal'); its pick is saved first and can't change after. The score uses the saved picks.
//   - How Far?: each guess is saved ('reveal') before its distance shows; the score uses the saved guesses.
//   - Handshake Beat: 'start' notes the time; a play sent back sooner than the song lasts, or with taps too
//     even to be a person, is refused.
//
// POST { op: 'puzzle', game: 'safe-or-not', practice? }      -> { day, seed, puzzle }  (no answers)
// POST { op: 'reveal', game, index, answer, day?, seed? }    -> { reveal }             (seed = practice)
// POST { op: 'start', game: 'handshake-beat', day? }         -> { ok }
// POST { game, answer, day? }                                -> { day, result, repeat, points, streak, new_badges, credit }

import { createClient } from 'npm:@supabase/supabase-js@2'
import { dailySeed, dhakaDay, lockAnswer, playPoints, practiceSeedOk, type GameId } from '../_shared/games/core.ts'
import { GAMES } from '../_shared/games/index.ts'
import { publicSafe, type SafePuzzle } from '../_shared/games/safe-or-not.ts'
import { MAX_GUESS_KM, type HowFarPuzzle } from '../_shared/games/how-far.ts'
import { realTimeOk, type BeatPuzzle } from '../_shared/games/handshake-beat.ts'
import { APP_ORIGIN, withCors } from '../_shared/cors.ts'

const cors = {
  'Access-Control-Allow-Origin': APP_ORIGIN,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const MAX_BODY = 20_000 // bytes: the longest answer (Handshake Beat taps) is far smaller
const PER_HOUR = 400 // all requests: a play of Safe or Not? is 7 (cards, 5 reveals, send)
const calls = new Map<string, number[]>() // soft limit per running copy of this function
const ROUNDS: Partial<Record<GameId, number>> = { 'safe-or-not': 5, 'how-far': 5 } // answered round by round

// one round's answer has the right shape
const oneAnswerOk = (game: GameId, a: unknown) =>
  game === 'safe-or-not' ? typeof a === 'boolean' : typeof a === 'number' && Number.isFinite(a) && a >= 0 && a <= MAX_GUESS_KM

// what is shown after a round
function revealOf(game: GameId, puzzle: unknown, i: number) {
  if (game === 'safe-or-not') {
    const c = (puzzle as SafePuzzle).cards[i]
    return { safe: c.safe, tip: c.tip }
  }
  return { km: (puzzle as HowFarPuzzle).rounds[i].km }
}

// withCors: browsers may call this only from the app itself (../_shared/cors.ts)
Deno.serve(withCors(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)

  const user = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const { data: auth } = await user.auth.getUser()
  if (!auth.user) return json({ error: 'Please sign in first' }, 401)
  const me = auth.user.id

  const now = Date.now()
  const recent = (calls.get(me) ?? []).filter((t) => now - t < 3600_000)
  if (recent.length >= PER_HOUR) return json({ error: 'Too many plays this hour. Try again later.' }, 429)
  calls.set(me, [...recent, now])

  const text = await req.text()
  if (text.length > MAX_BODY) return json({ error: 'Answer too long' }, 400)
  let body: { op?: string; game?: string; answer?: unknown; day?: string; index?: unknown; seed?: unknown; practice?: unknown }
  try {
    body = JSON.parse(text)
  } catch {
    return json({ error: 'Bad request' }, 400)
  }
  if (!body || typeof body !== 'object' || typeof body.game !== 'string' || !Object.hasOwn(GAMES, body.game))
    return json({ error: 'Unknown game' }, 400)
  const def = GAMES[body.game as GameId]
  const op = body.op ?? 'submit'

  // The app says which day's puzzle it showed: if midnight passed while playing, refuse (nothing stored)
  // so the new day's play is not used up.
  const day = dhakaDay()
  if (body.day !== undefined && body.day !== day)
    return json({ error: "A new day has started. Reload for today's puzzle.", day }, 409)
  const daily = def.make(dailySeed(def.id, day))

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const where = { user_id: me, game: def.id, day }
  const scored = async () =>
    Boolean((await admin.from('game_plays').select('id').match(where).maybeSingle()).data)
  const progress = async () =>
    (await admin.from('game_progress').select('answers, started_at').match(where).maybeSingle()).data as
      | { answers: unknown[]; started_at: string | null }
      | null

  // --- the cards of Safe or Not?, without answers (practice: a random puzzle, never today's) ---
  if (op === 'puzzle') {
    if (def.id !== 'safe-or-not') return json({ error: 'Bad request' }, 400)
    if (body.practice === true) {
      let seed = 0
      do seed = crypto.getRandomValues(new Uint32Array(1))[0]
      while (!practiceSeedOk(def.id, seed, day))
      return json({ day, seed, puzzle: publicSafe(def.make(seed) as SafePuzzle) })
    }
    return json({ day, seed: null, puzzle: publicSafe(daily as SafePuzzle) })
  }

  // --- one round's answer: save it (today's play), then show the right answer ---
  if (op === 'reveal') {
    const rounds = ROUNDS[def.id]
    const i = body.index
    if (!rounds || !Number.isInteger(i) || (i as number) < 0 || (i as number) >= rounds || !oneAnswerOk(def.id, body.answer))
      return json({ error: 'Bad request' }, 400)
    const index = i as number
    if (body.seed !== undefined && body.seed !== null) {
      // practice: nothing stored; never today's puzzle
      if (typeof body.seed !== 'number' || !practiceSeedOk(def.id, body.seed, day)) return json({ error: 'Bad request' }, 400)
      return json({ reveal: revealOf(def.id, def.make(body.seed), index) })
    }
    if (!(await scored())) {
      const saved = (await progress())?.answers ?? []
      const next = lockAnswer(saved, index, body.answer)
      if (!next) return json({ error: 'That round is already answered.' }, 409)
      const { error } = await admin.from('game_progress').upsert({ ...where, answers: next })
      if (error) {
        console.error('games: save progress failed:', error.message)
        return json({ error: 'Could not save your answer. Try again.' }, 500)
      }
    }
    return json({ reveal: revealOf(def.id, daily, index) })
  }

  // --- Handshake Beat: note when today's scored play starts ---
  if (op === 'start') {
    if (def.id !== 'handshake-beat') return json({ error: 'Bad request' }, 400)
    if (!(await scored())) {
      const { error } = await admin.from('game_progress').upsert({ ...where, started_at: new Date().toISOString() })
      if (error) return json({ error: 'Could not start. Try again.' }, 500)
    }
    return json({ ok: true })
  }

  if (op !== 'submit') return json({ error: 'Bad request' }, 400)

  // --- the finished play ---
  let sent: unknown = body.answer
  if (!(await scored())) {
    const prog = await progress()
    if (ROUNDS[def.id]) {
      // the saved round-by-round answers count, not what is sent now
      if (!prog || prog.answers.length !== ROUNDS[def.id]) return json({ error: 'Answer each round first.' }, 400)
      sent = prog.answers
    }
    if (def.id === 'handshake-beat') {
      const started = prog?.started_at ? Date.parse(prog.started_at) : NaN
      if (!realTimeOk(daily as BeatPuzzle, now - started))
        return json({ error: 'That play did not take as long as the song. Start again.' }, 400)
    }
  }
  const answer = def.check(daily, sent)
  if (answer === null) return json({ error: 'That answer does not fit today\'s puzzle' }, 400)
  const result = def.score(daily, answer)
  const points = playPoints(result)

  const { data, error } = await admin.rpc('record_game_play', {
    p_user: me,
    p_game: def.id,
    p_day: day,
    p_score: Math.round(result.score),
    p_max: result.max,
    p_won: result.won,
    p_points: points,
    p_answer: sent ?? [],
  })
  if (error) {
    console.error('games: record_game_play failed:', error.message)
    return json({ error: 'Could not save your play. Try again.' }, 500)
  }
  return json({ day, result, ...data })
}))
