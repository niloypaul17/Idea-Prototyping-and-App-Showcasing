// One notification to all devices of its person. Devices that already got it are kept in the job (done), so a retry never
// rings the same phone twice. Devices that unsubscribed (404, 410) are forgotten.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'
import { noteInBangla } from '../_shared/notes.ts'
import type { Outcome } from './index.ts'

webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'https://haatmilao.vercel.app', Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!)

const DAY = 86_400

export async function pushOne(admin: SupabaseClient, payload: Record<string, unknown>): Promise<Outcome> {
  const { data: n, error } = await admin.from('notifications').select('id, user_id, kind, title, body, link, read_at, created_at').eq('id', String(payload.id)).maybeSingle()
  if (error) return { ok: false, error: error.message }
  const call = n?.body === 'Is calling you'
  const age = n ? (Date.now() - new Date(n.created_at).getTime()) / 1000 : 0
  // seen in the app already, taken back, or too old to be news (nobody is still calling after a minute)
  if (!n || n.read_at || age > (call ? 60 : DAY)) return { ok: true }

  const [subs, unread] = await Promise.all([
    admin.from('push_subscriptions').select('endpoint, p256dh, auth, lang').eq('user_id', n.user_id),
    admin.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', n.user_id).is('read_at', null),
  ])
  if (subs.error) return { ok: false, error: subs.error.message }
  const done = new Set((payload.done as string[] | undefined) ?? [])
  const gone: string[] = []
  const errors: string[] = []
  await Promise.all(
    (subs.data ?? []).filter((s) => !done.has(s.endpoint)).map(async (s) => {
      const say = (x: string) => (s.lang === 'bn' ? noteInBangla(x) : x)
      try {
        // private chats: one notification per chat, a newer one takes the place of the last (tag)
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ title: say(n.title), body: say(n.body), link: n.link, tag: n.kind === 'message' || n.kind === 'call' ? n.link : n.id, unread: unread.count ?? 0 }),
          { TTL: call ? 45 : DAY, urgency: n.kind === 'message' || n.kind === 'call' ? 'high' : 'normal', timeout: 15_000 },
        )
        done.add(s.endpoint)
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode
        if (code === 404 || code === 410) gone.push(s.endpoint)
        else errors.push(`${new URL(s.endpoint).host} answered ${code ?? (e instanceof Error ? e.message : 'nothing')}`)
      }
    }),
  )
  if (gone.length) await admin.from('push_subscriptions').delete().in('endpoint', gone)
  if (errors.length) return { ok: false, error: errors.join('; '), payload: { ...payload, done: [...done] } }
  await admin.from('notifications').update({ pushed_at: new Date().toISOString() }).eq('id', n.id)
  return { ok: true }
}
