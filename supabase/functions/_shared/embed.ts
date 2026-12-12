// Free Gemini embeddings (768 numbers). The key is a Supabase secret (GEMINI_API_KEY), never in the app.
// Returns null when the free tier is busy or the key is missing, so callers can fall back to keywords.
export const EMBED_DIM = 768

export async function embed(text: string, task: 'RETRIEVAL_QUERY' | 'RETRIEVAL_DOCUMENT'): Promise<number[] | null> {
  const key = Deno.env.get('GEMINI_API_KEY')
  if (!key) return null
  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      signal: AbortSignal.timeout(6000),
      body: JSON.stringify({
        model: 'models/gemini-embedding-001',
        content: { parts: [{ text: text.slice(0, 2000) }] },
        taskType: task,
        outputDimensionality: EMBED_DIM,
      }),
    })
    if (!res.ok) return null
    const body = await res.json()
    const v = body?.embedding?.values
    return Array.isArray(v) && v.length === EMBED_DIM ? (v as number[]) : null
  } catch {
    return null
  }
}

/** pgvector text form: "[0.1,0.2,...]" */
export const vectorText = (v: number[]) => `[${v.join(',')}]`
