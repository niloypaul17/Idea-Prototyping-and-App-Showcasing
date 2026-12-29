// A game in a story, and the video preview on Home, in a real browser. Reads the live game "Firefly Jar"; nothing is written. Needs ffmpeg.
//   node scripts/e2e-story-game.mjs [dist|url]     W=375 H=812 THEME=dark LANG_UI=bn OUT=<folder for pictures>
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launch, openContext, signedIn } from './lib/look.mjs'

const { W = 375, H = 812, THEME = 'light', LANG_UI = 'en', OUT } = process.env
const clip = join(tmpdir(), `hm-peek-${W}.mp4`) // one each: two runs at the same time must not write the same file
if (!existsSync(clip)) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=360x640:rate=25:duration=7', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', clip])
const user = await signedIn(), browser = await launch(), ok = (m) => console.log(`✔ ${W} ${THEME} ${LANG_UI}: ${m}`)
const { data: [game] } = await user.db.from('hub_games').select('id, title').eq('status', 'approved').not('web_file', 'is', null).limit(1)
try {
  const { ctx, base } = await openContext(browser, { target: process.argv[2] ?? 'dist', user, width: +W, height: +H, theme: THEME, lang: LANG_UI })
  const page = await ctx.newPage(), errors = [], asked = []
  page.on('pageerror', (e) => errors.push(e.message))
  const shot = (n) => OUT && page.screenshot({ path: join(OUT, `game-${n}-${W}-${THEME}-${LANG_UI}.png`) })
  const cors = { 'access-control-allow-origin': '*', 'accept-ranges': 'bytes' }
  const json = (body) => (r) => (r.request().method() === 'OPTIONS' ? r.fallback() : r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) }))
  const tale = (id, name, kind, extras = {}) => ({ id, author_id: `a-${id}`, author_name: name, author_avatar: null, circle_id: 'c', body: '', audience: 'public', status: 'published', media: [{ path: `p/${id}/x.${kind === 'video' ? 'mp4' : 'jpg'}`, kind }], created_at: new Date(Date.now() - 6e4).toISOString(), expires_at: '2099-01-01T00:00:00Z', seen: false, extras, social: { mentions: [], going: 0, im_going: false, tour: null } })
  await page.route('**/rpc/stories_list', json([
    tale('v1', 'Nusrat Jahan', 'video'), tale('v2', 'Tanvir Ahmed', 'video', { blur: true }), tale('g1', 'Mitu Akter', 'photo', { event: { kind: 'game', ref: game.id, title: game.title } })]))
  for (const f of ['record_story_view', 'count_play']) await page.route(`**/rpc/${f}`, (r) => (r.request().method() === 'POST' && asked.push(f), json(null)(r)))
  await page.route('**/object/sign/feed-media', (r) => (r.request().method() === 'OPTIONS' ? r.fallback() : json(r.request().postDataJSON().paths.map((path) => ({ path, signedURL: `/object/sign/feed-media/${path}?token=x`, error: null })))(r)))
  const film = readFileSync(clip), pic = readFileSync('demo-games/cover.png'), films = new Set()
  await page.route('**/object/sign/feed-media/**', (r) => {
    const { pathname } = new URL(r.request().url())
    if (!pathname.endsWith('mp4')) return r.fulfill({ status: 200, contentType: 'image/png', headers: cors, body: pic })
    films.add(pathname.split('/').at(-2))
    const m = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range ?? ''), a = m ? +m[1] : 0, b = m?.[2] ? Math.min(+m[2], film.length - 1) : film.length - 1
    return r.fulfill({ status: m ? 206 : 200, contentType: 'video/mp4', body: film.subarray(a, b + 1), headers: { ...cors, ...(m ? { 'content-range': `bytes ${a}-${b}/${film.length}` } : {}) } })
  })

  // 1. the ticket of a video story plays
  await page.goto(`${base}/`)
  const peek = page.locator('.st-peek.is-on')
  await peek.waitFor()
  const at = () => peek.evaluate((v) => v.currentTime)
  const a = await at(); await page.waitForTimeout(700); const b = await at()
  assert.notEqual(a, b, 'the preview moves')
  assert.equal(await peek.evaluate((v) => v.muted), true, 'without sound')
  assert.deepEqual([await page.locator('.st-peek').count(), [...films]], [1, ['v1']], 'a blurred video has no preview and is not loaded')
  await page.waitForTimeout(400); await shot('tray')
  await page.waitForTimeout(3600)
  assert.ok((await at()) <= 4.5, 'only its first seconds')
  await page.evaluate(() => scrollTo(0, 1200)); await page.waitForTimeout(500)
  assert.equal(await peek.evaluate((v) => v.paused), true, 'out of sight it stops')
  await page.evaluate(() => scrollTo(0, 0))
  ok('a video story plays on its ticket, quietly, and stops out of sight')

  // 2. Play in the story starts the game: no second and third button
  await page.locator('.st-ticket').last().click()
  const play = page.locator(`.st-view a[href="/games/g/${game.id}"]`)
  await play.waitFor()
  assert.equal(await play.count(), 1)
  await play.click()
  await page.locator('iframe').waitFor()
  await page.waitForTimeout(2500); await shot('page')
  assert.equal(await page.locator('main svg.lucide-play, .page svg.lucide-play').count(), 0, 'no Play button beside the running game')
  const box = await page.locator('iframe').boundingBox()
  assert.ok(box.y >= 0 && box.y + box.height <= +H, 'the game is in view')
  assert.equal(asked.filter((x) => x === 'count_play').length, 1, 'counted once')
  ok('Play in a story starts the game itself')

  // 3. the card of a shared game has looks and colours, and takes stickers and words
  await page.locator('button:has(svg.lucide-square-pen)').last().click()
  await page.locator('[role=dialog] button:has(svg.lucide-book-image)').click()
  const looks = page.locator('[role=radiogroup]').first().getByRole('radio'), colours = page.locator('[role=radiogroup]').nth(1).getByRole('radio')
  await looks.first().waitFor()
  const src = () => page.locator('.st-stage img').first().getAttribute('src')
  for (let i = 0, before = await src(); i < await looks.count(); i++) {
    if (i) { await looks.nth(i).click(); for (let n = 0; (await src()) === before && n < 50; n++) await page.waitForTimeout(100); assert.notEqual(await src(), before, `look ${i + 1} is drawn`); before = await src() }
    await page.waitForTimeout(300); await shot(`look${i + 1}`)
  }
  assert.equal(await looks.count(), 4, 'a game with a cover has the picture look')
  const before = await src()
  await colours.nth(2).click(); await colours.nth(4).click()
  await page.waitForTimeout(1200)
  assert.notEqual(await src(), before)
  assert.equal(await colours.nth(4).getAttribute('aria-checked'), 'true')
  assert.ok(await page.locator('.st-stage img').first().evaluate((i) => i.complete && i.naturalWidth === 1080), 'the last choice is shown')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'nothing is wider than the screen')
  await shot('colour')
  ok('the card can be changed: 4 looks, 6 colours')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
