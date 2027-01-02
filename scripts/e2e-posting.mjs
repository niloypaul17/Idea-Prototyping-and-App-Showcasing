// Posting in the background, in a real browser: the window closes at once, a card shows how far it is on every page, a
// lost connection, a failed upload and a closed app are handled. Nothing is written to the live project: every call that
// would write is answered here. Run: npm run build, then
//   node scripts/e2e-posting.mjs [dist|url] [chrome|webkit]     with OUT=<folder> W=390 THEME=dark for pictures
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { webkit } from 'playwright-core'
import { launch, openContext, signedIn } from './lib/look.mjs'

const [target = 'dist', engine = 'chrome'] = process.argv.slice(2)
const { OUT, W = 390, H = 844, THEME = 'light' } = process.env
const user = await signedIn(), browser = engine === 'webkit' ? await webkit.launch() : await launch()
const { ctx, base } = await openContext(browser, { target, user, width: +W, height: +H, theme: THEME })
const page = await ctx.newPage(), errors = [], calls = []
page.on('pageerror', (e) => /due to access control checks/.test(e.message) || errors.push(e.message)) // Safari's words for a call cut off by closing the page
page.on('dialog', (d) => d.accept()) // "leave this page?"
const shot = (n) => OUT && page.screenshot({ path: join(OUT, `posting-${n}-${engine}-${W}-${THEME}.png`) })
const ok = (m) => console.log(`✔ ${engine} ${W} ${THEME}: ${m}`)
const cors = { 'access-control-allow-origin': '*' }
const reply = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) }).catch(() => {}) // the page may be gone
const post = (fn) => (r) => (r.request().method() === 'OPTIONS' ? r.fallback() : fn(r))
const gate = () => { let open; const shut = new Promise((f) => (open = f)); return { shut, open } }

let upload = gate(), scan = gate(), uploadStatus = 200, made = 0
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const row = (n, author = 'someone', words = `Older post ${n}`) => ({ id: id(n), author_id: author, author_name: 'Mitu Rahman', author_avatar: null, circle_id: circle, body: words, audience: 'community', status: 'published', reject_reason: '', media: [], created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 8e7).toISOString(), seen: false, reactions: {}, my_reaction: null, comment_count: 0, extras: {}, social: { mentions: [], going: 0, im_going: false, tour: null } })
let circle = ''
await page.route('**/rpc/feed_page', post((r) => { const q = r.request().postDataJSON(); circle ||= q.p_circle; return reply(r, q.p_post ? [row(+q.p_post.slice(-12), user.id, `My new post ${+q.p_post.slice(-12)}`)] : [901, 902, 903, 904, 905, 906].map((n) => row(n))) }))
const tale = (n, author) => ({ ...row(n, author), media: [{ kind: 'video', path: `x/${n}.mp4` }] })
await page.route('**/rpc/stories_list', post((r) => reply(r, [tale(801, 'a'), tale(802, 'b'), tale(803, user.id), tale(804, 'c'), tale(805, 'd')])))
for (const f of ['create_feed_post', 'create_story']) await page.route(`**/rpc/${f}`, post((r) => (calls.push([f]), reply(r, id(++made)))))
for (const f of ['attach_feed_media', 'set_post_extras', 'publish_unchecked', 'delete_feed_post']) await page.route(`**/rpc/${f}`, post((r) => (calls.push([f, r.request().postDataJSON().p_id]), reply(r, null))))
await page.route('**/storage/v1/object/list/feed-media', post((r) => reply(r, [{ name: '0.jpg' }])))
await page.route('**/storage/v1/object/feed-media', post((r) => (calls.push(['remove files', r.request().postDataJSON().prefixes[0].split('/').slice(1).join('/')]), reply(r, []))))
await page.route('**/storage/v1/object/feed-media/**', post(async (r) => (await upload.shut, reply(r, uploadStatus === 200 ? { Key: 'x', Id: 'x' } : { message: 'The bucket is full' }, uploadStatus))))
await page.route('**/functions/v1/feed-scan', post(async (r) => (calls.push(['scan', r.request().postDataJSON().post_id]), await scan.shut, reply(r, { status: 'published', reason: '' }))))
const has = (f, n) => calls.some(([a, b]) => a === f && b === (n && (f === 'remove files' ? `${id(n)}/0.jpg` : id(n))))
const until = async (fn, what) => { for (let i = 0; i < 100; i++, await page.waitForTimeout(100)) if (await fn()) return; assert.fail(`waited 10 s: ${what}`) }

const picture = Buffer.from(await page.evaluate(() => { const c = Object.assign(document.createElement('canvas'), { width: 900, height: 1200 }), x = c.getContext('2d'); x.fillStyle = '#e4572e'; x.fillRect(0, 0, 900, 1200); x.fillStyle = '#ffd6a5'; x.arc(450, 500, 260, 0, 7); x.fill(); return c.toDataURL('image/jpeg').split(',')[1] }), 'base64')
const card = page.locator('.posting-card'), box = page.getByRole('dialog')
async function write(words, photo = true) {
  await page.getByRole('button', { name: /What's on your mind/ }).first().click()
  if (photo) await box.locator('input[type=file]').first().setInputFiles([{ name: 'a.jpg', mimeType: 'image/jpeg', buffer: picture }])
  await box.locator('textarea').fill(words)
  if (photo) await box.locator('img').first().waitFor()
  await box.getByRole('button', { name: 'Post', exact: true }).click()
  await box.waitFor({ state: 'detached', timeout: 1500 })
}
const home = async () => { await page.goto(base + '/'); await page.getByText('Older post 901').waitFor() }

await home()
assert.equal(await page.locator('section[aria-label="Stories"] li').first().getByRole('button', { name: 'Add to your story' }).count(), 1)
ok('the + is the first thing of the stories, before my own and everybody else’s')

// ---- the window closes, the upload goes on, other pages can be used
await write('One')
await card.getByText('Sending your post').waitFor({ timeout: 1500 })
await write('Two', false)
await card.getByText('1 more after this.').waitFor()
assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0)
await page.waitForTimeout(400); await shot('sending')
if (engine === 'chrome') {
  await page.evaluate(readFileSync('node_modules/axe-core/axe.min.js', 'utf8'))
  const bad = await page.evaluate(async () => (await window.axe.run('.posting', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((v) => `${v.id}: ${v.nodes[0].target} ${v.nodes[0].any[0]?.message ?? ''}`))
  assert.deepEqual(bad, [])
}
await page.locator('a[href="/nearby"]:visible').first().click(); await page.waitForURL(/nearby/)
await card.getByText('Sending your post').waitFor()
await card.getByRole('button', { name: 'Make it small' }).click(); await page.locator('.posting-line').waitFor(); await page.waitForTimeout(300); await shot('line')
await page.getByRole('button', { name: 'Show the progress' }).click(); await card.waitFor()
ok('the window closes at once; the card stays on other pages and folds into a line')
await page.goBack(); await page.getByText('Older post 901').waitFor()
await page.mouse.move(+W / 2, +H / 2); await page.getByText('Older post 903').evaluate((e) => scrollBy(0, e.getBoundingClientRect().top - 200)); await page.waitForTimeout(300) // the head of the feed is out of sight
const mark = () => page.evaluate(() => [...document.querySelectorAll('p, span, div')].find((e) => e.childNodes.length === 1 && e.textContent.trim() === 'Older post 904')?.getBoundingClientRect().top)
const before = await mark()
upload.open()
await card.getByText('Haatmilao AI is checking it').first().waitFor()
await until(() => page.getByText('My new post 1').count(), 'my post is in the feed')
assert.ok(Math.abs((await mark()) - before) < 3, `what is being read stays where it is (${before} → ${await mark()})`)
await until(() => has('publish_unchecked', 2), 'the second one goes up while the first is being checked'); assert.ok(!has('scan', 2), 'words alone are not checked'); await shot('checking')
scan.open()
await until(async () => (await card.getByText('Your post is live').count()) === 2, 'both are live'); await shot('live')
await until(async () => !(await card.count()), 'the cards go away by themselves')
ok('two posts are sent one after the other, appear in the feed, and nothing jumps')

// ---- an upload that is refused
uploadStatus = 400
await write('Three')
await card.getByText('It was not posted').waitFor(); await card.getByText('The bucket is full').waitFor(); await shot('failed')
assert.ok(has('delete_feed_post', 3), 'nothing half-made is left')
uploadStatus = 200
await card.getByRole('button', { name: 'Try again' }).click()
await card.getByText('Your post is live').waitFor(); await card.getByRole('button', { name: 'Close' }).click()
ok('a refused upload says why, leaves nothing behind, and can be tried again')

// ---- no connection in the middle
upload = gate()
await write('Five'); await card.getByText('Sending your post').waitFor()
const n = made
await ctx.setOffline(true); await page.evaluate(() => window.dispatchEvent(new Event('offline')))
uploadStatus = 503; upload.open(); await page.waitForTimeout(1500)
assert.equal(await card.getByText('Sending your post').count(), 1, 'it waits')
uploadStatus = 200; await ctx.setOffline(false)
await card.getByText('Your post is live').waitFor({ timeout: 10000 }); assert.equal(made, n + 1); await card.getByRole('button', { name: 'Close' }).click()
ok('a lost connection: it goes on by itself')

// ---- the app is closed in the middle
upload = gate()
await write('Six'); await until(() => made === n + 2, 'started')
const cut = made
await page.waitForTimeout(300); await home()
await until(() => has('delete_feed_post', cut) && has('remove files', cut), 'the cut-off post is removed')
await until(async () => (await page.evaluate((k) => localStorage.getItem(k), `hm-unfinished:${user.id}`)) === '{}', 'the note is cleared')
upload.open()
ok('closing the app in the middle leaves no half-made post')

// ---- ten big photos: each sends a copy, its original and a small picture, and the small ones are refused
const noisy = Buffer.from(await page.evaluate(() => { const c = Object.assign(document.createElement('canvas'), { width: 1600, height: 1200 }), x = c.getContext('2d'), d = x.createImageData(1600, 1200); let k = 7; for (let i = 0; i < d.data.length; i++) d.data[i] = i % 4 === 3 ? 255 : (k = (k * 48271) % 2147483647) & 255; x.putImageData(d, 0, 0); return c.toDataURL('image/jpeg', 0.95).split(',')[1] }), 'base64')
assert.ok(noisy.length > 0.8 * 1048576, 'big enough to have an original')
const names = []; let ten
await page.route('**/storage/v1/object/feed-media/**', post((r) => (names.push(r.request().url().split('/').pop()), names.at(-1).includes('-s.') ? reply(r, { message: 'new row violates row-level security policy' }, 400) : reply(r, { Key: 'x', Id: 'x' }))))
await page.route('**/rpc/attach_feed_media', post((r) => ((ten = r.request().postDataJSON().p_media), reply(r, null))))
await page.getByRole('button', { name: /What's on your mind/ }).first().click()
await box.locator('input[type=file]').first().setInputFiles(Array.from({ length: 10 }, (_, i) => ({ name: `${i}.jpg`, mimeType: 'image/jpeg', buffer: noisy })))
await box.getByRole('button', { name: 'Post', exact: true }).click()
await card.getByText('Your post is live').waitFor({ timeout: 60000 })
assert.deepEqual([names.length, ten.length, ten.filter((m) => m.hd).length, ten.filter((m) => m.low).length], [30, 10, 10, 0])
ok('ten big photos go up with their originals, also when their small pictures are refused')
assert.deepEqual(errors, [])
await browser.close()
