// delete-account: permanently deletes the signed-in person's account, when they ask for it
// and type DELETE.
//  1. Check who is asking (their own sign-in token; nobody can delete someone else).
//  2. Refuse while someone is counting on them (account_blockers: a help or relay in progress).
//  3. Remove their private files: their CVs, CVs sent to their listings, photos in their chats.
//  4. Delete the auth user. The database deletes the rest (on delete cascade).
// The server key never leaves this function.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { APP_ORIGIN, withCors } from '../_shared/cors.ts'

const cors = {
  'Access-Control-Allow-Origin': APP_ORIGIN,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })

// withCors: browsers may call this only from the app itself (../_shared/cors.ts)
Deno.serve(withCors(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)

  const user = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const { data: auth } = await user.auth.getUser()
  if (!auth.user) return json({ error: 'Please sign in first' }, 401)
  const me = auth.user.id

  let body: { confirm?: string }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Bad request' }, 400)
  }
  if (body.confirm !== 'DELETE') return json({ error: 'Type DELETE to confirm' }, 400)

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  )

  const { data: blocker, error: checkError } = await admin.rpc('account_blockers', { p_user: me })
  if (checkError) {
    console.error('delete-account: check failed:', checkError.message)
    return json({ error: 'Deleting is not available right now. Try again.' }, 500)
  }
  if (blocker) return json({ error: blocker }, 409)

  // Private files. Errors here are logged but don't stop the deletion.
  try {
    const { data: myListings } = await admin.from('listings').select('id').eq('poster_id', me)
    const listingIds = (myListings ?? []).map((l) => l.id)
    const { data: apps } = await admin
      .from('applications')
      .select('cv_path, applicant_id, listing_id')
      .not('cv_path', 'is', null)
      .or(`applicant_id.eq.${me}${listingIds.length ? `,listing_id.in.(${listingIds.join(',')})` : ''}`)
    const cvs = (apps ?? []).map((a) => a.cv_path as string)
    if (cvs.length) await admin.storage.from('cvs').remove(cvs)

    // the profile CV, and every file in the folders of my own ads (photos of a room to let,
    // CVs sent to my ads even when their application row is gone)
    await admin.storage.from('cvs').remove([`profile/${me}.pdf`])
    for (const id of listingIds) {
      for (const bucket of ['listing-photos', 'cvs']) {
        const { data: files } = await admin.storage.from(bucket).list(id, { limit: 1000 })
        if (files?.length) await admin.storage.from(bucket).remove(files.map((f) => `${id}/${f.name}`))
      }
    }

    // feed photos and videos: <me>/<post>/<file>
    const { data: feedPosts } = await admin.storage.from('feed-media').list(me, { limit: 1000 })
    for (const f of feedPosts ?? []) {
      const { data: files } = await admin.storage.from('feed-media').list(`${me}/${f.name}`, { limit: 100 })
      if (files?.length) await admin.storage.from('feed-media').remove(files.map((x) => `${me}/${f.name}/${x.name}`))
    }

    // the profile photo
    const { data: photos } = await admin.storage.from('avatars').list(me)
    if (photos?.length) await admin.storage.from('avatars').remove(photos.map((f) => `${me}/${f.name}`))

    const { data: posts } = await admin.from('posts').select('id').eq('author_id', me)
    for (const p of posts ?? []) {
      const { data: files } = await admin.storage.from('chat-photos').list(p.id)
      if (files?.length) {
        await admin.storage.from('chat-photos').remove(files.map((f) => `${p.id}/${f.name}`))
      }
    }
  } catch (e) {
    console.error('delete-account: file clean-up failed:', e instanceof Error ? e.message : e)
  }

  const { error } = await admin.auth.admin.deleteUser(me)
  if (error) {
    console.error('delete-account: delete failed:', error.message)
    return json({ error: 'Could not delete the account. Try again.' }, 500)
  }
  return json({ ok: true })
}))
