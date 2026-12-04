// games: scores one daily minigame play and pays its points, streak, badges and credit.
//
// Why on the server: if the app sent a score, anyone could send any score and take the leaderboard and
// the streak credit. The app sends only the ANSWER (moves, picks, taps). This function rebuilds today's
// puzzle from the same shared code (../_shared/games/, unit-tested), scores the answer itself, and
// stores it with record_game_play (service role only; one scored play per game per Dhaka day).
//
// POST { game, answer } -> { day, result: {score, max, won, detail}, repeat, points, streak, new_badges, credit }

import { createClient } from 'npm:@supabase/supabase-js@2'
import { dailySeed, dhakaDay, playPoints, type GameId } from '../_shared/games/core.ts'
import { GAMES } from '../_shared/games/index.ts'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const MAX_BODY = 20_000 // bytes: the longest answer (Handshake Beat taps) is far smaller
const PER_HOUR = 60
const calls = new Map<string, number[]>() // soft limit per running copy of this function

Deno.serve(async (req) => {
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
  let body: { game?: string; answer?: unknown; day?: string }
  try {
    body = JSON.parse(text)
  } catch {
    return json({ error: 'Bad request' }, 400)
  }
  if (!body || typeof body !== 'object' || typeof body.game !== 'string' || !Object.hasOwn(GAMES, body.game))
    return json({ error: 'Unknown game' }, 400)
  const def = GAMES[body.game as GameId]

  // today's puzzle, rebuilt here; the answer must fit it. The app says which day's puzzle it showed: if
  // midnight passed while playing, refuse (nothing stored) so the new day's play is not used up.
  const day = dhakaDay()
  if (body.day !== undefined && body.day !== day)
    return json({ error: "A new day has started. Reload for today's puzzle.", day }, 409)
  const puzzle = def.make(dailySeed(def.id, day))
  const answer = def.check(puzzle, body.answer)
  if (answer === null) return json({ error: 'That answer does not fit today\'s puzzle' }, 400)
  const result = def.score(puzzle, answer)
  const points = playPoints(result)

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data, error } = await admin.rpc('record_game_play', {
    p_user: me,
    p_game: def.id,
    p_day: day,
    p_score: Math.round(result.score),
    p_max: result.max,
    p_won: result.won,
    p_points: points,
    p_answer: body.answer ?? [],
  })
  if (error) {
    console.error('games: record_game_play failed:', error.message)
    return json({ error: 'Could not save your play. Try again.' }, 500)
  }
  return json({ day, result, ...data })
})
