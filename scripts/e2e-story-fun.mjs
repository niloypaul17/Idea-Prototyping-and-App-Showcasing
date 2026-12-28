// The story tools and cards in a real browser: two fingers turn and enlarge, the bin, ways of writing, the pen, a poll, a
// question, a countdown; then watching, voting and answering. All answers of the server are made up: nothing is written.
//   node scripts/e2e-story-fun.mjs [dist|url]     ONLY=make|watch, OUT=<folder> W=390 H=844 THEME=dark HL=bn for pictures
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launch, openContext, signedIn } from './lib/look.mjs'

const { ONLY = 'make watch', OUT, W = 390, H = 844, THEME = 'light' } = process.env
const dir = join(tmpdir(), 'hm-story-fun')
mkdirSync(dir, { recursive: true })
const photo = join(dir, `photo-${process.pid}.jpg`)
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'gradients=size=1080x1920:c0=0x4f7a5a:c1=0x20364a:x0=0:y0=0:x1=0:y1=1920', '-frames:v', '1', photo])
const user = await signedIn(), browser = await launch(), errors = [], sent = {}
const { ctx, base } = await openContext(browser, { target: process.argv[2] ?? 'dist', user, width: +W, height: +H, theme: THEME })
const page = await ctx.newPage()
page.setDefaultTimeout(12000)
page.on('pageerror', (e) => errors.push(e.message))
const shot = (n) => OUT && page.screenshot({ path: join(OUT, `fun-${n}-${W}-${THEME}.png`) })
const ok = (m) => console.log(`✔ ${W}x${H}: ${m}`)
const cors = { 'access-control-allow-origin': '*' }
const reply = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) })
const post = (fn) => (r) => (r.request().method() === 'OPTIONS' ? r.fallback() : fn(r))
const cards = [
  { t: 'poll', x: 0.5, y: 0.34, s: 1, v: 'Cha or coffee before the exam?', o: ['Cha, always', 'Coffee'] },
  { t: 'question', x: 0.5, y: 0.58, s: 0.9, v: 'Ask me about first semester' },
  { t: 'countdown', x: 0.5, y: 0.16, s: 0.8, v: 'Mid-term', a: '2099-01-01T10:00' },
  { t: 'pen', x: 0.5, y: 0.5, s: 1, p: [{ c: 'coral', w: 2, d: '100 700 300 760 500 700 700 760 900 700' }] },
]
const tale = (id, author, extras, story) => ({ id, author_id: author, author_name: author === user.id ? 'Mitu Rahman' : 'Nusrat Jahan', author_avatar: null, circle_id: null, body: '', audience: 'public', status: 'published', media: [{ path: `p/${id}/photo.jpg`, kind: 'photo' }], created_at: new Date(Date.now() - 36e5).toISOString(), expires_at: '2099-01-01T00:00:00Z', seen: false, my_reaction: null, extras, social: { mentions: [], going: 0, im_going: false, story } })
await page.route('**/rpc/stories_list', post((r) => reply(r, [tale('s1', 'someone', { overlays: cards }, { answered: false }), tale('s2', 'someone', {}), tale('m1', user.id, { overlays: cards }, { answered: false, votes: [3, 1] })])))
await page.route('**/rpc/story_streak', post((r) => reply(r, { days: 4, today: false })))
await page.route('**/rpc/story_viewers', post((r) => reply(r, [{ user_id: 'u1', full_name: 'Rafi Hasan', avatar: null, reaction: 'love' }])))
await page.route('**/rpc/story_answers_of', post((r) => reply(r, [{ user_id: 'u1', kind: 'poll', choice: 0, body: '' }, { user_id: 'u1', kind: 'question', choice: null, body: 'Which teacher is the kindest?' }])))
await page.route('**/rpc/answer_story', post((r) => { const a = r.request().postDataJSON(); sent.answers = [...(sent.answers ?? []), a]; return reply(r, a.p_choice === null ? { voted: 1, votes: [3, 2], answered: true } : { voted: a.p_choice, votes: [3, 2], answered: false }) }))
await page.route('**/rpc/feed_page', post((r) => reply(r, [])))
await page.route('**/rpc/record_story_view', post((r) => reply(r, null)))
await page.route('**/rpc/storage_room', post((r) => reply(r, 9e8)))
await page.route('**/object/sign/feed-media', post((r) => reply(r, r.request().postDataJSON().paths.map((path) => ({ path, signedURL: `/object/sign/feed-media/${path}?token=x`, error: null })))))
await page.route('**/object/sign/feed-media/**', (r) => r.fulfill({ body: readFileSync(photo), contentType: 'image/jpeg', headers: cors }))
for (const f of ['create_story', 'attach_feed_media', 'set_post_extras']) await page.route(`**/rpc/${f}`, post((r) => ((sent[f] = r.request().postDataJSON()), reply(r, f === 'create_story' ? '11111111-1111-4111-8111-111111111111' : null))))
await page.route('**/functions/v1/feed-scan', post((r) => reply(r, { status: 'published', reason: '' })))
await page.route('**/storage/v1/object/feed-media/**', post((r) => reply(r, { Key: 'x', Id: 'x' })))

const cdp = await ctx.newCDPSession(page)
const touch = (type, ...p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p.map(([x, y], id) => ({ x, y, id })) })
const middle = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }
try {
  await page.goto(base + '/')
  if (ONLY.includes('make')) {
    await page.locator('input[type=file]').first().setInputFiles(photo)
    const ed = page.getByRole('dialog'), stage = ed.locator('.st-stage'), things = ed.locator('.st-movable')
    await stage.locator('img').waitFor()
    await ed.getByText('Share today and it is 5 days in a row').waitFor()
    await ed.getByRole('button', { name: 'Text', exact: true }).click()
    await ed.getByLabel('Words').fill('Sajek at dawn')
    await ed.getByRole('button', { name: 'Way of writing' }).click()
    // two fingers: one on the words, one far away from them
    const [x, y] = await middle(things.first())
    const far = [x + 100, y]
    await touch('touchStart', [x, y])
    await touch('touchStart', [x, y], far)
    for (const k of [0.25, 0.5, 0.75, 1]) await touch('touchMove', [x, y], [x + 100 + 20 * k, y + 60 * k])
    await touch('touchEnd')
    const style = await things.first().evaluate((e) => ({ r: parseFloat(getComputedStyle(e).rotate), s: parseFloat(e.style.fontSize) / 5 }))
    assert.ok(Math.abs(style.r - 26.6) < 2 && style.s > 1.75 && style.s < 2.05, `turned ${style.r}, size ${style.s}`)
    ok('two fingers turn and enlarge, the second one may be anywhere')
    await ed.getByRole('button', { name: 'Turn left' }).click()

    // a sticker, into the bin
    await ed.getByRole('button', { name: 'Stickers', exact: true }).click()
    await shot('stickers')
    await ed.getByRole('button', { name: 'Good morning' }).click()
    assert.equal(await things.count(), 2)
    const from = await middle(things.nth(1)), box = await stage.boundingBox(), bin = [box.x + box.width / 2, box.y + box.height - 38]
    await touch('touchStart', from)
    await touch('touchMove', [from[0], from[1] + 60])
    await ed.locator('.st-bin').waitFor()
    assert.equal(await ed.locator('.st-mid:not(.is-flat)').count(), 1, 'the line in the middle')
    await shot('moving')
    await touch('touchMove', bin)
    await ed.locator('.st-bin.is-over').waitFor()
    await touch('touchEnd')
    assert.equal(await things.count(), 1, 'the bin took it')
    ok('the middle shows a line, and the bin takes things away')

    await ed.getByRole('button', { name: 'Draw', exact: true }).click()
    await touch('touchStart', [box.x + 60, box.y + 380])
    for (let i = 1; i <= 12; i++) await touch('touchMove', [box.x + 60 + i * 18, box.y + 380 + (i % 2) * 24])
    await touch('touchEnd')
    assert.equal(await ed.locator('.st-stage > .st-pen polyline').count(), 1)
    await shot('pen')
    await ed.getByRole('button', { name: 'Draw', exact: true }).click()

    await ed.getByRole('button', { name: 'Ask', exact: true }).click()
    await shot('ask')
    await ed.getByRole('button', { name: 'Poll', exact: true }).click()
    await ed.getByRole('button', { name: 'Share', exact: true }).click()
    await ed.getByText('The poll needs a question and two answers.').waitFor()
    await ed.getByLabel('Your question').fill('Cha or coffee?')
    await ed.getByLabel('Answer 1', { exact: true }).fill('Cha')
    await ed.getByLabel('Answer 2', { exact: true }).fill('Coffee')
    await shot('poll')
    const poll = things.filter({ hasText: 'Cha or coffee?' }), at = await middle(poll)
    await touch('touchStart', at)
    await touch('touchMove', [at[0], at[1] + 40])
    await touch('touchMove', [at[0] + 3, at[1] + 90])
    await touch('touchEnd')
    await ed.getByRole('button', { name: 'Share', exact: true }).click()
    for (let i = 0; i < 80 && !sent.set_post_extras; i++) await page.waitForTimeout(100)
    const o = sent.set_post_extras.p_extras.overlays
    assert.deepEqual(o.map((x) => x.t).sort(), ['pen', 'poll', 'text'])
    const words = o.find((x) => x.t === 'text'), asked = o.find((x) => x.t === 'poll'), pen = o.find((x) => x.t === 'pen')
    assert.equal(words.f, 'label')
    assert.ok(words.r > 9 && words.r < 14 && asked.y > 0.5 && asked.x === 0.5, JSON.stringify([words, asked]))
    assert.deepEqual(asked.o, ['Cha', 'Coffee'])
    assert.match(pen.p[0].d, /^\d+ \d+( \d+ \d+)+$/)
    ok('everything placed goes to the server as it was made')
  }
  if (ONLY.includes('watch')) {
    const view = page.locator('.st-view'), filled = () => view.locator('.st-time i').first().evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a)
    await page.getByRole('button', { name: "Nusrat Jahan's story" }).click()
    await view.locator('.st-live').first().waitFor()
    assert.equal(await view.locator('.st-live').count(), 3)
    assert.equal(await view.getByText('%').count(), 0, 'no sums before voting')
    await shot('watch')
    await view.getByLabel('Your answer').focus()
    const a = await filled()
    await page.waitForTimeout(900)
    assert.ok((await filled()) - a < 0.02, 'the story waits while somebody writes')
    await view.getByLabel('Your answer').fill('Is it hard?')
    await view.getByRole('button', { name: 'Send' }).click()
    await view.getByText('Sent. Only the author reads it.').waitFor()
    await view.getByText('60%').waitFor()
    assert.equal(sent.answers[0].p_body, 'Is it hard?')
    await shot('answered')
    ok('a question is answered while the story waits')
    await view.getByRole('button', { name: 'Close' }).click()
    await page.getByRole('button', { name: "Nusrat Jahan's story" }).click()
    await view.getByRole('button', { name: 'Coffee' }).click()
    await view.getByText('40%').waitFor()
    assert.equal(sent.answers[1].p_choice, 1)
    ok('a vote shows the sums')
    await page.mouse.click(+W - 20, H / 2)
    await view.locator('.st-live').first().waitFor({ state: 'detached' })
    ok('the edge still opens the next story')
    await view.getByRole('button', { name: 'Close' }).click()
    await page.getByRole('button', { name: 'Watch your story' }).click()
    await view.getByText('75%').waitFor()
    assert.equal(await view.locator('.st-live button, .st-live input').count(), 0, 'I cannot vote on my own story')
    await view.getByRole('button', { name: /1 seen/ }).click()
    await view.getByText('Which teacher is the kindest?').waitFor()
    await shot('mine')
    ok('my own story shows who answered what')
  }
  assert.deepEqual(errors, [])
} catch (e) {
  await shot('failed')
  throw e
} finally {
  await browser.close()
}
