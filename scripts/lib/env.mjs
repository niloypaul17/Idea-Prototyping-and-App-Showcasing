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

// Throw on a Supabase error, so scripts stop at the first problem.
export function must({ data, error }, what) {
  if (error) throw new Error(`${what}: ${error.message}`)
  return data
}
