// The feed and the stories as people see them, in a real browser: no photo is cut, small copies come first, a video waits
// for Play, links are asked for once, the bars stand still, the feed follows the one community switcher, and reactions on
// stories. Posts are made up here, nothing is written. About 40 seconds. Needs ffmpeg. Run:
//   node scripts/e2e-feed-look.mjs [dist|url]     W=1440 H=900 THEME=dark, OUT=<folder> for pictures
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launch, openContext, signedIn } from './lib/look.mjs'

const target = process.argv[2] ?? 'dist'
const { OUT, W = 390, H = 844, THEME = 'light' } = process.env
const dir = mkdtempSync(join(tmpdir(), 'hm-feed-')) // its own folder: two sizes of this test may run at the same time
const SIZES = { tall: [1080, 1920], up: [1200, 1600], wide: [1920, 1080], square: [1200, 1200], long: [2400, 700] }
const file = (n, ...how) => (execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...how, join(dir, n)]), readFileSync(join(dir, n)))
const pictures = Object.fromEntries(Object.entries(SIZES).map(([k, [w, h]]) => [k, file(`${k}.jpg`, '-f', 'lavfi', '-i', `testsrc2=size=${w}x${h}`, '-vf', 'drawbox=t=24:color=red', '-frames:v', '1', '-q:v', '5')]))
const clip = file('clip.mp4', '-f', 'lavfi', '-i', 'testsrc2=size=540x960:rate=30:duration=5', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart')

rmSync(dir, { recursive: true }) // all of it is in memory now

const user = await signedIn(), browser = await launch()
const { ctx, base } = await openContext(browser, { target, user, width: +W, height: +H, theme: THEME })
const page = await ctx.newPage(), errors = [], asked = [], links = [], given = []
page.on('pageerror', (e) => errors.push(e.message))
const shot = (n) => OUT && page.screenshot({ path: join(OUT, `feed-${n}-${W}-${THEME}.png`) })
const ok = (m) => console.log(`✔ ${W}x${H} ${THEME}: ${m}`)
const cors = { 'access-control-allow-origin': '*', 'accept-ranges': 'bytes' }
const reply = (r, body) => r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) })
const post = (fn) => (r) => (r.request().method() === 'OPTIONS' ? r.fallback() : fn(r))
// a file is called <kind>.jpg or v.mp4; "new" posts know the size and have a small copy
const media = (k, fresh) => (k === 'v' ? { path: `p/${fresh}/v.mp4`, kind: 'video', ...(fresh ? { low: `p/${fresh}/tall-s.jpg`, w: 540, h: 960 } : {}) } : { path: `p/${fresh}/${k}.jpg`, kind: 'photo', ...(fresh ? { low: `p/${fresh}/${k}-s.jpg`, w: SIZES[k][0], h: SIZES[k][1] } : {}) })
const row = (id, ks, fresh = 1, extras = {}, more = {}) => ({ id, author_id: 'someone', author_name: 'Nusrat Jahan', author_avatar: null, circle_id: 'c', body: id, audience: 'public', status: 'published', reject_reason: '', media: ks.map((k) => media(k, fresh)),
  created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 8e7).toISOString(), seen: false, reactions: {}, my_reaction: null, comment_count: 0, extras, social: { mentions: [], going: 0, im_going: false, tour: null }, ...more })
const posts = [row('tall', ['tall']), row('video', ['v']), row('wide', ['wide']), row('old', ['up'], 0), row('two', ['up', 'up']), row('mixed', ['up', 'wide', 'square']), row('five', ['wide', 'tall', 'square', 'up', 'v']), row('swipe', ['up', 'wide', 'long'], 1, { look: 'swipe' }), row('tape', ['up', 'wide'], 1, { look: 'tape' }), row('ticket', ['tall'], 1, { look: 'ticket' })]
let scopes = []
await page.route('**/rpc/feed_page', post((r) => (scopes.push(r.request().postDataJSON()), reply(r, posts))))
await page.route('**/rpc/stories_list', post((r) => reply(r, [row('s1', ['tall']), row('s2', ['v'], 2, {}, { my_reaction: 'love' }), row('mine', ['up'], 1, {}, { author_id: user.id, author_name: 'Mitu Rahman' })])))
await page.route('**/rpc/record_story_view', post((r) => reply(r, null)))
await page.route('**/rpc/story_viewers', post((r) => reply(r, [['a', 'Rafi Hasan', 'haha'], ['b', 'Arif Chowdhury', null]].map(([user_id, full_name, reaction]) => ({ user_id, full_name, avatar: null, reaction })))))
await page.route('**/rpc/react_feed', post((r) => (given.push(r.request().postDataJSON().p_kind), reply(r, null))))
await page.route('**/auth/v1/logout**', post((r) => r.fulfill({ status: 204, headers: cors })))
await page.route('**/object/sign/feed-media', post((r) => (r.request().postDataJSON().paths.some((x) => !x.startsWith('p/2/')) && links.push(r.request().postDataJSON().paths), reply(r, r.request().postDataJSON().paths.map((path) => ({ path, signedURL: `/object/sign/feed-media/${path}?token=x`, error: null }))))))
await page.route('**/object/sign/feed-media/**', (r) => {
  const n = new URL(r.request().url()).pathname.split('/').pop(), b = n === 'v.mp4' ? clip : pictures[n.replace(/(-s)?\.jpg$/, '')]
  asked.push(r.request().url().includes('/p/2/') ? `story ${n}` : n) // a video story moves on Home by itself; a post waits for Play
  const m = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range ?? ''), from = m ? +m[1] : 0, to = m?.[2] ? Math.min(+m[2], b.length - 1) : b.length - 1
  return r.fulfill({ status: m ? 206 : 200, body: b.subarray(from, to + 1), contentType: n === 'v.mp4' ? 'video/mp4' : 'image/jpeg', headers: { ...cors, ...(m ? { 'content-range': `bytes ${from}-${to}/${b.length}` } : {}) } })
})
// post n by its place in the list: a post far from the screen has no content, only its empty place (Windowed)
const seen = (n) => page.locator('div:has(> div > article) > div').nth(n)
try {
  await page.goto(base + '/')
  await seen(9).waitFor()
  assert.equal(asked.includes('v.mp4'), false, 'a video below the screen is not loaded')
  // ---- every photo whole
  for (const [n, p] of posts.entries()) {
    await seen(n).scrollIntoViewIfNeeded()
    const pics = seen(n).locator('.look-tile > :is(img, video):not(.look-soft), .look-whole :is(img, video):not(.look-soft)')
    await page.waitForFunction((e) => [...e.querySelectorAll('img:not(.look-soft)')].every((i) => i.loading !== 'lazy' || (i.complete && i.naturalWidth) || i.getBoundingClientRect().left > innerWidth), await seen(n).elementHandle(), { timeout: 8000 })
    await page.waitForTimeout(80)
    const boxes = await pics.evaluateAll((l) => l.map((e) => { const c = getComputedStyle(e); return { w: e.offsetWidth, h: e.offsetHeight, fit: c.objectFit, r: (e.naturalWidth || e.width || 1) / (e.naturalHeight || e.height || 1), tag: e.tagName, screen: innerHeight } }))
    assert.equal(boxes.length, p.media.length, p.id)
    for (const b of boxes) {
      if (b.tag === 'VIDEO') b.r = 540 / 960
      if (b.fit === 'cover') assert.ok(Math.abs(b.w / b.h / b.r - 1) < 0.03, `${p.id}: a photo of ${b.r.toFixed(2)} is cut to ${(b.w / b.h).toFixed(2)}`)
      assert.ok(b.h > 60 && b.h <= b.screen * 0.87, `${p.id}: ${Math.round(b.h)} px high`)
    }
    if (OUT) await seen(n).screenshot({ path: join(OUT, `post-${p.id}-${W}-${THEME}.png`) })
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, 'no sideways scroll')
  ok('ten posts, no photo is cut or taller than the screen')

  // ---- fast: small copies, no video before Play, one request for all links
  assert.deepEqual([...new Set(asked.filter((n) => !n.includes('-s.') && !n.startsWith('story') && n !== 'v.mp4'))], ['up.jpg'], 'only the old post without a small copy loads its big one')
  assert.ok(links.length <= 2, `links asked ${links.length} times`)
  await seen(1).scrollIntoViewIfNeeded()
  await seen(1).locator('video').evaluate((v) => ((v.muted = true), v.play()))
  assert.ok(asked.includes('v.mp4'), 'Play loads the video')
  const before = links.length
  await page.reload(); await seen(9).waitFor(); await page.waitForTimeout(500)
  assert.equal(links.length, before, 'the second visit has all its links already')
  ok('small copies first, the video waits until it is seen, links are asked for once and kept')

  // ---- the bars
  const phone = +W < 768
  if (phone) {
    const bar = page.locator('header').first()
    const at = () => bar.evaluate((e) => [getComputedStyle(e).position, e.getBoundingClientRect().top])
    await page.evaluate(() => scrollTo(0, 900)); await page.waitForTimeout(300)
    assert.deepEqual(await at(), ['fixed', 0])
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY), 'none', 'no bounce')
    assert.deepEqual(await page.locator('.app-bottom-nav a').evaluateAll((l) => l.map((a) => a.getAttribute('href'))), ['/', '/messages', '/nearby', '/games', '/events', '/me'])
    await page.getByRole('button', { name: 'Open menu' }).click()
    await page.getByRole('link', { name: 'Spare minutes' }).waitFor(); await shot('drawer')
    await page.keyboard.press('Escape'); await page.waitForTimeout(500)
  } else assert.deepEqual((await page.locator('aside nav a').evaluateAll((l) => l.map((a) => a.getAttribute('href')))).slice(0, 3), ['/', '/messages', '/me'])
  assert.equal(await page.locator('main select').count(), 0, 'one place to choose a community')
  scopes = []
  await page.getByRole('radio', { name: 'Following' }).click(); await page.waitForTimeout(200)
  await page.getByRole('radio', { name: 'Public' }).click(); await page.waitForTimeout(200)
  assert.deepEqual(scopes.map((s) => [s.p_scope, s.p_circle]), [['following', null], ['public', null]])
  ok('the bars, and the feed switch')

  // ---- stories
  await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(400); await shot('top')
  await page.getByRole('button', { name: "Nusrat Jahan's story" }).click()
  const view = page.locator('.st-view'), face = (n) => view.getByRole('button', { name: n, exact: true })
  await view.locator('.st-stage :is(img, video)').waitFor(); await page.waitForTimeout(900); await shot('story')
  const line = () => view.locator('.st-time i').first().evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a)
  const spot = await face('Haha').boundingBox()
  await page.mouse.move(spot.x + spot.width / 2, spot.y + 20); await page.mouse.down()
  await page.waitForTimeout(150); const from = await line(); await page.waitForTimeout(900)
  assert.ok((await line()) - from < 0.03, 'the story waits while a finger chooses')
  await page.mouse.up()
  await page.waitForTimeout(350); await shot('reaction')
  assert.deepEqual(given, ['haha'])
  assert.equal(await face('Haha').getAttribute('aria-pressed'), 'true')
  await page.waitForTimeout(500); assert.ok((await line()) > from + 0.02, 'and goes on after it')
  await face('Haha').focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(100)
  assert.deepEqual([given.length, await face('Haha').getAttribute('aria-pressed')], [2, 'false'], 'the same one again takes it back, also with the keyboard')
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(500)
  assert.equal(await face('Love').getAttribute('aria-pressed'), 'true', 'the one I gave before')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Watch your story' }).click()
  await view.getByRole('button', { name: /2 seen/ }).click()
  await view.getByText('Rafi Hasan').waitFor(); await page.waitForTimeout(300); await shot('mine')
  assert.equal(await view.getByRole('group', { name: 'Reactions' }).count(), 0, 'no reactions on my own story')
  await page.keyboard.press('Escape')
  ok('reactions on stories: slide, tap, keyboard, take back; the author sees who')

  // ---- signing out leaves no links behind
  assert.ok(await page.evaluate(() => localStorage.getItem('hm-media-links')))
  await page.goto(base + '/settings'); await page.getByRole('button', { name: 'Sign out' }).click()
  await page.waitForFunction(() => !Object.keys(localStorage).some((k) => k.startsWith('sb-') && k.endsWith('auth-token')), null, { timeout: 10000 })
  assert.equal(await page.evaluate(() => localStorage.getItem('hm-media-links')), null)
  ok('signing out forgets the links')
  assert.deepEqual(errors, [])
} catch (e) {
  if (OUT) await page.screenshot({ path: join(OUT, 'failed.png') })
  throw e
} finally {
  await browser.close()
}
