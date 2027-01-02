// Looking at posts and stories with originals, in Chrome and in WebKit (Safari's engine). The posts are made up here
// and nothing is written. Needs the files of e2e-media.mjs. Run:
//   node scripts/e2e-full-media.mjs <folder with 0.jpg, 0-hd.jpg, 1.mp4> [dist|url] [chrome|webkit]
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { webkit } from 'playwright-core'
import { launch, openContext, signedIn } from './lib/look.mjs'

const [dir, target = 'dist', engine = 'chrome'] = process.argv.slice(2)
const user = await signedIn(), browser = engine === 'webkit' ? await webkit.launch() : await launch()
const { ctx, base } = await openContext(browser, { target, user, width: Number(process.env.W ?? 390), height: Number(process.env.H ?? 844), theme: process.env.THEME ?? 'light' })
const page = await ctx.newPage(), errors = [], asked = []
page.on('pageerror', (e) => errors.push(e.message))
const cors = { 'access-control-allow-origin': '*' }
const reply = (r, body) => r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) })
const post = (fn) => (r) => (r.request().method() === 'OPTIONS' ? r.fallback() : fn(r))
// sizes as every post since 25 Dec has them: without them the rows regroup once the photos are measured
const row = (id, all) => ({ id, author_id: 'someone', author_name: 'Test Person', author_avatar: null, circle_id: 'c', body: id, audience: 'public', status: 'published', reject_reason: '', media: all.map((m) => ({ w: 1600, h: 1200, ...m })),
  created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 8e7).toISOString(), seen: false, reactions: {}, my_reaction: null, comment_count: 0, extras: {}, social: { mentions: [], going: 0, im_going: false, tour: null } })
const photo = { path: 'p/0.jpg', kind: 'photo', hd: 'p/0-hd.jpg' }, video = { path: 'p/1.mp4', kind: 'video', hd: 'p/1-hd.mov' }
const gone = { path: 'p/2.jpg', kind: 'photo', hd: 'p/2-hd.jpg' }, broken = { path: 'p/3.jpg', kind: 'photo', hd: 'p/3-hd.jpg' }
await page.route('**/rpc/feed_page', post((r) => reply(r, [row('post', [photo, video, gone, broken])])))
await page.route('**/rpc/stories_list', post((r) => reply(r, [row('story', [video])])))
await page.route('**/rpc/record_story_view', post((r) => reply(r, null)))
// signing: the original of "gone" has been tidied away
await page.route('**/object/sign/feed-media', post((r) => reply(r, r.request().postDataJSON().paths.map((path) => (path.includes('2-hd') ? { path, signedURL: null, error: 'Either the object does not exist or you do not have access to it' } : { path, signedURL: `/object/sign/feed-media/${path}?token=x`, error: null })))))
await page.route('**/object/sign/feed-media/**', async (r) => {
  const n = new URL(r.request().url()).pathname.split('/').pop()
  asked.push(n)
  if (n === '3-hd.jpg' || n === '1-hd.mov') return r.fulfill({ body: 'not a picture', contentType: 'image/jpeg' }) // cannot be opened here
  const b = readFileSync(join(dir, n.replace(/^[23]/, '0')))
  const range = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range ?? '')
  const from = range ? +range[1] : 0, to = range?.[2] ? Math.min(+range[2], b.length - 1) : b.length - 1
  return r.fulfill({ status: range ? 206 : 200, body: b.subarray(from, to + 1), contentType: n.endsWith('mp4') ? 'video/mp4' : 'image/jpeg', headers: { 'accept-ranges': 'bytes', ...(range ? { 'content-range': `bytes ${from}-${to}/${b.length}` } : {}) } })
})
const picture = (n) => page.waitForFunction((x) => { const i = document.querySelector('.full-slide:not([inert]) > img, .full-slide:not([inert]) video[data-on]'); return i && (i.currentSrc || i.src).includes(x) && (i.naturalWidth || i.videoWidth) > 0 }, n, { timeout: 15000 })

await page.goto(base + '/')
await page.getByRole('button', { name: 'Open the photo 1' }).waitFor()
await page.waitForTimeout(800)
assert.ok(!asked.some((n) => n.includes('-hd')), 'the feed loads no originals')
assert.equal(await page.locator('.look-mosaic .look-tile').count(), 4)
const shot = (n) => process.env.OUT && page.screenshot({ path: join(process.env.OUT, `${n}-${engine}-${process.env.W ?? 390}.png`) })
await page.getByRole('button', { name: 'Open the video 2' }).scrollIntoViewIfNeeded()
await shot('feed')
await page.getByRole('button', { name: 'Open the photo 1' }).click()
await picture('0-hd.jpg')
assert.equal(await page.evaluate(() => document.querySelector('.full-slide:not([inert]) > img').naturalWidth), 4032)
await shot('full')
console.log(`✔ ${engine}: a tap opens the original over the whole screen`)
await page.getByRole('button', { name: 'Next' }).click()
if (process.env.VIDEO !== 'no') await picture('1.mp4')
await page.getByRole('button', { name: 'Next' }).click()
await picture('2.jpg')
await page.getByRole('button', { name: 'Next' }).click()
await picture('3.jpg')
assert.ok(asked.includes('3-hd.jpg'))
console.log(`✔ ${engine}: an original that is gone or cannot be opened: the copy shows`)
await page.keyboard.press('Escape')
await page.locator('.full-media').waitFor({ state: 'detached' })
await page.getByRole('button', { name: 'Open the video 2' }).click()
await page.locator('.full-media').waitFor()
await page.getByRole('button', { name: 'Close', exact: true }).click()
await page.locator('.full-media').waitFor({ state: 'detached' })

// an iPhone refuses to start sound by itself
await page.evaluate(() => { const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { return this.muted ? play.call(this) : Promise.reject(new DOMException('x', 'NotAllowedError')) } })
await page.getByRole('button', { name: "Test Person's story" }).click()
if (process.env.VIDEO !== 'no') {
  await page.getByRole('button', { name: 'Turn sound on' }).waitFor()
  await shot('story')
  await page.getByRole('button', { name: 'Turn sound on' }).click()
  assert.deepEqual(await page.evaluate(() => { const v = document.querySelector('.st-stage video'); return [v.muted, v.paused] }), [false, false])
  console.log(`✔ ${engine}: a story video starts silent when it must, and a tap brings the sound`)
}
assert.deepEqual(errors, [])
await browser.close()
