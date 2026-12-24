// Small helpers of "Download my data" (lib/myMessages.ts), apart so the tests can run them without a browser.
import type { ChatPayload } from './e2ee'

/** The words of one message, '' for something that was not written (a vote, a reaction, a game move). */
export function wordsOf(o: ChatPayload): string {
  if (o.ed) return `(changed to) ${o.ed.t}`
  if (o.vote || o.re || o.mv) return ''
  if (o.call) return `(${o.call} call)`
  return [o.t, o.n && `(file: ${o.n})`, o.poll && `(choices: ${o.poll.o.join(', ')})`, o.game && `(game: ${o.game})`].filter(Boolean).join(' ')
}

/** Every row of a question: the database gives at most 1000 at a time. */
export async function allRows<T>(ask: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  const out: T[] = []
  for (;;) {
    const { data, error } = await ask(out.length, out.length + 999)
    if (error) throw error
    const rows = (data as T[] | null) ?? []
    out.push(...rows)
    if (rows.length < 1000) return out
  }
}
