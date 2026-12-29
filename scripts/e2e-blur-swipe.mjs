// In a real browser: what the AI saw nudity in is blurred until a tap (posts and stories), a swipe down closes a photo and a story,
// the crop window of the profile photo and the cover, the sun of "My story" in its middle, and the bounce of the page without
// jumps. All answers of the server are made up: nothing is written.
//   node scripts/e2e-blur-swipe.mjs [dist|url]     ONLY=feed|crop for one half, OUT=<folder> W=390 H=844 THEME=dark for pictures
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launch, openContext, signedIn } from './lib/look.mjs'

const { ONLY = 'feed crop', OUT, W = 390, H = 844, THEME = 'light' } = process.env
const dir = join(tmpdir(), 'hm-blur')
mkdirSync(dir, { recursive: true })
const photo = join(dir, `photo-${process.pid}.jpg`)
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=900x1200', '-frames:v', '1', photo])
const user = await signedIn(), browser = await launch(), errors = [], calls = []
const { ctx, base } = await openContext(browser, { target: process.argv[2] ?? 'dist', user, width: +W, height: +H, theme: THEME })
const page = await ctx.newPage()
page.setDefaultTimeout(12000)
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => /Content Security/.test(m.text()) && errors.push(m.text()))
const shot = (n) => OUT && page.screenshot({ path: join(OUT, `blur-${n}-${W}-${THEME}.png`) })
const ok = (m) => console.log(`✔ ${W}x${H}: ${m}`)
const cors = { 'access-control-allow-origin': '*' }
const reply = (r, body) => r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) })
const post = (fn) => (r) => (r.request().method() === 'OPTIONS' ? r.fallback() : fn(r))
const row = (id, author, extras) => ({ id, author_id: author, author_name: author === user.id ? 'Mitu Rahman' : 'Nusrat Jahan', author_avatar: null, circle_id: null, body: `Words of ${id}`, audience: 'public', status: 'published', reject_reason: '', media: [{ path: `p/${id}/0.jpg`, kind: 'photo', w: 900, h: 1200 }], created_at: new Date().toISOString(), expires_at: '2099-01-01T00:00:00Z', seen: false, reactions: {}, my_reaction: null, comment_count: 0, extras, social: { mentions: [], going: 0, im_going: false } })
await page.route('**/rpc/feed_page', post((r) => reply(r, [row('marked', 'someone', { blur: 'sexual', checked: '2026-12-28' }), row('mine', user.id, { blur: 'sexual' }), row('plain', 'someone', {}), row('more', 'someone', {})])))
await page.route('**/rpc/stories_list', post((r) => reply(r, [row('s1', 'someone', { blur: 'sexual' }), row('s2', 'someone', {})])))
await page.route('**/rpc/record_story_view', post((r) => reply(r, null)))
await page.route('**/object/sign/feed-media', post((r) => reply(r, r.request().postDataJSON().paths.map((path) => ({ path, signedURL: `/object/sign/feed-media/${path}?token=x`, error: null })))))
await page.route('**/object/sign/feed-media/**', (r) => r.fulfill({ body: readFileSync(photo), contentType: 'image/jpeg', headers: cors }))
await page.route('**/storage/v1/object/avatars/**', post((r) => { const b = r.request().postDataBuffer(), at = b.indexOf(Buffer.from([0xff, 0xd8, 0xff])); calls.push(b.subarray(at)); return reply(r, { Key: 'x', Id: 'x' }) }))
await page.route('**/rest/v1/profiles?*', (r) => (r.request().method() === 'PATCH' ? r.fulfill({ status: 204, headers: cors }) : r.fallback()))

const cdp = await ctx.newCDPSession(page)
const touch = (type, ...p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p.map(([x, y], id) => ({ x, y, id })) })
async function swipe(x, y, by, steps = 8, pause = 16) {
  await touch('touchStart', [x, y])
  for (let i = 1; i <= steps; i++) { await touch('touchMove', [x, y + (by * i) / steps]); await page.waitForTimeout(pause) }
  await page.waitForTimeout(150) // stands still: the distance decides, not the speed
  await touch('touchEnd')
}
/** width and height in a JPEG */
const jpeg = (b) => { for (let i = 2; i < b.length; i += 2 + b.readUInt16BE(i + 2)) if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xc2) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)] }
try {
  if (ONLY.includes('feed')) {
    await page.goto(base + '/')
    const card = (id) => page.locator('article').filter({ hasText: `Words of ${id}` })
    await card('plain').first().waitFor()
    const off = await page.evaluate(() => { const m = (q) => { const b = document.querySelector(q).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2] }; const a = m('.add-sun'), b = m('.add-rays'); return Math.hypot(a[0] - b[0], a[1] - b[1]) })
    assert.ok(off < 0.6, `the rays are ${off} px beside the sun`)
    ok('the sun of My story stands in the middle of its rays')
    await shot('home')

    // the bounce: every step of the way back is smaller than the one before (no corner), and it ends at 0
    const watch = () => page.evaluate(() => new Promise((done) => {
      const el = document.querySelector('main > div:last-child'), all = []
      const look = () => { const m = getComputedStyle(el).transform; all.push(m === 'none' ? 0 : new DOMMatrix(m).f); if (all.length < 150) requestAnimationFrame(look); else done(all) }
      look()
    }))
    let path = watch()
    await swipe(W / 2, 300, 200, 10)
    const ys = await path, top = ys.indexOf(Math.max(...ys)), way = ys.slice(top)
    assert.ok(ys[top] > 30, `the page gives: ${ys[top]}`)
    assert.ok(way.every((y, i) => !i || y <= way[i - 1] + 0.5) && way.every((y) => y > -0.5), `goes straight back: ${way.map(Math.round)}`)
    const steps = way.slice(1).map((y, i) => way[i] - y), first = steps.find((s) => s > 0.01)
    assert.ok(first < Math.max(...steps) * 0.8, `starts gently: ${steps.slice(0, 12).map(Math.round)}`)
    ok(`the page gives (${Math.round(ys[top])} px) and comes back in one smooth way`)

    // a flick that runs into the top goes on there; this browser has no momentum of its own, so the page is moved like one
    const flick = (steps) => page.evaluate(async (all) => {
      dispatchEvent(new TouchEvent('touchmove', { touches: [new Touch({ identifier: 1, target: document.body, clientX: 9, clientY: 9 })] }))
      for (const y of all) { scrollTo(0, y); await new Promise(requestAnimationFrame) }
    }, steps)
    path = watch()
    await flick([600, 0])
    assert.ok((await path).every((y) => y === 0), 'a jump (a new page) gives no bounce')
    path = watch()
    await flick([300, 270, 241, 213, 186, 160, 135, 111, 88, 66, 45, 25, 6, 0])
    const fl = await path, peak = fl.indexOf(Math.max(...fl))
    assert.ok(fl[peak] > 20 && fl[peak] < 100 && Math.abs(fl.at(-1)) < 0.5, `flick: ${fl.map(Math.round)}`)
    assert.ok(fl.slice(peak).every((y, i, a) => !i || y <= a[i - 1] + 0.5), `flick comes back straight: ${fl.map(Math.round)}`)
    ok(`a flick into the end gives ${Math.round(fl[peak])} px and comes back`)

    const seen = card('marked')
    await seen.getByText('Tap to see it').waitFor()
    assert.equal(await seen.locator('[inert] img').count() > 0, true)
    assert.equal(await seen.getByText('AI checked').count(), 0)
    await seen.scrollIntoViewIfNeeded()
    await shot('post')
    await seen.getByRole('button', { name: /May show nudity/ }).click()
    await seen.getByRole('button', { name: 'Open the photo' }).waitFor()
    assert.equal(await card('mine').getByText('Tap to see it').count(), 0)
    await card('mine').getByText('Others see this blurred until they tap it, because it may show nudity.').waitFor()
    ok('a marked post is blurred until the tap; its author sees it, and why')

    const full = page.locator('.full-media')
    await card('plain').getByRole('button', { name: 'Open the photo' }).first().click()
    await full.locator('img').waitFor()
    await swipe(W / 2, 300, 60)
    await page.waitForTimeout(400)
    assert.equal(await full.evaluate((e) => getComputedStyle(e).transform === 'none' || new DOMMatrix(getComputedStyle(e).transform).f === 0), true, 'a short one springs back')
    await swipe(W / 2, 300, 260)
    await full.waitFor({ state: 'detached' })
    ok('a swipe down closes the photo, a short one does not')

    const view = page.locator('.st-view')
    await page.evaluate(() => scrollTo(0, 0))
    await page.getByRole('button', { name: "Nusrat Jahan's story" }).click()
    await view.getByText('Tap to see it').waitFor()
    await page.waitForTimeout(700)
    assert.equal(await view.locator('.st-stage').count(), 0)
    assert.equal(await view.locator('.st-time i').first().evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a), 0, 'its time does not run')
    await shot('story')
    await view.getByRole('button', { name: /May show nudity/ }).click()
    await view.locator('.st-stage > img').waitFor()
    ok('a marked story waits, blurred, for the tap')
    await swipe(W - 30, 300, 260)
    await view.waitFor({ state: 'detached' })
    ok('a swipe down closes the story')
  }
  if (ONLY.includes('crop')) {
    await page.goto(base + '/me')
    await page.getByRole('button', { name: 'Edit profile' }).first().click()
    const edit = page.getByRole('dialog', { name: 'Edit profile' }), crop = page.locator('dialog[open]')
    const pick = () => crop.locator('[data-crop] img').evaluate((e) => { const f = e.parentElement.getBoundingClientRect(), b = e.getBoundingClientRect(); return { left: b.x - f.x, top: b.y - f.y, w: b.width / f.width, covers: b.x <= f.x + 1 && b.y <= f.y + 1 && b.right >= f.right - 1 && b.bottom >= f.bottom - 1 } })
    for (const [what, input, want] of [['photo', 'input[type=file][hidden]', 1], ['cover', 'label input[type=file]', 2]]) {
      await edit.locator(input).setInputFiles(photo)
      const use = crop.getByRole('button', { name: 'Use this photo' })
      await use.waitFor()
      await page.waitForFunction(() => document.querySelector('dialog[open] button:last-child:not([disabled])'))
      const f = await crop.locator('[data-crop]').boundingBox(), a = await pick()
      assert.ok(Math.abs(f.width / f.height - want) < 0.02 && a.covers, `${what}: ${f.width}x${f.height}`)
      const [x, y] = [f.x + f.width / 2, f.y + f.height / 2]
      await touch('touchStart', [x, y]); await touch('touchMove', [x, y + 20]); await touch('touchMove', [x, y + 900]); await touch('touchEnd')
      const b = await pick()
      assert.ok(b.covers && Math.abs(b.top) < 1, `${what}: pulled to its top edge, not further (${b.top})`)
      await touch('touchStart', [x - 40, y], [x + 40, y]); await touch('touchMove', [x - 60, y], [x + 60, y]); await touch('touchMove', [x - 80, y], [x + 80, y]); await touch('touchEnd')
      const c = await pick()
      assert.ok(c.covers && c.w / b.w > 1.7 && c.w / b.w < 2.3, `${what}: two fingers make it bigger (${c.w / b.w})`)
      await shot(`crop-${what}`)
      if (what === 'photo') { // Escape closes only this window
        await page.keyboard.press('Escape')
        await crop.waitFor({ state: 'detached' })
        await page.waitForTimeout(300)
        assert.equal(await edit.count(), 1)
        await edit.locator(input).setInputFiles(photo)
      }
      await use.click()
      await crop.waitFor({ state: 'detached' })
      if (what === 'photo') {
        for (let i = 0; i < 80 && !calls.length; i++) await page.waitForTimeout(100)
        const [w, h] = jpeg(calls[0])
        assert.ok(w === h && w <= 640, `sent ${w}x${h}`)
      } else {
        const img = edit.locator('img[src^="data:"]')
        await img.waitFor()
        const [w, h] = await img.evaluate(async (e) => (await e.decode(), [e.naturalWidth, e.naturalHeight]))
        assert.ok(Math.abs(w / h - 2) < 0.02, `cover ${w}x${h}`)
      }
      ok(`${what}: outline, drag, pinch, and only that part is taken`)
    }
    await shot('edit')
  }
  assert.deepEqual(errors, [])
} catch (e) {
  await page.screenshot({ path: join(dir, `failed-${ONLY.replace(' ', '-')}.png`) }).catch(() => {})
  console.error('picture:', join(dir, `failed-${ONLY.replace(' ', '-')}.png`), errors)
  throw e
} finally {
  await browser.close()
}
