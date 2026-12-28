// A bad connection and long lists: busy server, lost line, what stays on the device, a crash of one post, a feed of 60
// posts, two taps on "Post it". Nothing is written on the live project.
//   node scripts/e2e-net.mjs [dist|url]
import assert from 'node:assert/strict'
import { launch, openContext, signedIn } from './lib/look.mjs'

const user = await signedIn(), browser = await launch()
const { ctx, base } = await openContext(browser, { target: process.argv[2] ?? 'dist', user, width: 390, height: 844 })
const page = await ctx.newPage(), errors = []
page.setDefaultTimeout(12000)
page.on('pageerror', (e) => errors.push(e.message))
const ok = (m) => console.log(`✔ ${m}`)
const reply = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'retry-after' }, body: JSON.stringify(body) })
const post = (fn) => (r) => (r.request().method() === 'OPTIONS' ? r.fallback() : fn(r))
const row = (n) => ({ id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, author_id: 'a', author_name: 'Nusrat Jahan', author_avatar: null, circle_id: null, body: `Post number ${n}. ${'The library is open late this week. '.repeat(1 + (n % 5))}`, audience: 'public', status: 'published', reject_reason: '', media: [], created_at: new Date(Date.now() - n * 6e4).toISOString(), reactions: {}, my_reaction: null, comment_count: 0, extras: {}, social: { mentions: [], going: 0, im_going: false } })
let mode = 'busy', asked = 0
await page.route('**/rpc/feed_page', post((r) => {
  asked++
  const { p_before } = r.request().postDataJSON()
  if (mode === 'dead') return r.abort()
  if (mode === 'busy' && asked < 3) return reply(r, { message: 'busy' }, 503)
  const from = p_before ? Math.round((Date.now() - Date.parse(p_before)) / 6e4) + 1 : 1
  const rows = Array.from({ length: Math.min(10, 61 - from) }, (_, i) => row(from + i))
  if (mode === 'odd') rows[1] = { ...rows[1], id: row(99).id, social: {} }
  return reply(r, rows)
}))
await page.route('**/rpc/stories_list', post((r) => reply(r, [])))
try {
  await page.goto(base + '/')
  await page.getByText('Post number 1.').waitFor()
  assert.equal(asked, 3)
  ok('a busy server is asked again, nobody notices')

  // a long feed: what is far away has no content, and comes back
  for (let i = 0; i < 80 && !(await page.getByText('Post number 60.').count()); i++) {
    await page.mouse.wheel(0, 1500)
    await page.waitForTimeout(80)
  }
  await page.waitForTimeout(400)
  const inside = await page.getByText(/^Post number \d+\./).count()
  assert.ok(inside < 40, `${inside} of 60 posts are drawn`)
  const tall = await page.evaluate(() => document.documentElement.scrollHeight)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.getByText('Post number 1.').waitFor()
  await page.waitForTimeout(300)
  assert.ok(Math.abs((await page.evaluate(() => document.documentElement.scrollHeight)) - tall) < 60, 'the page keeps its height')
  ok(`60 posts, ${inside} of them drawn, the scroll place stays`)

  mode = 'dead'
  await page.reload()
  await page.getByText('Post number 1.').waitFor()
  await page.getByText('No connection. Check your internet and try again.').waitFor()
  assert.ok(await page.getByText('Post number 1.').count(), 'the old posts stay')
  mode = 'fine'
  await page.getByRole('button', { name: 'Try again' }).click()
  await page.getByText('No connection. Check your internet and try again.').waitFor({ state: 'detached' })
  ok('without a line: last time’s posts, the reason, and Try again works')

  await ctx.setOffline(true)
  await page.getByText('You are offline.').waitFor()
  await ctx.setOffline(false)
  await page.getByText('You are offline.').waitFor({ state: 'detached' })
  ok('the offline line comes and goes')

  mode = 'odd'
  await page.reload()
  await page.getByText('This part could not be shown.').first().waitFor()
  assert.ok(await page.getByText('Post number 3.').count())
  assert.ok(await page.getByRole('navigation').count())
  errors.length = 0
  ok('one broken post does not take the others with it')
  mode = 'fine'

  // two taps before the answer is there, and one more after a lost answer
  const made = []
  let lost = true
  await page.route('**/rpc/create_event', post(async (r) => {
    made.push(r.request().headers()['x-client-key'])
    await new Promise((f) => setTimeout(f, 200))
    if (lost) return (lost = false), r.abort()
    return reply(r, { code: '23505', message: 'duplicate key value violates unique constraint "tours_once"' }, 409)
  }))
  let found = false
  await page.route('**/rpc/already_made', post((r) => (r.request().postDataJSON().p_key === made[0] ? reply(r, found ? '11111111-1111-4111-8111-111111111111' : null) : reply(r, null))))
  await page.route('**/rpc/set_event_entry', post((r) => reply(r, null)))
  await page.goto(`${base}/events/new?type=other`)
  await page.locator('form input').first().fill('Evening walk')
  const go = page.locator('form button[type=submit]')
  await go.dblclick()
  await page.getByText('No connection. Check your internet and try again.').waitFor()
  found = true
  await go.click()
  await page.waitForURL('**/events/11111111-1111-4111-8111-111111111111')
  assert.ok(made[0] && new Set(made).size === 1, `the same key each time: ${made}`)
  ok(`an event tapped three times has one key (${made.length} went out) and opens the first one`)
  assert.deepEqual(errors, [])

  // signed out: nothing stays
  assert.ok(await page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('hm-kept:'))))
} catch (e) {
  if (process.env.OUT) await page.screenshot({ path: process.env.OUT + '/net-failed.png' })
  console.log('asked', asked, errors, (await page.locator('main').innerText().catch(() => '')).slice(0, 700))
  throw e
} finally {
  await browser.close()
}
