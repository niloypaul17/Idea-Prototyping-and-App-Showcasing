// Free-tier AI calls that return JSON: Gemini first (several free flash models in turn), Groq as
// the fallback. Keys come only from Supabase secrets (GEMINI_API_KEY, GROQ_API_KEY).

export type Turn = { role: 'user' | 'assistant'; text: string }

export class ProviderError extends Error {
  status: number
  constructor(message: string, status = 0) {
    super(message)
    this.status = status
  }
}

export async function geminiJson(
  system: string,
  turns: Turn[],
  schema: Record<string, unknown>,
  maxTokens = 600, // small tasks ask for less (150-300), which also saves free-tier tokens
  prefer: 'best' | 'fast' = 'best', // fast: the light model first (answers in ~3 s); best: the strongest first
): Promise<{ data: unknown; model: string }> {
  const key = Deno.env.get('GEMINI_API_KEY')
  if (!key) throw new ProviderError('GEMINI_API_KEY is not set')
  const models = [
    ...new Set(
      [
        Deno.env.get('GEMINI_MODEL'),
        ...(prefer === 'fast'
          ? ['gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-3.5-flash-lite']
          : ['gemini-flash-latest', 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest']),
      ].filter(Boolean),
    ),
  ] as string[]
  let last: ProviderError | null = null
  // Two rounds: if every model is briefly overloaded (503/429/500), wait 1.5 s and try once more.
  for (let round = 0; round < 2; round++) {
    if (round === 1) {
      if (!last || ![429, 500, 503].includes(last.status ?? 0)) break
      await new Promise((r) => setTimeout(r, 1500))
    }
    for (const [i, model] of models.entries()) {
      // a slow (busy) model must not end the whole try: note its timeout and go to the next one.
      // The best model gets more time; the lighter ones are quick or busy.
      let res: Response
      try {
        res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          signal: AbortSignal.timeout(i === 0 ? (prefer === 'fast' ? 9000 : 14000) : 10000), // a slow model must not hold the answer for long
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: turns.map((t) => ({
              role: t.role === 'user' ? 'user' : 'model',
              parts: [{ text: t.text }],
            })),
            generationConfig: {
              temperature: 0.3,
              maxOutputTokens: maxTokens,
              responseMimeType: 'application/json',
              responseSchema: schema,
            },
          }),
        },
      )
      } catch (e) {
        last = new ProviderError(`Gemini ${model}: ${e instanceof Error ? e.name : 'failed'}`) // no second round for timeouts
        continue
      }
      if (res.ok) {
        const body = await res.json()
        const out = body?.candidates?.[0]?.content?.parts?.[0]?.text
        if (!out) throw new ProviderError('Gemini returned no text')
        return { data: JSON.parse(out), model }
      }
      last = new ProviderError(`Gemini ${model}: ${res.status}`, res.status)
      if ([400, 401, 403].includes(res.status)) break // key or request problem: other models won't help
    }
  }
  throw last ?? new ProviderError('Gemini failed')
}

export async function groqJson(
  system: string,
  turns: Turn[],
): Promise<{ data: unknown; model: string }> {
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
      temperature: 0.3,
      // it thinks before answering; low keeps it fast, and the limit leaves room for the thinking
      reasoning_effort: 'low',
      max_tokens: 1500,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: system },
        ...turns.map((t) => ({ role: t.role, content: t.text })),
      ],
    }),
  })
  if (!res.ok) throw new ProviderError(`Groq: ${res.status}`, res.status)
  const body = await res.json()
  return { data: JSON.parse(body.choices[0].message.content), model }
}

export async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

// Speech to text with Gemini (free tier): one short voice clip in, the words out. It understands
// Bangla, English and Banglish mixed in one sentence, so there is no language switch.
export const VOICE_MIMES = [
  'audio/webm',
  'audio/mp4',
  'audio/ogg',
  'audio/mpeg',
  'audio/wav',
  'audio/aac',
]

export async function geminiTranscribe(audioBase64: string, mime: string): Promise<string> {
  const key = Deno.env.get('GEMINI_API_KEY')
  if (!key) throw new ProviderError('GEMINI_API_KEY is not set')
  const prompt =
    'Write down exactly what is said in this voice clip. The speaker may mix Bangla and English ' +
    'in one sentence (Banglish). Write Bangla words in Bangla script and English words in English ' +
    'letters, as spoken. Do not translate, answer or add anything. If nobody speaks, return an empty text.'
  let last: ProviderError | null = null
  for (const model of ['gemini-flash-latest', 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest']) {
    // a slow model must not end the whole try: catch its timeout and go on to the next one
    let res: Response
    try {
      res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        signal: AbortSignal.timeout(12000),
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [{ inline_data: { mime_type: mime, data: audioBase64 } }, { text: prompt }],
            },
          ],
          generationConfig: {
            temperature: 0,
            maxOutputTokens: 400,
            responseMimeType: 'application/json',
            responseSchema: {
              type: 'OBJECT',
              properties: { text: { type: 'STRING' } },
              required: ['text'],
            },
          },
        }),
      },
    )
    } catch (e) {
      last = new ProviderError(`Gemini ${model}: ${e instanceof Error ? e.name : 'failed'}`)
      continue
    }
    if (res.ok) {
      const body = await res.json()
      const out = body?.candidates?.[0]?.content?.parts?.[0]?.text
      if (!out) return ''
      return String(JSON.parse(out).text ?? '').trim()
    }
    last = new ProviderError(`Gemini ${model}: ${res.status}`, res.status)
    if ([400, 401, 403].includes(res.status)) break // the clip or key is the problem, not the model
  }
  throw last ?? new ProviderError('Gemini failed')
}

// Fallback speech to text: Whisper on Groq (free tier). It handles Bangla and English; it writes
// what it hears and never answers. Same key as the text fallback (GROQ_API_KEY).
export async function groqTranscribe(audioBase64: string, mime: string): Promise<string> {
  const key = Deno.env.get('GROQ_API_KEY')
  if (!key) throw new ProviderError('GROQ_API_KEY is not set')
  const bytes = Uint8Array.from(atob(audioBase64), (c) => c.charCodeAt(0))
  const ext = mime.split('/')[1]?.replace('mpeg', 'mp3').replace('mp4', 'm4a') ?? 'webm'
  const form = new FormData()
  form.append('file', new Blob([bytes], { type: mime }), `clip.${ext}`)
  form.append('model', 'whisper-large-v3')
  form.append('temperature', '0')
  form.append('response_format', 'json')
  const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}` },
    body: form,
    signal: AbortSignal.timeout(15000),
  })
  if (!res.ok) throw new ProviderError(`Groq whisper: ${res.status}`, res.status)
  const body = await res.json()
  return String(body?.text ?? '').trim()
}
