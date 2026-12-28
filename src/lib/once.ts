// Something is created once, also when somebody taps twice or taps again after a lost answer (the database keeps the key).
import { supabase } from './supabase'

let last = { what: '', key: '' }
/** The same content gets the same key until it has been created. */
export function keyFor(what: unknown): string {
  const text = JSON.stringify(what)
  if (last.what !== text) last = { what: text, key: crypto.randomUUID() }
  return last.key
}

type Answer<E> = { data: string | null; error: E | null }
export async function once<E>(key: string, run: (key: string) => PromiseLike<Answer<E>>): Promise<Answer<E>> {
  const r = await run(key)
  if (r.error) {
    const { data } = await supabase.rpc('already_made', { p_key: key })
    if (!data) return r
    r.data = data as string
  }
  if (last.key === key) last = { what: '', key: '' }
  return { data: r.data, error: null }
}
