// Is Haatmilao up? 200 when the website and the database answer, 503 when the database does not. A free watcher asks every
// few minutes (docs/SCALING.md), which also keeps the free database from falling asleep. It says nothing about people.
type Res = { setHeader(k: string, v: string): void; status(n: number): { json(b: unknown): void } }
export default async function handler(_req: unknown, res: Res) {
  res.setHeader('Cache-Control', 'no-store')
  const url = process.env.VITE_SUPABASE_URL, key = process.env.VITE_SUPABASE_ANON_KEY
  const start = Date.now()
  const ok = await fetch(`${url}/rest/v1/rpc/dhaka_today`, { method: 'POST', headers: { apikey: key ?? '', 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(8000) }).then((r) => r.ok, () => false)
  res.status(ok ? 200 : 503).json({ website: 'ok', database: ok ? 'ok' : 'no answer', ms: Date.now() - start })
}
