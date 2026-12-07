// turn-credentials: short-lived TURN relay logins for tour calls, for signed-in people only.
// A TURN relay helps when two phones can't reach each other directly (some mobile networks). The call
// stays end-to-end encrypted: the relay only passes on locked packets it can't read.
// Uses Cloudflare's free TURN (1,000 GB a month free) when the owner sets two secrets:
//   CLOUDFLARE_TURN_KEY_ID, CLOUDFLARE_TURN_API_TOKEN
// Without them it returns an empty list and the app uses free STUN only.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { APP_ORIGIN, withCors } from '../_shared/cors.ts'

const cors = {
  'Access-Control-Allow-Origin': APP_ORIGIN,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(withCors(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)

  const user = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const { data: auth } = await user.auth.getUser()
  if (!auth.user) return json({ error: 'Please sign in first' }, 401)

  const keyId = Deno.env.get('CLOUDFLARE_TURN_KEY_ID')
  const token = Deno.env.get('CLOUDFLARE_TURN_API_TOKEN')
  if (!keyId || !token) return json({ iceServers: [] })

  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${keyId}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: 4 * 60 * 60 }), // valid for 4 hours
      signal: AbortSignal.timeout(6000),
    })
    if (!r.ok) throw new Error(`cloudflare ${r.status}`)
    const data = await r.json()
    return json({ iceServers: Array.isArray(data.iceServers) ? data.iceServers : [data.iceServers].filter(Boolean) })
  } catch (e) {
    console.error('turn-credentials:', (e as Error).message)
    return json({ iceServers: [] })
  }
}))
