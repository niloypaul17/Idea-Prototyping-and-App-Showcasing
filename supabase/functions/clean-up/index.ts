// clean-up: deletes files nobody needs any more. The database decides which ones (stale_files, migration
// 20270107090000_leftovers.sql): old versions and deleted games, files of games turned down 30 days ago, and
// photos of finished relays after 30 days. The database calls this once a day (pg_cron, next migration).
// Calling it by hand does no harm: it takes no input and only ever deletes what is on that list.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { withCors } from '../_shared/cors.ts'

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } })

Deno.serve(
  withCors(async (req) => {
    if (req.method !== 'POST') return json({ error: 'POST only' }, 405)
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data, error } = await admin.rpc('stale_files')
    if (error) {
      console.error('clean-up: no list:', error.message)
      return json({ error: 'Not available' }, 500)
    }
    const paths: Record<string, string[]> = {}
    for (const f of (data ?? []) as { bucket: string; path: string }[]) (paths[f.bucket] ??= []).push(f.path)
    let deleted = 0
    for (const [bucket, list] of Object.entries(paths)) {
      const r = await admin.storage.from(bucket).remove(list)
      if (r.error) console.error(`clean-up: ${bucket}:`, r.error.message) // the next day tries again
      else deleted += r.data.length
    }
    return json({ deleted })
  }),
)
