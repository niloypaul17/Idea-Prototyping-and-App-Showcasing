// worker: does the jobs of the queue (table jobs, migration 20270112090000). The database calls it when a job is added and
// every minute while one is due, with a secret that only the database and this function can read.
//   push   one notification to every device of its person (Web Push, free; our own VAPID keys)
//   scan   the AI check of a post: the first look again, or a group of big files (_shared/postCheck.ts)
//   file   new CVs, room photos and profile photos: one that is not what its name says is deleted
// At most 10 jobs at a time. After 40 seconds it takes nothing new; what is
// unfinished when it is stopped goes back to the queue. A job that fails is tried again later by the database (fail_job).
import { createClient } from 'npm:@supabase/supabase-js@2'
import { firstBytes, firstLook, goUpUnread, readGroup } from '../_shared/postCheck.ts'
import { looksLike } from '../_shared/fileType.ts'
import { pushOne } from './push.ts'

type Job = { id: string; kind: string; payload: Record<string, unknown>; tries: number }
export type Outcome = { ok: true } | { ok: false; error: string; payload?: Record<string, unknown>; dead?: boolean }

const TAKE = 10
const STOP_AFTER = 40_000 // reading a film takes up to 100 seconds, and Supabase stops a function at 150
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const holding = new Set<string>()

const KINDS: Record<string, (payload: Record<string, unknown>, tries: number) => Promise<Outcome>> = {
  push: (p) => pushOne(admin, p),
  scan: async (p, tries) => {
    if (tries > 3 && p.stage !== 'original') await goUpUnread(admin, String(p.post))
    else if (p.stage === 'first') await firstLook(admin, String(p.post), [], true)
    else await readGroup(admin, String(p.post), p.stage as 'copy' | 'original', p.paths as string[])
    return { ok: true }
  },
  file: async (p) => {
    for (const { b, n } of p.files as { b: string; n: string }[]) {
      const { data } = await admin.storage.from(b).createSignedUrl(n, 60)
      if (!data || looksLike(n.split('.').pop() ?? '', await firstBytes(data.signedUrl))) continue // gone already, or fine
      const { error } = await admin.storage.from(b).remove([n])
      if (error) throw error
      console.warn(`worker: ${b}: a file that is not what its name says was deleted`)
    }
    return { ok: true }
  },
}

async function one(job: Job) {
  holding.add(job.id)
  let r: Outcome
  try {
    r = await (KINDS[job.kind]?.(job.payload, job.tries) ?? Promise.resolve({ ok: false as const, error: `Unknown kind ${job.kind}`, dead: true }))
  } catch (e) {
    r = { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
  const { error } = r.ok
    ? await admin.rpc('finish_job', { p_id: job.id })
    : await admin.rpc('fail_job', { p_id: job.id, p_error: r.error, p_payload: r.payload ?? null, p_dead: r.dead ?? false })
  if (error) console.error('worker: job not closed:', error.message) // its lease runs out and it comes back
  holding.delete(job.id)
}

async function work() {
  const start = Date.now()
  while (Date.now() - start < STOP_AFTER) {
    const { data, error } = await admin.rpc('take_jobs', { p_limit: TAKE })
    if (error) return console.error('worker: no jobs taken:', error.message)
    if (!data?.length) return
    await Promise.all((data as Job[]).map(one))
  }
}

// Supabase is about to stop this function: give back what is not finished
addEventListener('beforeunload', () => {
  if (holding.size) void admin.rpc('release_jobs', { p_ids: [...holding] })
})

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('POST only', { status: 405 })
  const { data: ok } = await admin.rpc('worker_ok', { p_secret: req.headers.get('x-worker-secret') ?? '' })
  if (ok !== true) return new Response('Not allowed', { status: 403 })
  // answer at once: the database does not wait for the work
  // deno-lint-ignore no-explicit-any
  ;(globalThis as any).EdgeRuntime.waitUntil(work())
  return new Response('{"ok":true}', { status: 202, headers: { 'Content-Type': 'application/json' } })
})
