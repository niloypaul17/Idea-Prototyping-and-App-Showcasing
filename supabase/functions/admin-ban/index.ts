// admin-ban: a main admin deactivates, reactivates or removes a person.
//  1. Check who is asking with their own sign-in token, and that they are a main admin
//     (is_app_admin() in the database decides, not the app).
//  2. Refuse acting on yourself or on another main admin.
//  3. deactivate: recorded in the database (set_ban). They can still sign in, but only see
//     "Your account is deactivated", the reason, and a box to write to the admins; the database
//     refuses everything else they try (ban_guard). Their circle and tour roles are kept.
//     reactivate: the record is removed (and any old sign-in ban lifted).
//     remove: the account is deleted for good (the database removes the rest).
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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
type Action = 'deactivate' | 'reactivate' | 'remove'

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

  let body: { user_id?: string; banned?: boolean; action?: string; reason?: string }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Bad request' }, 400)
  }
  // older app versions send { banned: true/false }
  const action: Action | null =
    body.action === 'deactivate' || body.action === 'reactivate' || body.action === 'remove'
      ? body.action
      : typeof body.banned === 'boolean'
        ? body.banned ? 'deactivate' : 'reactivate'
        : null
  const target = body.user_id ?? ''
  if (!UUID.test(target) || !action) return json({ error: 'Bad request' }, 400)
  if (target === me) return json({ error: 'You can\'t do this to your own account' }, 400)
  const reason = String(body.reason ?? '').replace(/[<>]/g, '').trim().slice(0, 200)

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: targetIsAdmin, error: checkError } = await admin.rpc('is_app_admin_user', { p_user: target })
  if (checkError) {
    console.error('admin-ban: check failed:', checkError.message)
    return json({ error: 'Not available right now. Try again.' }, 500)
  }
  if (targetIsAdmin) return json({ error: 'Main admins can\'t be deactivated or removed' }, 403)

  if (action === 'remove') {
    // private files first (they are not removed by the database), then the account
    await admin.storage.from('cvs').remove([`profile/${target}.pdf`])
    const { error } = await admin.auth.admin.deleteUser(target)
    if (error) {
      console.error('admin-ban: delete failed:', error.message)
      return json({ error: 'Could not remove the account. Try again.' }, 500)
    }
    return json({ ok: true })
  }

  // no sign-in ban: a deactivated person must be able to sign in to read why and to appeal
  const { error: authError } = await admin.auth.admin.updateUserById(target, { ban_duration: 'none' })
  if (authError) {
    console.error('admin-ban: auth update failed:', authError.message)
    return json({ error: 'Could not update the account. Try again.' }, 500)
  }
  const { error: dbError } = await admin.rpc('set_ban', {
    p_user: target,
    p_by: me,
    p_reason: reason,
    p_banned: action === 'deactivate',
  })
  if (dbError) {
    console.error('admin-ban: record failed:', dbError.message)
    return json({ error: 'Saving failed. Try again.' }, 500)
  }
  return json({ ok: true })
}))
