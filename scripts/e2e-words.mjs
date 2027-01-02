// Words on a background, in posts and stories, in a real browser. Nothing is written to the live project: every call that
// would write is answered here. Run: npm run build, then
//   node scripts/e2e-words.mjs [dist|url] [chrome|webkit]     with OUT=<folder> W=390 H=844 THEME=dark HL=bn for pictures
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { webkit } from 'playwright-core'
import { launch, openContext, signedIn } from './lib/look.mjs'

const [target = 'dist', engine = 'chrome'] = process.argv.slice(2)
const { OUT, W = 390, H = 844, THEME = 'light', HL } = process.env
const user = await signedIn(), browser = engine === 'webkit' ? await webkit.launch() : await launch()
const { ctx, base } = await openContext(browser, { target, user, width: +W, height: +H, theme: THEME, lang: HL })
const page = await ctx.newPage(), errors = []
page.on('pageerror', (e) => /due to access control checks/.test(e.message) || errors.push(e.message))
const shot = (n) => OUT && page.screenshot({ path: join(OUT, `words-${n}-${engine}-${W}-${THEME}${HL ?? ''}.png`) })
const ok = (m) => console.log(`✔ ${engine} ${W} ${THEME} ${HL ?? 'en'}: ${m}`)
const say = (en, bn) => (HL === 'bn' ? bn : en)
const reply = (r, body) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) }).catch(() => {})
const post = (fn) => (r) => (r.request().method() === 'OPTIONS' ? r.fallback() : fn(r))
const until = async (fn, what) => { for (let i = 0; i < 80; i++, await page.waitForTimeout(100)) if (await fn()) return; assert.fail(`waited 8 s: ${what}`) }

let made = 0, files = 0
const sent = []
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const photo = [{ kind: 'photo', path: 'x/bg.jpg', w: 900, h: 1200 }]
const LONG = 'The library is open until eight today, and the third floor has free seats next to the window. Bring your own charger because the sockets on the left side do not work. If you want to study for the maths exam together, write under this post and we meet at the stairs at four o clock.'.slice(0, 280)
const row = (n, body, extras = {}, media = []) => ({ id: id(n), author_id: 'someone', author_name: 'Mitu Rahman', author_avatar: null, circle_id: null, body, audience: 'public', status: 'published', reject_reason: '', media, created_at: new Date().toISOString(), expires_at: null, comment_count: 0, reactions: {}, my_reaction: null, extras })
const rows = [
  row(901, 'Tea at the lake at five?', { paper: 'rickshaw' }), row(902, LONG, { paper: 'nakshi' }), row(903, 'আজ বিকেলে কে কে চা খেতে যাবে? লেকের পাশে দেখা হবে।', { paper: '#ffd15c' }),
  row(904, 'My own photo is behind this', { paper: 'photo' }, photo), row(905, 'Read https://example.com #tea', { paper: 'rain' }), row(906, 'A newer app made this', { paper: 'somethingnew' }), row(907, 'a'.repeat(300), { paper: 'rain' }),
]
await page.route('**/rpc/feed_page', post((r) => { const q = r.request().postDataJSON(); return reply(r, q.p_post ? [row(1, 'x')] : q.p_before || q.p_offset ? [] : rows) }))
await page.route('**/rpc/stories_list', post((r) => reply(r, [])))
for (const f of ['create_feed_post', 'create_story']) await page.route(`**/rpc/${f}`, post((r) => reply(r, id(++made))))
await page.route('**/rpc/set_post_extras', post((r) => (sent.push(r.request().postDataJSON().p_extras), reply(r, null))))
for (const f of ['attach_feed_media', 'publish_unchecked', 'delete_feed_post']) await page.route(`**/rpc/${f}`, post((r) => reply(r, null)))
await page.route('**/storage/v1/object/list/feed-media', post((r) => reply(r, [{ name: '0.jpg' }])))
await page.route('**/storage/v1/object/feed-media/**', post((r) => (files++, reply(r, { Key: 'x', Id: 'x' }))))
await page.route('**/functions/v1/feed-scan', post((r) => reply(r, { status: 'published', reason: '' })))
await page.goto(base + '/')
const picture = Buffer.from(await page.evaluate(() => { const c = Object.assign(document.createElement('canvas'), { width: 900, height: 1200 }), x = c.getContext('2d'); x.fillStyle = '#f5ead0'; x.fillRect(0, 0, 900, 1200); x.fillStyle = '#e4572e'; x.arc(450, 500, 260, 0, 7); x.fill(); return c.toDataURL('image/jpeg').split(',')[1] }), 'base64')
await page.route('**/storage/v1/object/sign/feed-media', post((r) => reply(r, r.request().postDataJSON().paths.map((path) => ({ path, signedURL: `/object/sign/feed-media/${path}?token=x`, error: null })))))
await page.route('**/object/sign/feed-media/x/**', (r) => r.fulfill({ status: 200, contentType: 'image/jpeg', headers: { 'access-control-allow-origin': '*' }, body: picture }))
await page.reload()
// the feed empties posts far from the screen: find one by its words
const card = (n) => page.locator('article').filter({ hasText: rows[n].body.replace(/\s*#tea/, '').slice(0, 24) }), paper = (n) => card(n).locator('.paper')

const show = async (n) => { await until(async () => (await card(n).count()) > 0 || (await page.evaluate(() => scrollBy(0, 400)), false), `post ${n}`); await card(n).evaluate((e) => scrollBy(0, e.getBoundingClientRect().top - 90)); await page.waitForTimeout(250) }

// ---- in the feed
await paper(0).waitFor()
for (const n of [0, 1, 2, 3, 4]) {
  await show(n)
  const m = await paper(n).evaluate((e) => { const b = e.getBoundingClientRect(), q = document.createRange(); q.selectNodeContents(e.firstElementChild); const w = q.getBoundingClientRect(); return { b: [b.left, b.top, b.right, b.bottom], w: [w.left, w.top, w.right, w.bottom], h: b.height / b.width } })
  assert.ok(m.w[0] >= m.b[0] + 44 && m.w[1] >= m.b[1] + 60 && m.w[2] <= m.b[2] - 44 && m.w[3] <= m.b[3] - 60, `post ${n}: the words stay inside ${JSON.stringify(m)}`)
  assert.ok(m.h >= 0.99 && m.h < 2, `post ${n}: shape ${m.h}`)
  if (n === 3) {
    assert.equal(await card(3).locator('.look-one, .look-mosaic').count(), 0, 'the photo does not show twice')
    await until(() => paper(3).evaluate((e) => /bg\.jpg/.test(e.style.backgroundImage)), 'the photo is behind the words')
  }
  if (n === 4) assert.equal(await paper(4).locator('a').count(), 2, 'links still work')
  await shot(`feed${n}`)
}
for (const n of [5, 6]) (await show(n), assert.equal(await paper(n).count(), 0, 'an unknown background or long words: a normal post'))
assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, 'no sideways scroll')
ok('posts stand on their background, and the words stay inside')

// ---- write one
const box = page.getByRole('dialog').first(), send = () => box.getByRole('button', { name: say('Post', 'পোস্ট করুন'), exact: true })
const pick = (en, bn) => box.getByRole('button', { name: say(en, bn), exact: true })
const write = async () => { await page.evaluate(() => scrollTo(0, 0)); await page.getByRole('button', { name: say(/What's on your mind/, /কী ভাবছেন/) }).first().click(); await box.locator('textarea').waitFor() }
await write()
await box.locator('textarea').fill('Who wants tea')
await pick('Alpona', 'আলপনা').click()
await box.locator('.paper textarea').waitFor()
await page.keyboard.type(' today?')
assert.equal(await box.locator('.paper textarea').inputValue(), 'Who wants tea today?', 'writing goes on where it was')
await page.waitForTimeout(300); await shot('write')
if (engine === 'chrome') {
  await page.evaluate(readFileSync('node_modules/axe-core/axe.min.js', 'utf8'))
  assert.deepEqual(await page.evaluate(async () => (await window.axe.run('[role=dialog]', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((v) => `${v.id}: ${v.nodes[0].target} ${v.nodes[0].failureSummary}`)), [])
}
await box.locator('.paper textarea').fill('a'.repeat(281))
await until(async () => !(await box.locator('.paper').count()), 'too long: a normal field')
assert.equal(await box.locator('textarea').evaluate((e) => e === document.activeElement), true, 'still writing')
await box.locator('textarea').fill('Short again')
await box.locator('.paper').waitFor()
await box.locator('input[type=color]').evaluate((e) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, '#ffe9a8'); e.dispatchEvent(new Event('input', { bubbles: true })) })
await until(() => box.locator('.paper').evaluate((e) => getComputedStyle(e).color === 'rgb(0, 0, 0)'), 'black words on a light colour')
await box.locator('.paper textarea').fill('Line one\nLine two')
await send().click()
await until(() => sent.length === 1, 'sent'); assert.equal(sent[0].paper, '#ffe9a8'); assert.equal(files, 0, 'no file goes up for it')
ok('write on a drawing or a colour; long words go back to a normal post')

await page.waitForTimeout(600); await write()
await box.locator('textarea').fill('Behind this is my photo')
await box.locator('input[type=file]').last().setInputFiles([{ name: 'a.jpg', mimeType: 'image/jpeg', buffer: picture }])
await until(() => box.locator('.paper').evaluate((e) => /blob:/.test(e.style.backgroundImage)), 'the photo is behind'); await shot('photo')
await send().click()
await until(() => sent.length === 2, 'sent with a photo'); assert.equal(sent[1].paper, 'photo'); assert.ok(files > 0)
await page.waitForTimeout(600); await write()
await box.locator('textarea').fill('Only words')
await box.locator('input[type=file]').last().setInputFiles([{ name: 'a.jpg', mimeType: 'image/jpeg', buffer: picture }])
await until(() => pick('Your own photo', 'নিজের ছবি').getAttribute('aria-pressed').then((x) => x === 'true'), 'chosen')
await pick('No background', 'ব্যাকগ্রাউন্ড ছাড়া').click()
assert.equal(await box.locator('.paper').count(), 0); assert.equal(await box.locator('li img').count(), 0, 'its photo goes with it')
await box.getByRole('button', { name: say('Close', 'বন্ধ করুন') }).first().click(); await page.waitForTimeout(400)
ok('a photo of one’s own goes behind the words, and away again')

// ---- a story of words
await page.getByRole('button', { name: say('Add to your story', 'স্টোরিতে যোগ করুন') }).first().click()
await page.waitForTimeout(300); await shot('ask')
await page.getByRole('button', { name: say('Words', 'লেখা'), exact: true }).click()
const story = page.getByRole('dialog', { name: say('New story', 'নতুন স্টোরি') }), share = story.getByRole('button', { name: say('Share', 'শেয়ার'), exact: true })
await story.locator('textarea').waitFor()
await share.click()
await story.getByText(say('Write something first', 'আগে কিছু লিখুন')).waitFor()
await story.locator('textarea').fill('Exam is over.\nWho is free tonight?')
const first = await story.locator('img').first().getAttribute('src')
await story.getByRole('button', { name: say('River', 'নদী'), exact: true }).click()
await until(async () => (await story.locator('img').first().getAttribute('src')) !== first, 'another background')
await page.waitForTimeout(400); await shot('story')
assert.equal(await story.locator('textarea').inputValue(), 'Exam is over.\nWho is free tonight?', 'the words stay')
files = 0
assert.equal(await story.getByText(say('Write something first', 'আগে কিছু লিখুন')).count(), 0, 'the note is gone')
assert.deepEqual(await story.getByRole('button').evaluateAll((l) => l.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent)), [], 'no label is cut')
await share.click()
await until(() => sent.length === 3, 'the story is sent')
assert.deepEqual([sent[2].overlays.length, sent[2].overlays[0].v, sent[2].overlays[0].c], [1, 'Exam is over.\nWho is free tonight?', 'ink'], 'black words on the light river')
assert.ok(files > 0, 'the background goes up as its picture')
ok('a story of words: choose, write, change the background, share')
assert.deepEqual(errors, [])
console.log('all good')
await browser.close()
