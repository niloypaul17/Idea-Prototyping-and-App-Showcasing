import { dbText } from './dbText'
import { supabase } from './supabase'
import type { AiCard } from '../types'

export interface AiResult {
  card: AiCard
  provider: 'gemini' | 'groq' | 'cache'
  latencyMs: number
}

// Ask the ai-writer Edge Function to turn free text into a request card.
// The Gemini/Groq keys never reach the browser: the function holds them.
export async function writeRequest(text: string): Promise<AiResult> {
  const { data, error } = await supabase.functions.invoke('ai-writer', { body: { text } })
  if (error) {
    // The function answers with a friendly { error } message; show that if we can read it.
    let message = 'The AI is busy right now. Fill the form by hand.'
    try {
      const body = await (error as { context?: Response }).context?.json()
      if (body?.error) message = dbText(String(body.error))
    } catch {
      /* keep the default message */
    }
    throw new Error(message)
  }
  return { card: data.card, provider: data.provider, latencyMs: data.latency_ms }
}
