// admin-ban: a main admin bans (or unbans) a person.
//  1. Check who is asking with their own sign-in token, and that they are a main admin
//     (is_app_admin() in the database decides, not the app).
//  2. Refuse banning yourself or the other main admin.
//  3. Ban or unban the sign-in in Supabase Auth (needs the server key, so it happens here).
//  4. Record it in the database (set_ban): their open posts close, reports about them close.
// The server key never leaves this function. Nothing about the person is returned.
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

// about 100 years: Supabase Auth has no "forever"
const FOREVER = '876000h'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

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

  const { data: isAdmin } = await user.rpc('is_app_admin')
  if (isAdmin !== true) return json({ error: 'Admins only' }, 403)

  let body: { user_id?: string; banned?: boolean; reason?: string }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Bad request' }, 400)
  }
  const target = body.user_id ?? ''
  if (!UUID.test(target) || typeof body.banned !== 'boolean') return json({ error: 'Bad request' }, 400)
  if (target === me) return json({ error: 'You can\'t ban yourself' }, 400)
  const reason = String(body.reason ?? '').trim().slice(0, 200)

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  )
  const { data: targetIsAdmin, error: checkError } = await admin.rpc('is_app_admin_user', {
    p_user: target,
  })
  if (checkError) {
    console.error('admin-ban: check failed:', checkError.message)
    return json({ error: 'Banning is not available right now. Try again.' }, 500)
  }
  if (targetIsAdmin) return json({ error: 'Main admins can\'t be banned' }, 403)

  const { error: authError } = await admin.auth.admin.updateUserById(target, {
    ban_duration: body.banned ? FOREVER : 'none',
  })
  if (authError) {
    console.error('admin-ban: auth update failed:', authError.message)
    return json({ error: 'Could not update the account. Try again.' }, 500)
  }

  const { error: dbError } = await admin.rpc('set_ban', {
    p_user: target,
    p_by: me,
    p_reason: reason,
    p_banned: body.banned,
  })
  if (dbError) {
    console.error('admin-ban: record failed:', dbError.message)
    return json({ error: 'The account was updated, but saving it failed. Try again.' }, 500)
  }
  return json({ ok: true })
}))
