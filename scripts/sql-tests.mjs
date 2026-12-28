// Runs every tests/sql/*.test.sql on a throwaway database inside this program (PGlite: Postgres compiled to run
// in Node, free). Nothing touches the live project. It first makes the few things Supabase provides (auth, storage,
// roles), then applies all migrations in order, then adds the demo people.
// Run: node scripts/sql-tests.mjs [part of a file name]
import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { vector } from '@electric-sql/pglite-pgvector'

const only = process.argv[2] ?? ''
const read = (dir) => readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().map((f) => [f, readFileSync(`${dir}/${f}`, 'utf8')])
const db = await PGlite.create({ extensions: { vector, pgcrypto } })

await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema extensions; create schema auth; create schema storage;
  create extension vector with schema extensions; create extension pgcrypto with schema extensions;
  grant usage on schema public, extensions, auth, storage to anon, authenticated, service_role;
  -- like the live project: nobody gets rights on a new table by itself, not even the Edge Functions' own role
  create table auth.users (id uuid primary key, email text unique, aud text, role text, raw_user_meta_data jsonb, raw_app_meta_data jsonb default '{}',
    encrypted_password text, email_confirmed_at timestamptz default now(), created_at timestamptz default now(), last_sign_in_at timestamptz);
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select auth.jwt() ->> 'role' $$;
  create table storage.buckets (id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets, name text, owner uuid, owner_id text,
    created_at timestamptz default now(), updated_at timestamptz default now(), metadata jsonb, unique (bucket_id, name));
  alter table storage.objects enable row level security;
  grant all on storage.objects, storage.buckets to anon, authenticated, service_role;
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:cardinality(string_to_array(name, '/')) - 1] $$;
  create function storage.filename(name text) returns text language sql immutable as $$ select (string_to_array(name, '/'))[cardinality(string_to_array(name, '/'))] $$;
  create publication supabase_realtime;
`)
for (const [f, sql] of read('supabase/migrations')) {
  if (/create extension if not exists pg_cron/.test(sql)) continue // the daily timer only exists on Supabase
  try {
    await db.exec(sql)
  } catch (e) {
    console.error(`✘ migration ${f}: ${e.message}`)
    process.exit(1)
  }
}
await db.exec('drop trigger if exists registration_guard on auth.users') // sign-up is closed on the live app while it is being tested
const people = [['mitu.demo', 'Mitu Rahman'], ['rafi.demo', 'Rafi Hasan'], ['nusrat.demo', 'Nusrat Jahan'], ['arif.demo', 'Arif Chowdhury'], ['tanvir.demo', 'Tanvir Ahmed'], ['admin.one', 'Admin One']]
for (const [i, [mail, name]] of people.entries())
  await db.query(`insert into auth.users (id, email, aud, role, raw_user_meta_data) values (gen_random_uuid(), $1, 'authenticated', 'authenticated', $2)`,
    [`${mail}@haatmilao.test`, { full_name: name, birth_date: '2000-01-01', phone: `+880171234567${i}`, city: 'Dhaka', terms_version: '2026-12-07' }])
await db.exec(`update public.profiles set created_at = now() - interval '30 days'`) // no longer "new here"
// the campus community that some tests look up by its code, with the demo people in it
await db.exec(`do $$ declare c uuid := (select id from public.circles where code = 'AIUB26'); m uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test'); begin
  if c is null then insert into public.circles (name, kind, code, created_by) values ('Campus', 'campus', 'AIUB26', m) returning id into c; end if;
  insert into public.circle_members (circle_id, user_id) select c, id from auth.users where email ~ '^(mitu|rafi|nusrat|arif)' on conflict do nothing;
end $$`)

let bad = 0
for (const [f, sql] of read('tests/sql').filter(([f]) => f.includes(only))) {
  try {
    await db.exec(sql)
    console.log(`✔ ${f}`)
  } catch (e) {
    bad++
    console.log(`✘ ${f}: ${e.message}${e.where ? ` (${String(e.where).split('\n').find((l) => l.includes('inline_code')) ?? String(e.where).split('\n')[0]})` : ''}`)
  }
  await db.exec('rollback; reset role;').catch(() => {})
}
console.log(bad ? `${bad} failed` : 'all passed')
process.exit(bad ? 1 : 0)
