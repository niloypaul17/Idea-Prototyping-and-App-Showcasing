// feed-scan: the first look at a new feed post BEFORE it can be seen by anyone but its author (_shared/postCheck.ts), and
// the check of a changed profile. The caller must be the post's author; each post gets at most 4 tries. What takes long (big
// videos, originals) or fails because the AI is busy goes on in the job queue, so nobody has to wait or come back.
// No post is stopped: politics, hate or abuse, sexual content, violence, self-harm, scams or spam, other people's private
// details and illegal goods go up blurred, and people tap to see them. A profile with such things is not saved.
// Uses the secrets GEMINI_API_KEY (and GROQ_API_KEY for words when Gemini is busy).
import { createClient } from 'npm:@supabase/supabase-js@2'
import { allowOrigin, withCors } from '../_shared/cors.ts'
import { check, firstLook, WHY, type Verdict } from '../_shared/postCheck.ts'

const json = (b: unknown, status = 200, origin: string | null = null) =>
  new Response(JSON.stringify(b), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': allowOrigin(origin),
      'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      Vary: 'Origin',
    },
  })

// Profile "passport": check the words, links and cover together, then save them. Nothing unchecked is stored.
type ProfileIn = { bio?: string; work?: string; town?: string; links?: { label: string; url: string }[]; cover?: string | null }
async function profile(admin: ReturnType<typeof createClient>, user: string, p: ProfileIn, origin: string | null) {
  const links = (Array.isArray(p.links) ? p.links : []).slice(0, 6).map((l) => ({ label: String(l?.label ?? '').trim(), url: String(l?.url ?? '').trim() }))
  if (links.some((l) => !l.label || l.label.length > 30 || !/^https:\/\/[^\s<>"]{3,200}$/.test(l.url))) return json({ error: 'Each link needs a name and an address that starts with https://' }, 400, origin)
  const bio = String(p.bio ?? '').trim(), work = String(p.work ?? '').trim(), town = String(p.town ?? '').trim()
  if (bio.length > 280 || work.length > 80 || town.length > 60) return json({ error: 'Some text is too long' }, 400, origin)
  // cover: undefined = keep, '' = remove, else base64 JPEG
  const cover = typeof p.cover === 'string' ? p.cover : null
  if (cover && (cover.length > 420_000 || !cover.startsWith('/9j/'))) return json({ error: 'That cover photo cannot be used' }, 400, origin)
  const { error: limit } = await admin.rpc('start_profile_scan', { p_user: user })
  if (limit) return json({ error: /function|does not exist/i.test(limit.message) ? 'Profile editing is not ready yet. Try again later.' : limit.message }, 429, origin)

  const text = [
    "This is a person's profile, not a post. Links to their own social pages, portfolio or shop are normal.",
    bio, work, town, ...links.map((l) => `${l.label}: ${l.url}`),
  ].join('\n')
  let v: Verdict
  try {
    v = await check(text, cover ? [{ mime: 'image/jpeg', data: cover }] : [])
  } catch (e) {
    console.error('feed-scan profile:', e instanceof Error ? e.message : e)
    return json({ error: 'Haatmilao AI is busy, so nothing was saved. Try again in a minute.' }, 503, origin)
  }
  if (!v.ok) return json({ error: (WHY[v.category] ?? WHY.other).replaceAll('Posts', 'Profiles') }, 422, origin)

  let path: string | null = cover
  if (cover) {
    path = `${user}/${crypto.randomUUID().replaceAll('-', '').slice(0, 12)}.jpg`
    const up = await admin.storage.from('avatars').upload(path, Uint8Array.from(atob(cover), (c) => c.charCodeAt(0)), { contentType: 'image/jpeg' })
    if (up.error) return json({ error: 'Could not save the cover photo' }, 500, origin)
  }
  const { data: old, error } = await admin.rpc('save_profile_public', { p_user: user, p_bio: bio, p_work: work, p_town: town, p_links: links, p_cover: path })
  if (error) {
    if (cover && path) await admin.storage.from('avatars').remove([path])
    return json({ error: 'Could not save your profile' }, 500, origin)
  }
  if (old) await admin.storage.from('avatars').remove([old as string])
  return json({ status: 'saved' }, 200, origin)
}

Deno.serve(withCors(async (req) => {
  const origin = req.headers.get('origin')
  if (req.method === 'OPTIONS') return json('ok', 200, origin)
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405, origin)
  const user = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const { data: auth } = await user.auth.getUser()
  if (!auth?.user) return json({ error: 'Please sign in' }, 401, origin)
  const body = await req.json().catch(() => ({}))
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  if (body?.profile) return profile(admin, auth.user.id, body.profile, origin)
  const id = String(body?.post_id ?? '')
  if (!/^[0-9a-f-]{36}$/.test(id)) return json({ error: 'Bad request' }, 400, origin)

  // counts the tries and stops a flood; the words and the files come from the database, never from the request
  const { data: started, error: startErr } = await admin.rpc('start_feed_scan', { p_id: id, p_user: auth.user.id })
  if (startErr) return json({ error: startErr.message }, 429, origin)
  if (!(Array.isArray(started) ? started[0] : started)) {
    const { data: now } = await admin.from('feed_posts').select('status, reject_reason, extras').eq('id', id).eq('author_id', auth.user.id).maybeSingle()
    return json({ status: now?.status ?? 'missing', reason: now?.reject_reason ?? '', queued: now?.status === 'pending', blur: now?.extras?.blur }, 200, origin)
  }
  const tried: string[] = []
  try {
    return json({ ...(await firstLook(admin, id, tried)), tried }, 200, origin)
  } catch (e) {
    console.error('feed-scan:', e instanceof Error ? e.message : e, tried.join(', '))
    await admin.rpc('queue_scan', { p_id: id, p_stage: 'first', p_paths: null }) // the worker looks again in a minute
    return json({ status: 'pending', queued: true, tried }, 200, origin)
  }
}))
