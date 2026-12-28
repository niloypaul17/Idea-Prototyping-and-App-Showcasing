// The Edge Functions answer browsers only on the app's own address (security report, finding 3).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allowOrigin, withCors, APP_ORIGIN } from '../supabase/functions/_shared/cors.ts'

test('the live app and local development are allowed', () => {
  assert.equal(allowOrigin('https://haatmilao.vercel.app'), 'https://haatmilao.vercel.app')
  assert.equal(allowOrigin('http://localhost:5173'), 'http://localhost:5173')
  assert.equal(allowOrigin('http://localhost:4173'), 'http://localhost:4173')
})

test('any other website gets the app address back, so the browser blocks it', () => {
  assert.equal(allowOrigin('https://evil.example'), APP_ORIGIN)
  assert.equal(allowOrigin('https://haatmilao.vercel.app.evil.example'), APP_ORIGIN)
  assert.equal(allowOrigin(null), APP_ORIGIN)
})

test('withCors sets the origin per request and keeps status, body and other headers', async () => {
  const handler = withCors(async () =>
    new Response('{"ok":true}', { status: 201, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' } }),
  )
  assert.equal((await handler(new Request('https://x/functions/v1/games', { headers: { Origin: 'https://evil.example' } }))).status, 403)
  const res = await handler(new Request('https://x/functions/v1/games'))
  assert.equal(res.status, 201)
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), APP_ORIGIN)
  assert.equal(res.headers.get('Content-Type'), 'application/json')
  assert.match(res.headers.get('Vary') ?? '', /Origin/)
  assert.equal(await res.text(), '{"ok":true}')
  const ok = await handler(new Request('https://x/', { headers: { Origin: 'http://localhost:5173' } }))
  assert.equal(ok.headers.get('Access-Control-Allow-Origin'), 'http://localhost:5173')
})
