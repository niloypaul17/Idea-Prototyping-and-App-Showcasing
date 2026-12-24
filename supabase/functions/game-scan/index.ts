// game-scan: checks a game's download file with VirusTotal (free API: 4 calls a minute, 500 a day).
// The owner of the game calls it after uploading. Needs the secret VT_API_KEY (a free VirusTotal account).
// Without the key the game stays "not scanned" and the admins see that. A flagged file switches the download off.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { withCors } from '../_shared/cors.ts'

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } })
const VT = 'https://www.virustotal.com/api/v3'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function bytesHash(buf: ArrayBuffer): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', buf)
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function verdict(stats: Record<string, number> | undefined): { status: 'clean' | 'flagged'; note: string } | null {
  if (!stats) return null
  const bad = (stats.malicious ?? 0) + (stats.suspicious ?? 0)
  const total = Object.values(stats).reduce((a, b) => a + b, 0)
  if (total === 0) return null
  return bad > 0 ? { status: 'flagged', note: `${bad} scanners flagged it` } : { status: 'clean', note: `${total} scanners, none flagged it` }
}

Deno.serve(
  withCors(async (req) => {
    if (req.method !== 'POST') return json({ error: 'POST only' }, 405)
    const user = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data: auth } = await user.auth.getUser()
    if (!auth?.user) return json({ error: 'Please sign in' }, 401)
    const gameId = String((await req.json().catch(() => ({})))?.game_id ?? '')
    const { data: game } = await user.from('hub_games').select('id, owner_id, dl_file').eq('id', gameId).maybeSingle()
    // an edit of a live game waits as a draft: scan the new file, before an admin looks at it
    const { data: draft } = await user.from('hub_drafts').select('file:data->>dl_file').eq('game_id', gameId).maybeSingle()
    const path = (draft?.file as string | null | undefined) ?? game?.dl_file
    if (!game || game.owner_id !== auth.user.id || !path) return json({ error: 'Nothing to scan' }, 404)

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const set = (status: string, note: string) => admin.rpc('set_game_scan', { p_id: gameId, p_status: status, p_note: note, p_file: path })
    const key = Deno.env.get('VT_API_KEY')
    if (!key) {
      await set('none', 'No scanner key set yet')
      return json({ status: 'none' })
    }
    try {
      const { data: file } = await admin.storage.from('game-files').download(path)
      if (!file) throw new Error('file missing')
      const buf = await file.arrayBuffer()
      const hash = await bytesHash(buf)
      const headers = { 'x-apikey': key }
      // already known to VirusTotal?
      const known = await fetch(`${VT}/files/${hash}`, { headers })
      if (known.ok) {
        const v = verdict((await known.json())?.data?.attributes?.last_analysis_stats)
        if (v) {
          await set(v.status, v.note)
          return json(v)
        }
      }
      if (buf.byteLength > 32 * 1024 * 1024) {
        await set('error', 'Too big for the free scanner (32 MB)')
        return json({ status: 'error' })
      }
      const form = new FormData()
      form.append('file', new Blob([buf]), 'upload.bin')
      const up = await fetch(`${VT}/files`, { method: 'POST', headers, body: form })
      if (!up.ok) throw new Error(`upload ${up.status}`)
      const analysisId = (await up.json())?.data?.id
      for (let i = 0; i < 12; i++) {
        await sleep(8000)
        const a = await (await fetch(`${VT}/analyses/${analysisId}`, { headers })).json()
        if (a?.data?.attributes?.status === 'completed') {
          const v = verdict(a.data.attributes.stats)
          if (v) {
            await set(v.status, v.note)
            return json(v)
          }
        }
      }
      await set('error', 'The scan took too long')
      return json({ status: 'error' })
    } catch (e) {
      await set('error', e instanceof Error ? e.message.slice(0, 100) : 'scan failed')
      return json({ status: 'error' })
    }
  }),
)
