// A film of 130 seconds and about 105 MB in a real browser: it is copied and cut on the phone, sent in parts, goes on after
// a broken line, and plays as one video in the feed, over the whole screen and as a story. Nothing is written to the live
// project: every call that would write is answered here. Needs ffmpeg. Run: npm run build, then
//   node scripts/e2e-long-video.mjs [dist|url]     with OUT=<folder> W=390 THEME=dark HL=bn for pictures; ONLY=send or ONLY=look for one half (look needs the files of a send before)
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launch, openContext, signedIn } from './lib/look.mjs'

const [target = 'dist'] = process.argv.slice(2)
const { OUT, W = 390, H = 844, THEME = 'light', ONLY = '' } = process.env
const dir = join(tmpdir(), 'hm-long-video')
mkdirSync(dir, { recursive: true })
const film = join(dir, 'film-130.mov')
if (!existsSync(film))
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=540x960:rate=30:duration=130', '-f', 'lavfi', '-i', 'sine=duration=130', '-vf', 'noise=alls=12:allf=t', '-c:v', 'libx264', '-preset', 'ultrafast', '-b:v', '6500k', '-maxrate', '7M', '-bufsize', '7M', '-g', '60', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-metadata', 'location=+23.8103+090.4125/', film])
const seconds = (f) => +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString()
const user = await signedIn(), browser = await launch()
const { ctx, base } = await openContext(browser, { target, user, width: +W, height: +H, theme: THEME })
const page = await ctx.newPage(), errors = [], sent = [], asked = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => /video copy|Content Security/.test(m.text()) && errors.push(m.text()))
const ok = (m) => console.log(`✔ ${m}`)
const shot = (n) => OUT && page.screenshot({ path: join(OUT, `long-${n}-${W}-${THEME}.png`) })
const cors = { 'access-control-allow-origin': '*' }
const reply = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) })
const post = (fn) => (r) => (r.request().method() === 'OPTIONS' ? r.fallback() : fn(r))
const until = async (fn, what, s = 20) => { for (let i = 0; i < s * 10; i++, await page.waitForTimeout(100)) if (await fn()) return; assert.fail(`waited ${s} s: ${what}`) }
const ID = '00000000-0000-4000-8000-000000000001', kept = join(dir, 'media.json')
let media = existsSync(kept) ? JSON.parse(readFileSync(kept, 'utf8')) : [], made = 0, broken = 0
const row = (id) => ({ id, author_id: 'someone', author_name: 'Nusrat Jahan', author_avatar: null, circle_id: null, body: 'The whole programme', audience: 'public', status: 'published', reject_reason: '', media, created_at: new Date().toISOString(), expires_at: '2099-01-01T00:00:00Z', seen: false, reactions: {}, my_reaction: null, comment_count: 0, extras: {}, social: { mentions: [], going: 0, im_going: false, tour: null } })
let look = false
await page.route('**/rpc/feed_page', post((r) => reply(r, look ? [row(ID)] : [])))
await page.route('**/rpc/stories_list', post((r) => reply(r, look ? [row('s1')] : [])))
await page.route('**/rpc/record_story_view', post((r) => reply(r, null)))
await page.route('**/rpc/storage_room', post((r) => reply(r, 9e8)))
await page.route('**/rpc/create_feed_post', post((r) => (made++, reply(r, ID))))
await page.route('**/rpc/attach_feed_media', post((r) => ((media = r.request().postDataJSON().p_media), reply(r, null))))
await page.route('**/functions/v1/feed-scan', post((r) => reply(r, { status: 'pending', reason: '', queued: true })))
await page.route('**/storage/v1/object/feed-media/**', post(async (r) => {
  const name = r.request().url().split('/').pop()
  if (name === '0-hd-2.mov' && !broken++) return r.abort('connectionreset')
  sent.push(name)
  const body = r.request().postDataBuffer(), from = body.indexOf('\r\n\r\n', body.indexOf('filename=')) + 4
  writeFileSync(join(dir, name), body.subarray(from, body.lastIndexOf('\r\n--')))
  return reply(r, { Key: name, Id: name })
}))
await page.route('**/object/sign/feed-media', post((r) => reply(r, r.request().postDataJSON().paths.map((path) => ({ path, signedURL: `/object/sign/feed-media/${path}?token=x`, error: null })))))
await page.route('**/object/sign/feed-media/**', (r) => {
  const n = new URL(r.request().url()).pathname.split('/').pop(), b = readFileSync(join(dir, n)), m = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range ?? '')
  asked.push(n)
  const from = m ? +m[1] : 0, to = m?.[2] ? Math.min(+m[2], b.length - 1) : b.length - 1
  return r.fulfill({ status: m ? 206 : 200, body: b.subarray(from, to + 1), contentType: n.endsWith('jpg') ? 'image/jpeg' : n.endsWith('mov') ? 'video/quicktime' : 'video/mp4', headers: { ...cors, 'accept-ranges': 'bytes', ...(m ? { 'content-range': `bytes ${from}-${to}/${b.length}` } : {}) } }).catch(() => {})
})

await page.goto(base + '/')
if (ONLY !== 'look') {
  const t0 = Date.now()
  await page.getByRole('button', { name: /What's on your mind/ }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('input[type=file]').first().setInputFiles(film)
  await dialog.locator('textarea').fill('long')
  await dialog.getByRole('button', { name: 'Post', exact: true }).click()
  await page.getByText('Being checked').waitFor({ timeout: 90000 }).catch(async (e) => { console.log(await page.locator('.posting').innerText(), sent, errors); throw e })
  await shot('checking')
  console.log(`  copied, cut and sent in ${((Date.now() - t0) / 1000).toFixed(0)} s: ${sent.map((n) => `${n} ${(readFileSync(join(dir, n)).length / 1048576).toFixed(1)} MB, ${n.endsWith('jpg') ? '' : seconds(join(dir, n)).toFixed(2) + ' s'}`).join('; ')}`)
  writeFileSync(kept, JSON.stringify(media))
  assert.equal(new Set(sent).size, sent.length, 'after the broken line nothing is sent twice')
  assert.equal(made, 1, 'and it is the same post')
  const [m] = media, names = (l) => l.map((x) => x.p.split('/').pop())
  assert.ok(m.parts?.length >= 2 && m.hdParts?.length >= 3, 'copy and original are in parts')
  assert.deepEqual([...names(m.parts), ...names(m.hdParts), m.low.split('/').pop()].sort(), [...sent].sort())
  assert.deepEqual([m.path, m.hd, m.w, m.h], [m.parts[0].p, m.hdParts[0].p, 540, 960])
  for (const l of [m.parts, m.hdParts]) {
    assert.ok(Math.abs(l.reduce((n, x) => n + x.s, 0) - 130) < 0.2, 'all 130 seconds are there')
    for (const x of l) assert.ok(Math.abs(seconds(join(dir, x.p.split('/').pop())) - x.s) < 0.15, `${x.p}: as long as it says`)
  }
  for (const n of sent) assert.ok(readFileSync(join(dir, n)).length < 48 * 1048576 && !readFileSync(join(dir, n)).includes('23.8103'), `${n}: fits, and has no place`)
  assert.deepEqual(errors, [])
  ok('a long film goes up in parts, goes on after a broken line, and nothing is sent twice')
}

if (ONLY === 'send') { await browser.close(); process.exit() }

look = true
await page.goto(base + '/')
const post1 = page.locator('.parts').first(), on = post1.locator('video[data-on]')
await post1.waitFor()
await post1.scrollIntoViewIfNeeded()
await until(() => on.evaluate((v) => v.currentTime > 0.5 && !v.paused && v.muted), 'it starts by itself, without sound')
assert.ok(!asked.some((n) => /-2\.|hd/.test(n)), `before a tap only the first part is loaded: ${asked}`)
await shot('feed')
await post1.getByRole('button', { name: 'Turn sound on' }).click()
await until(() => on.evaluate((v) => !v.paused && !v.muted), 'it plays with sound')
await until(() => asked.includes('0-2.mp4'), 'after a tap the second part is made ready')
const first = media[0].parts[0].s, line = post1.locator('input[type=range]')
const to = (el, s) => el.evaluate((e, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })) }, String(s))
await to(line, first - 1.5)
await until(() => on.evaluate((v, f) => Number(v.dataset.from) > 0 && v.currentTime > 0.4 && !v.paused && Math.abs(Number(v.dataset.from) - f) < 0.01, first), 'the second part follows by itself')
const at = Number(await line.inputValue())
assert.ok(at > first && at < first + 5, `one time line: ${at}`)
await to(line, 3)
await until(() => on.evaluate((v) => Number(v.dataset.from) === 0 && v.currentTime > 3.3 && v.currentTime < 8 && !v.paused), 'back to the first part, still playing')
await post1.locator('.parts-bar button').first().click()
await until(() => post1.evaluate((b) => [...b.querySelectorAll('video')].every((v) => v.paused)), 'pause stops both')
ok('the feed plays the parts as one film, with one line to move along')
await to(line, 129)
await until(async () => Number(await line.inputValue()) >= 129, 'near the end')
await post1.locator('.parts-bar button').first().click()
await until(() => post1.evaluate((b) => !b.dataset.playing), 'the end')

await page.getByRole('button', { name: /full quality/ }).first().click()
const big = page.locator('.full-media .parts')
await big.waitFor()
await until(() => big.locator('video[data-on]').evaluate((v) => v.currentSrc.includes('-hd') && v.currentTime > 0.3), 'the original in parts plays over the whole screen')
const box = await big.locator('video[data-on]').boundingBox()
assert.ok(box.height <= +H + 1 && box.width <= +W + 1, `fits the screen: ${JSON.stringify(box)}`)
await shot('full')
ok('over the whole screen the untouched original plays, in parts too')
await page.getByRole('button', { name: 'Close', exact: true }).click()

await page.getByRole('button', { name: "Nusrat Jahan's story" }).click()
const tale = page.locator('.st-stage .parts video[data-on]')
await until(() => tale.evaluate((v) => v.currentTime > 0.5), 'the story plays')
await shot('story')
const filled = () => page.evaluate(() => { const b = document.querySelector('.st-view .parts video[data-on]'); return (Number(b.dataset.from) + b.currentTime) / Number(b.dataset.total) })
assert.ok((await filled()) < 0.1, 'the line at the top counts the whole film')
assert.deepEqual(errors, [])
ok('a long film as a story')
await browser.close()
