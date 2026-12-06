// Voice typing for Haatmilao AI: a short voice clip in, the words out (Gemini free tier first,
// Whisper on Groq free tier when Gemini is busy).
// Works the same on every phone and browser, and understands Bangla, English and Banglish mixed.
// Safety: signed-in users only; clips up to ~1 MB (about a minute); 30 clips an hour per person;
// the key stays here (Supabase secret). The audio is not stored; only a hash of the words is logged.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { geminiTranscribe, groqTranscribe, sha256, VOICE_MIMES } from '../_shared/llm.ts'
import { APP_ORIGIN, withCors } from '../_shared/cors.ts'

const HOURLY_LIMIT = 30
const MAX_BASE64 = 1_400_000 // about 1 MB of audio

const cors = {
  'Access-Control-Allow-Origin': APP_ORIGIN,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })

// withCors: browsers may call this only from the app itself (../_shared/cors.ts)
Deno.serve(withCors(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)

  // signed-in users only, acting as themselves
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY')!,
    { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } },
  )
  const { data: auth } = await supabase.auth.getUser()
  if (!auth?.user) return json({ error: 'Please sign in to use voice typing.' }, 401)

  let body: { audio?: unknown; mime?: unknown }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Send JSON like {"audio": "<base64>", "mime": "audio/webm"}' }, 400)
  }
  const audio = typeof body.audio === 'string' ? body.audio : ''
  const mime = String(body.mime ?? '')
    .split(';')[0]
    .trim()
    .toLowerCase() // drop ";codecs=..."
  if (!VOICE_MIMES.includes(mime))
    return json({ error: 'This audio format is not supported.' }, 400)
  if (audio.length < 100 || !/^[A-Za-z0-9+/=]+$/.test(audio))
    return json({ error: 'The recording was empty. Tap the mic and speak.' }, 400)
  if (audio.length > MAX_BASE64)
    return json({ error: 'That was too long. Please keep it under a minute.' }, 413)

  const since = new Date(Date.now() - 3600_000).toISOString()
  const { count } = await supabase
    .from('ai_requests')
    .select('id', { count: 'exact', head: true })
    .eq('task', 'voice')
    .gte('created_at', since)
  if ((count ?? 0) >= HOURLY_LIMIT)
    return json({ error: 'Lots of voice messages this hour. Please type for now.' }, 429)

  const started = Date.now()
  const errors: string[] = []
  for (const [provider, run] of [
    ['gemini', () => geminiTranscribe(audio, mime)],
    ['groq', () => groqTranscribe(audio, mime)],
  ] as const) {
    try {
      const text = (await run()).slice(0, 400)
      await supabase.from('ai_requests').insert({
        user_id: auth.user.id,
        task: 'voice',
        input: '(voice clip)',
        input_hash: await sha256(text),
        provider,
        ok: true,
        latency_ms: Date.now() - started,
      })
      return json({ text })
    } catch (e) {
      errors.push(String(e))
    }
  }
  await supabase.from('ai_requests').insert({
    user_id: auth.user.id,
    task: 'voice',
    input: '(voice clip)',
    input_hash: 'none',
    provider: 'none',
    ok: false,
    latency_ms: Date.now() - started,
    error: errors.join(' | ').slice(0, 200),
  })
  return json({ error: 'Voice typing is busy right now. Please try again or type.' }, 502)
}))
