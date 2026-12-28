// ai-writer: turns a messy help request (Bangla, English or Banglish) into a clean
// request card, using Gemini first and Groq as a fallback.
//
// Free-tier protection:
//   - each user may make 30 AI calls per hour
//   - the same text is answered from a 7-day cache instead of calling the AI again
// Every call is logged in public.ai_requests (provider, latency, success), which the
// evaluation script uses for the evaluation metrics.
//
// The API keys live only in Supabase secrets (GEMINI_API_KEY, GROQ_API_KEY), never in the app.

import { createClient } from 'npm:@supabase/supabase-js@2'
import { APP_ORIGIN, withCors } from '../_shared/cors.ts'

const CATEGORIES = [
  'study',
  'campus',
  'relay',
  'ride',
  'tour',
  'adda',
  'work',
  'jobs',
  'urgent',
  'borrow',
  'lost',
  'relief',
] as const

const HOURLY_LIMIT = 30

const cors = {
  'Access-Control-Allow-Origin': APP_ORIGIN,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const SYSTEM_PROMPT = `You write request cards for Haatmilao, a peer-help app used by students and commuters in Bangladesh.
The user writes a short, messy message in Bangla, English or Banglish. Return ONE JSON object describing it.

Rules:
- type: "ask" if they need help, "offer" if they are offering help or a ride or to carry something.
- category, one of:
  study (academic help, skill swap), campus (something needed at a campus spot), relay (carry an item from place A to place B),
  ride (sharing a ride or commute), tour (local guide or travel buddy), adda (meetup, game, hangout), work (micro-task, small business help),
  jobs (job or internship referral), urgent (blood or medical emergency), borrow (lend or borrow an item), lost (lost or found item),
  relief (disaster relief, volunteering).
  If an item must move from one place to another ("bring my charger from the hostel"), use relay.
- title: short and clear, in English, at most 60 characters, no emoji, no exclamation mark.
- description: one or two plain sentences in English with the useful details (what, where, when), written in the first person as the user would say it ("I need…", "I can…"), never "the student" or "the user".
- tags: 1 to 5 lowercase skill or topic words, for example ["recursion", "data structures"].
- urgency: "high" for blood, medical, safety or "in 30 minutes"; "low" if there is no time pressure; otherwise "normal".
- minutes: realistic minutes of help needed (5 to 240).
- credits: the Shabash points the helper earns: 1 per 15 minutes of help, rounded up, between 1 and 8.
- place: the place mentioned (for example "AIUB library", "Kuril bus stop"), or "" if none.
- relay_from / relay_to: for relay requests, where the item is and where it must go; otherwise "".
- safety: "ok"; "caution" if it involves meeting a stranger at night, money or personal documents; "block" for anything illegal,
  dangerous, harassing or a scam (cash, weapons, drugs, other people's documents in a relay). safety_reason explains caution or block in one short sentence, else "".
- study_hint: only for study requests, one or two sentences that nudge the student toward the idea WITHOUT giving the full answer; otherwise "".
- language: "bn", "en" or "mixed" for the language the user wrote in.`

// Gemini structured-output schema (OpenAPI subset)
const GEMINI_SCHEMA = {
  type: 'OBJECT',
  properties: {
    type: { type: 'STRING', enum: ['ask', 'offer'] },
    category: { type: 'STRING', enum: [...CATEGORIES] },
    title: { type: 'STRING' },
    description: { type: 'STRING' },
    tags: { type: 'ARRAY', items: { type: 'STRING' } },
    urgency: { type: 'STRING', enum: ['low', 'normal', 'high'] },
    minutes: { type: 'INTEGER' },
    credits: { type: 'INTEGER' },
    place: { type: 'STRING' },
    relay_from: { type: 'STRING' },
    relay_to: { type: 'STRING' },
    safety: { type: 'STRING', enum: ['ok', 'caution', 'block'] },
    safety_reason: { type: 'STRING' },
    study_hint: { type: 'STRING' },
    language: { type: 'STRING', enum: ['bn', 'en', 'mixed'] },
  },
  required: [
    'type',
    'category',
    'title',
    'description',
    'tags',
    'urgency',
    'minutes',
    'credits',
    'place',
    'relay_from',
    'relay_to',
    'safety',
    'safety_reason',
    'study_hint',
    'language',
  ],
}

type Card = {
  type: 'ask' | 'offer'
  category: (typeof CATEGORIES)[number]
  title: string
  description: string
  tags: string[]
  urgency: 'low' | 'normal' | 'high'
  minutes: number
  credits: number
  place: string
  relay_from: string
  relay_to: string
  safety: 'ok' | 'caution' | 'block'
  safety_reason: string
  study_hint: string
  language: 'bn' | 'en' | 'mixed'
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })
}

// Bump this when the prompt changes.
const PROMPT_VERSION = 'v2'

async function sha256(text: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(n)))
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

// Never trust model output blindly: fix types and ranges before returning it.
function normalize(raw: Record<string, unknown>): Card {
  const minutes = clamp(Number(raw.minutes) || 15, 5, 240)
  const category = CATEGORIES.includes(raw.category as Card['category'])
    ? (raw.category as Card['category'])
    : 'campus'
  return {
    type: raw.type === 'offer' ? 'offer' : 'ask',
    category,
    title: str(raw.title, 80) || 'Help needed',
    description: str(raw.description, 600),
    tags: (Array.isArray(raw.tags) ? raw.tags : [])
      .map((t) => str(t, 30).toLowerCase())
      .filter(Boolean)
      .slice(0, 5),
    urgency: raw.urgency === 'high' || raw.urgency === 'low' ? raw.urgency : 'normal',
    minutes,
    credits: clamp(Number(raw.credits) || Math.ceil(minutes / 15), 1, 8),
    place: str(raw.place, 80),
    relay_from: str(raw.relay_from, 80),
    relay_to: str(raw.relay_to, 80),
    safety: raw.safety === 'block' || raw.safety === 'caution' ? raw.safety : 'ok',
    safety_reason: str(raw.safety_reason, 200),
    study_hint: category === 'study' ? str(raw.study_hint, 400) : '',
    language: raw.language === 'bn' || raw.language === 'mixed' ? raw.language : 'en',
  }
}

class ProviderError extends Error {
  constructor(
    message: string,
    public status = 0,
  ) {
    super(message)
  }
}

async function askGemini(text: string): Promise<{ card: Card; model: string }> {
  const key = Deno.env.get('GEMINI_API_KEY')
  if (!key) throw new ProviderError('GEMINI_API_KEY is not set')
  // Try the configured model, then other free flash models. A busy (503), rate-limited (429)
  // or unknown (404) model moves on to the next one; a bad key (400/401/403) stops at once.
  const models = [
    ...new Set(
      [
        Deno.env.get('GEMINI_MODEL'),
        'gemini-flash-latest',
        'gemini-3.5-flash-lite',
        'gemini-flash-lite-latest',
      ].filter(Boolean),
    ),
  ] as string[]
  let lastError: ProviderError | null = null
  for (const model of models) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: 'user', parts: [{ text }] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
            responseSchema: GEMINI_SCHEMA,
          },
        }),
      },
    )
    if (res.ok) {
      const data = await res.json()
      const out = data?.candidates?.[0]?.content?.parts?.[0]?.text
      if (!out) throw new ProviderError('Gemini returned no text')
      return { card: normalize(JSON.parse(out)), model }
    }
    lastError = new ProviderError(
      `Gemini ${model}: ${res.status} ${(await res.text()).slice(0, 200)}`,
      res.status,
    )
    if ([400, 401, 403].includes(res.status)) break // key or request problem: other models won't help
  }
  throw lastError ?? new ProviderError('Gemini failed')
}

async function askGroq(text: string): Promise<{ card: Card; model: string }> {
  const key = Deno.env.get('GROQ_API_KEY')
  if (!key) throw new ProviderError('GROQ_API_KEY is not set')
  // Groq shut llama-3.3-70b-versatile down for free accounts on 16 Aug 2026; gpt-oss-120b is its replacement
  const model = Deno.env.get('GROQ_MODEL') ?? 'openai/gpt-oss-120b'
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({
      model,
      temperature: 0.2,
      reasoning_effort: 'low', // a thinking model; low keeps it fast
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `${SYSTEM_PROMPT}\n\nReply with only a JSON object with exactly these keys: ${GEMINI_SCHEMA.required.join(', ')}.`,
        },
        { role: 'user', content: text },
      ],
    }),
  })
  if (!res.ok)
    throw new ProviderError(`Groq: ${res.status} ${(await res.text()).slice(0, 200)}`, res.status)
  const data = await res.json()
  return { card: normalize(JSON.parse(data.choices[0].message.content)), model }
}

// withCors: browsers may call this only from the app itself (../_shared/cors.ts)
Deno.serve(withCors(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)

  // Act as the signed-in user, so Row Level Security applies to everything below.
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY')!,
    { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } },
  )
  const { data: auth } = await supabase.auth.getUser()
  if (!auth?.user) return json({ error: 'Please sign in to use the AI writer' }, 401)

  let text = ''
  try {
    text = String((await req.json())?.text ?? '').trim()
  } catch {
    return json({ error: 'Send JSON like {"text": "..."}' }, 400)
  }
  if (text.length < 3) return json({ error: 'Write a few more words about what you need' }, 400)
  if (text.length > 500) return json({ error: 'Keep it under 500 characters' }, 400)

  // Rate limit: count this user's calls in the last hour.
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  const { count } = await supabase
    .from('ai_requests')
    .select('id', { count: 'exact', head: true })
    .eq('task', 'writer') // the assistant has its own limit
    .gte('created_at', since)
  if ((count ?? 0) >= HOURLY_LIMIT) {
    return json(
      {
        error:
          'You have used the AI writer a lot this hour. Fill the form by hand, or try again later.',
      },
      429,
    )
  }

  const started = Date.now()
  // PROMPT_VERSION is part of the key, so changing the prompt does not serve old cached answers
  const hash = await sha256(`${PROMPT_VERSION}:${text.toLowerCase().replace(/\s+/g, ' ')}`)
  // logged with the server key: the point rules trust only server-written rows (migration ai_points)
  const server = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const log = (row: Record<string, unknown>) =>
    server.from('ai_requests').insert({
      user_id: auth.user.id,
      task: 'writer',
      input: text,
      input_hash: hash,
      latency_ms: Date.now() - started,
      ...row,
    })

  // 1. Cache
  const { data: cached } = await supabase.rpc('ai_cache_lookup', { p_hash: hash })
  if (cached) {
    await log({ provider: 'cache', ok: true, result: cached })
    return json({ card: cached, provider: 'cache', latency_ms: Date.now() - started })
  }

  // 2. Gemini, then 3. Groq
  const errors: string[] = []
  for (const [provider, call] of [
    ['gemini', askGemini],
    ['groq', askGroq],
  ] as const) {
    try {
      const { card, model } = await call(text)
      await log({ provider, model, ok: true, result: card })
      return json({ card, provider, model, latency_ms: Date.now() - started })
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e))
    }
  }

  await log({ provider: 'none', ok: false, error: errors.join(' | ').slice(0, 500) })
  console.error('ai-writer failed', errors)
  return json({ error: 'The AI is busy right now. Fill the form by hand. Nothing is lost.' }, 503)
}))
