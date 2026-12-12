// Turns supabase/kb/*.md into chunks. A chunk starts at a "## id: Title" line and runs to the next one.
// Used by scripts/build-kb.mjs and tests/kb.test.ts.
import { createHash } from 'node:crypto'

export const MAX_CHUNK = 1500

export function parseKb(source, text) {
  const chunks = []
  let cur = null
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^## ([a-z0-9-]+): (.+)$/)
    if (m) {
      if (cur) chunks.push(cur)
      cur = { id: m[1], source, title: m[2].trim(), body: '' }
    } else if (cur) {
      cur.body += (cur.body ? '\n' : '') + line
    }
  }
  if (cur) chunks.push(cur)
  return chunks.map((c) => {
    const body = c.body.trim()
    return { ...c, body, hash: createHash('sha256').update(`${c.id}|${c.title}|${body}`).digest('hex').slice(0, 16) }
  })
}
