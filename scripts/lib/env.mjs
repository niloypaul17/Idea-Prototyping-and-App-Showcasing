// Shared helpers for the Node scripts: read .env.local and sign in demo users.
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

export function loadEnv() {
  const env = {}
  for (const line of readFileSync(new URL('../../.env.local', import.meta.url), 'utf8').split(
    /\r?\n/,
  )) {
    const m = line.match(/^([A-Z_]+)=(.*)$/)
    if (m) env[m[1]] = m[2].trim()
  }
  for (const key of ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY']) {
    if (!env[key]) throw new Error(`${key} is missing in .env.local`)
  }
  return env
}

export function newClient(env) {
  return createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

// Sign in a demo user, creating the account the first time.
export async function demoUser(env, { email, name }) {
  if (!env.DEMO_PASSWORD) throw new Error('DEMO_PASSWORD is missing in .env.local')
  const client = newClient(env)
  let { data, error } = await client.auth.signInWithPassword({ email, password: env.DEMO_PASSWORD })
  if (error) {
    // Email codes are on and go through the owner's Gmail: a new account sends a real email (and
    // emails to test addresses bounce, which can get the Gmail blocked). So tests never make new
    // accounts unless someone sets ALLOW_TEST_SIGNUP=1 on purpose.
    if (process.env.ALLOW_TEST_SIGNUP !== '1')
      throw new Error(`${email}: could not sign in (${error.message}). Not creating it: that would send an email.`)
    await allowSignup(env, email) // registration is closed while testing: a main admin lets this email in
    ;({ data, error } = await client.auth.signUp({
      email,
      password: env.DEMO_PASSWORD,
      options: { data: { full_name: name } },
    }))
    if (error) throw new Error(`${email}: ${error.message}`)
    if (!data.session)
      throw new Error(`${email}: no session. Turn off "Confirm email" in Supabase Auth.`)
  }
  return { client, id: data.user.id, name }
}

// Registration is closed (migration 20261207090000_registration_closed.sql): new accounts need an
// invite. The demo emails are already on the list; for a throwaway test account a main admin calls
// allow_signup(email). On a fresh project without the admin account yet, the list already covers it.
const INVITER = 'admin.one@haatmilao.test'
async function allowSignup(env, email) {
  if (email === INVITER) return
  const admin = newClient(env)
  const { error } = await admin.auth.signInWithPassword({ email: INVITER, password: env.DEMO_PASSWORD })
  if (error) return
  const r = await admin.rpc('allow_signup', { p_email: email })
  if (r.error) throw new Error(`allow_signup ${email}: ${r.error.message}`)
}

// Throw on a Supabase error, so scripts stop at the first problem.
export function must({ data, error }, what) {
  if (error) throw new Error(`${what}: ${error.message}`)
  return data
}
