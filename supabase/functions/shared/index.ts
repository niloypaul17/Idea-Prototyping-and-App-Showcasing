// shared: what a person without an account sees who opens a shared link (src/pages/Shared.tsx): one item, by its exact id.
// The database decides what may be seen (shared_view: only what is public). The files are private, so each gets a link
// that works for two hours.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { withCors } from '../_shared/cors.ts'

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' } })
const HOURS = 2
type File = { path: string; low?: string; hd?: string; parts?: { p: string }[]; hdParts?: { p: string }[] }

Deno.serve(withCors(async (req) => {
  if (req.method === 'OPTIONS') return json('ok')
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)
  const { kind, id } = await req.json().catch(() => ({}))
  if (typeof kind !== 'string' || typeof id !== 'string' || !/^[0-9A-Za-z-]{8,36}$/.test(id)) return json({ error: 'Bad request' }, 400)
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: item, error } = await admin.rpc('shared_view', { p_kind: kind, p_ref: id })
  if (error) {
    console.error('shared:', error.message)
    return json({ error: 'Could not load it' }, 500)
  }
  const paths = ((item?.media ?? []) as File[]).flatMap((m) => [m.path, m.low, m.hd, ...[...(m.parts ?? []), ...(m.hdParts ?? [])].map((x) => x.p)]).filter((p): p is string => Boolean(p))
  const { data: links } = paths.length ? await admin.storage.from('feed-media').createSignedUrls(paths, HOURS * 3600) : { data: [] }
  return json({ item, hours: HOURS, links: Object.fromEntries((links ?? []).flatMap((l) => (l.path && l.signedUrl ? [[l.path, l.signedUrl]] : []))) })
}))
