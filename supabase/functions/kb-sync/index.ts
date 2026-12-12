// kb-sync: an admin sends one POST and the knowledge base (supabase/kb/*.md, built into
// _shared/kb-data.ts by `npm run kb`) is embedded and stored for Haatmilao AI. Only chunks that changed
// (or have no vector yet) are embedded, so it costs almost nothing. Only main admins may call it.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { KB_CHUNKS } from '../_shared/kb-data.ts'
import { embed, vectorText } from '../_shared/embed.ts'
import { withCors } from '../_shared/cors.ts'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

Deno.serve(
  withCors(async (req) => {
    if (req.method !== 'POST') return json({ error: 'POST only' }, 405)
    const user = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data: isAdmin } = await user.rpc('is_app_admin')
    if (isAdmin !== true) return json({ error: 'Admins only' }, 403)

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: have } = await admin.rpc('kb_hashes')
    const known = new Map((have ?? []).map((r: { id: string; hash: string; has_vector: boolean }) => [r.id, r]))
    let embedded = 0
    let keywordOnly = 0
    for (const c of KB_CHUNKS) {
      const k = known.get(c.id) as { hash: string; has_vector: boolean } | undefined
      if (k && k.hash === c.hash && k.has_vector) continue
      const v = await embed(`${c.title}\n${c.body}`, 'RETRIEVAL_DOCUMENT')
      if (!v) keywordOnly++
      else embedded++
      const { error } = await admin.rpc('kb_upsert', {
        p_row: { id: c.id, source: c.source, title: c.title, body: c.body, hash: c.hash, embedding: v ? vectorText(v) : null },
      })
      if (error) return json({ error: error.message }, 500)
      await new Promise((r) => setTimeout(r, 650)) // stay inside the free per-minute limit
    }
    const { data: removed } = await admin.rpc('kb_keep_only', { p_ids: KB_CHUNKS.map((c) => c.id) })
    return json({ chunks: KB_CHUNKS.length, embedded, keyword_only: keywordOnly, removed: removed ?? 0 })
  }),
)
