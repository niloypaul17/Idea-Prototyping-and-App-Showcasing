// Free-tier AI calls that return JSON: Gemini first (several free flash models in turn), Groq as
// the fallback. Keys come only from Supabase secrets (GEMINI_API_KEY, GROQ_API_KEY).

export type Turn = { role: 'user' | 'assistant'; text: string }

export class ProviderError extends Error {
  constructor(
    message: string,
    public status = 0,
  ) {
    super(message)
  }
}

export async function geminiJson(
  system: string,
  turns: Turn[],
  schema: Record<string, unknown>,
): Promise<{ data: unknown; model: string }> {
  const key = Deno.env.get('GEMINI_API_KEY')
  if (!key) throw new ProviderError('GEMINI_API_KEY is not set')
  const models = [
    ...new Set(
      [
        Deno.env.get('GEMINI_MODEL'),
        'gemini-flash-latest',
        'gemini-2.5-flash',
        'gemini-flash-lite-latest',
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
    for (const model of models) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          signal: AbortSignal.timeout(15000),
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: turns.map((t) => ({
              role: t.role === 'user' ? 'user' : 'model',
              parts: [{ text: t.text }],
            })),
            generationConfig: {
              temperature: 0.3,
              maxOutputTokens: 600,
              responseMimeType: 'application/json',
              responseSchema: schema,
            },
          }),
        },
      )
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
  const model = Deno.env.get('GROQ_MODEL') ?? 'llama-3.3-70b-versatile'
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({
      model,
      temperature: 0.3,
      max_tokens: 600,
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
  for (const model of ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-flash-lite-latest']) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        signal: AbortSignal.timeout(20000),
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
