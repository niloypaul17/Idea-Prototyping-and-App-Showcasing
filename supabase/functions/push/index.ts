// push: sends new notifications (mentions, @everyone, tour news) to people's phones and browsers
// with Web Push (free; our own VAPID keys, secrets VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT).
// The app calls it right after an action that creates notifications. It only sends notifications that
// already exist in the database, each once (pushed_at), to their own person's devices, so calling it
// can't send anything made up. Devices that unsubscribed (404/410) are forgotten.
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'
import { APP_ORIGIN, withCors } from '../_shared/cors.ts'

const cors = {
  'Access-Control-Allow-Origin': APP_ORIGIN,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

webpush.setVapidDetails(
  Deno.env.get('VAPID_SUBJECT') ?? 'mailto:niloypauledu@gmail.com',
  Deno.env.get('VAPID_PUBLIC_KEY')!,
  Deno.env.get('VAPID_PRIVATE_KEY')!,
)

Deno.serve(withCors(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)

  // only signed-in people can trigger a send
  const user = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const { data: auth } = await user.auth.getUser()
  if (!auth.user) return json({ error: 'Please sign in first' }, 401)

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const since = new Date(Date.now() - 15 * 60 * 1000).toISOString()
  const { data: notes, error } = await admin
    .from('notifications')
    .select('id, user_id, kind, title, body, link')
    .is('pushed_at', null)
    .gte('created_at', since)
    .order('created_at')
    .limit(200)
  if (error) {
    console.error('push: read failed:', error.message)
    return json({ error: 'Could not send notifications' }, 500)
  }
  if (!notes?.length) return json({ sent: 0 })

  // stamp first, so two calls at once don't send twice
  const ids = notes.map((n) => n.id)
  await admin.from('notifications').update({ pushed_at: new Date().toISOString() }).in('id', ids)

  const users = [...new Set(notes.map((n) => n.user_id))]
  const { data: subs } = await admin
    .from('push_subscriptions')
    .select('endpoint, user_id, p256dh, auth')
    .in('user_id', users)

  let sent = 0
  const gone: string[] = []
  await Promise.all(
    notes.flatMap((n) =>
      (subs ?? [])
        .filter((s) => s.user_id === n.user_id)
        .map(async (s) => {
          try {
            // private messages: one notification per chat, a newer one takes its place (tag)
            await webpush.sendNotification(
              { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
              JSON.stringify({ title: n.title, body: n.body, link: n.link, tag: n.kind === 'message' ? n.link : n.id }),
              { TTL: 3600 },
            )
            sent++
          } catch (e) {
            const code = (e as { statusCode?: number }).statusCode
            if (code === 404 || code === 410) gone.push(s.endpoint)
            else console.error('push: send failed:', code)
          }
        }),
    ),
  )
  if (gone.length) await admin.from('push_subscriptions').delete().in('endpoint', gone)
  return json({ sent })
}))
