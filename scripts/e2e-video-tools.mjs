// Videos and the whole-screen bar: hold for 2x, every speed, save, message, share, copy, saved posts, and the 90 seconds of a
// story. Posts and answers are made up here, nothing is written. Needs ffmpeg and, for ONLY=parts, the files of e2e-long-video.mjs.
//   node scripts/e2e-video-tools.mjs [dist|url]     ONLY=auto|full|tools|parts|story|cut for one part (two can run side by side), W=1280 for a computer, OUT=<folder> THEME=dark HL=bn for pictures
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { webkit } from 'playwright-core'
import { headersFor } from './lib/dist.mjs'
import { launch, openContext, signedIn } from './lib/look.mjs'

const { OUT, W = 390, H = 844, THEME = 'light', ONLY = 'auto full tools parts story cut', ENGINE } = process.env
const dir = join(tmpdir(), 'hm-long-video'), phone = +W < 768
mkdirSync(dir, { recursive: true })
const make = (name, args) => { // under a name of its own first: two runs side by side must not write the same file
  if (existsSync(join(dir, name))) return
  const own = join(dir, `${process.pid}-${name}`)
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args, own])
  renameSync(own, join(dir, name))
}
make('short.mp4', ['-f', 'lavfi', '-i', 'testsrc2=size=540x960:rate=30:duration=40', '-f', 'lavfi', '-i', 'sine=duration=40', '-c:v', 'libx264', '-g', '60', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', 'faststart'])
make('pic.jpg', ['-f', 'lavfi', '-i', 'testsrc2=size=900x1200', '-frames:v', '1'])
const user = await signedIn(), browser = ENGINE === 'webkit' ? await webkit.launch() : await launch()
const ok = (m) => console.log(`✔ ${m}`)
// the site's own rules, but this address has no https to go up to
const rules = (path) => Object.fromEntries(Object.entries(headersFor(path)).map(([k, v]) => [k, v.replace(/;?\s*upgrade-insecure-requests/, '')]))
// only for WebKit: the built app and the films from one address, for as long as this script runs
const own = ENGINE !== 'webkit' ? null : createServer((q, r) => {
  const path = q.url.split('?')[0], film = path.startsWith('/films/') && join(dir, path.split('/').pop())
  const file = film || (existsSync(join('dist', path)) && path !== '/' ? join('dist', path) : 'dist/index.html'), b = readFileSync(file)
  const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range ?? ''), a = m ? +m[1] : 0, z = m?.[2] ? Math.min(+m[2], b.length - 1) : b.length - 1
  const type = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', mp4: 'video/mp4', mov: 'video/quicktime', webp: 'image/webp', png: 'image/png', woff2: 'font/woff2' }[file.split('.').pop()] ?? 'application/octet-stream'
  r.writeHead(m ? 206 : 200, { ...(film ? {} : rules(path)), 'content-type': type, 'accept-ranges': 'bytes', 'content-length': z - a + 1, ...(m ? { 'content-range': `bytes ${a}-${z}/${b.length}` } : {}) })
  r.end(b.subarray(a, z + 1))
}).listen(0)
if (own) await once(own, 'listening')
const cors = { 'access-control-allow-origin': '*' }
const reply = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) })
const post = (fn) => (r) => (r.request().method() === 'OPTIONS' ? r.fallback() : fn(r))
const film = { path: 'p/short.mp4', kind: 'video', w: 540, h: 960 }, photo = { path: 'p/pic.jpg', kind: 'photo', w: 900, h: 1200 }
const id = (n) => `00000000-0000-4000-8000-00000000000${n}`
const row = (n, media, more = {}) => ({ id: id(n), author_id: 'someone', author_name: 'Nusrat Jahan', author_avatar: null, circle_id: null, body: '', audience: 'public', status: 'published', reject_reason: '', media,
  created_at: new Date(Date.now() - n * 6e4).toISOString(), expires_at: new Date(Date.now() + 8e7).toISOString(), seen: false, reactions: {}, my_reaction: null, comment_count: 0, extras: {}, social: { mentions: [], going: 0, im_going: false }, ...more })

async function open(rows, stories = [], reduce = false) {
  const { ctx, base } = await openContext(browser, { target: own ? `http://localhost:${own.address().port}` : (process.argv[2] ?? 'dist'), user, width: +W, height: +H, theme: THEME, lang: process.env.HL, reduce })
  const page = await ctx.newPage(), errors = [], saved = new Set()
  page.setDefaultTimeout(12000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => /Content Security/.test(m.text()) && errors.push(m.text()))
  await page.addInitScript(() => {
    window.copied = []
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (x) => void window.copied.push(x) } })
    Object.defineProperty(navigator, 'share', { value: async (x) => void window.copied.push(`shared ${x.url}`), configurable: true })
  })
  // WebKit's videos do not pass through page.route: they come from the address of the app itself
  if (own) await page.addInitScript(() => {
    const set = Element.prototype.setAttribute
    Element.prototype.setAttribute = function (k, v) { return set.call(this, k, k === 'src' && this.tagName === 'VIDEO' && v.includes('/feed-media/') ? `/films/${new URL(v).pathname.split('/').pop()}` : v) }
  })
  await page.route('**/rpc/feed_page', post((r) => reply(r, rows)))
  await page.route('**/rpc/stories_list', post((r) => reply(r, stories)))
  for (const f of ['record_story_view', 'share_post']) await page.route(`**/rpc/${f}`, post((r) => reply(r, null)))
  await page.route('**/rest/v1/saved_posts**', post((r) => {
    const how = r.request().method(), at = new URL(r.request().url()).searchParams.get('post_id')?.slice(3)
    if (how === 'POST') saved.add(r.request().postDataJSON().post_id)
    if (how === 'DELETE') saved.delete(at)
    return reply(r, how === 'GET' ? (saved.has(at) ? [{ post_id: at }] : []) : null, how === 'POST' ? 201 : 200)
  }))
  await page.route('**/rpc/saved_page', post((r) => reply(r, rows.filter((x) => saved.has(x.id)).map((x) => ({ saved_at: new Date().toISOString(), post: x })))))
  await page.route('**/object/sign/feed-media', post((r) => reply(r, r.request().postDataJSON().paths.map((path) => ({ path, signedURL: `/object/sign/feed-media/${path}?token=x`, error: null })))))
  await page.route('**/object/sign/feed-media/**', (r) => {
    const n = new URL(r.request().url()).pathname.split('/').pop(), b = readFileSync(join(dir, n)), m = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range ?? '')
    const from = m ? +m[1] : 0, to = m?.[2] ? Math.min(+m[2], b.length - 1) : b.length - 1
    return r.fulfill({ status: m ? 206 : 200, body: b.subarray(from, to + 1), contentType: n.endsWith('jpg') ? 'image/jpeg' : n.endsWith('mov') ? 'video/quicktime' : 'video/mp4', headers: { ...cors, 'accept-ranges': 'bytes', ...(m ? { 'content-range': `bytes ${from}-${to}/${b.length}` } : {}) } })
  })
  const until = async (fn, what, s = 12) => { for (let i = 0; i < s * 20; i++, await page.waitForTimeout(50)) if (await fn()) return; assert.fail(`waited ${s} s: ${what}`) }
  // a finger on a phone (the real touch events of the browser), the mouse on a computer
  const cdp = phone && ENGINE !== 'webkit' ? await ctx.newCDPSession(page) : null
  const press = async (x, y) => (cdp ? cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }) : (await page.mouse.move(x, y), page.mouse.down()))
  const slide = (x, y) => (cdp ? cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] }) : page.mouse.move(x, y))
  const lift = () => (cdp ? cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) : page.mouse.up())
  const shot = (n) => OUT && page.screenshot({ path: join(OUT, `tools-${n}-${W}-${THEME}${process.env.HL ? `-${process.env.HL}` : ''}.png`) })
  const over = async () => (assert.deepEqual(errors, []), await ctx.close())
  await page.goto(base + '/')
  return { page, base, until, press, slide, lift, shot, over, saved }
}
const state = (v) => v.evaluate((x) => ({ rate: x.playbackRate, paused: x.paused, at: x.currentTime }))

try {
  if (ONLY.includes('auto')) {
    const rows = [row(1, [film]), row(2, [film]), row(3, [photo]), row(4, [film], { extras: { blur: 'nudity' } }), row(5, [film])]
    const { page, until, over } = await open(rows)
    const card = (n) => page.locator('article').nth(n).locator('.parts').first(), v = (n) => card(n).locator('video[data-on]')
    const to = async (n) => { await page.locator('article').nth(n).evaluate((e) => { const q = (e.querySelector('.parts') ?? e).getBoundingClientRect(); scrollBy(0, (q.top + q.bottom) / 2 - innerHeight / 2) }); await page.waitForTimeout(300) }
    const playing = () => page.evaluate(() => [...document.querySelectorAll('article video')].filter((x) => !x.paused).length)
    await page.locator('article').first().waitFor()
    await page.waitForTimeout(900)
    await to(0)
    await until(async () => (await state(v(0))).at > 0.3, 'the first one starts by itself')
    assert.equal(await v(0).evaluate((x) => x.muted), true, 'without sound')
    await to(1)
    await until(async () => (await state(v(1))).at > 0.3, 'then the second')
    assert.equal(await playing(), 1, 'one at a time')
    await card(1).getByRole('button', { name: 'Turn sound on' }).click()
    await until(() => v(1).evaluate((x) => !x.muted && !x.paused), 'the speaker brings the sound')
    await to(0)
    await until(async () => !(await state(v(0))).paused, 'back to the first')
    if (ENGINE !== 'webkit') assert.equal(await v(0).evaluate((x) => x.muted), false, 'the next ones have sound too')
    await card(0).getByRole('button', { name: 'Pause' }).click()
    await page.evaluate(() => scrollBy(0, 30))
    await page.waitForTimeout(900)
    assert.equal(await playing(), 0, 'stopped by hand: it stays so')
    await to(2)
    await page.waitForTimeout(700)
    assert.equal(await playing(), 0, 'at a photo nothing plays')
    await to(0)
    await until(async () => !(await state(v(0))).paused, 'it starts again after it was away')
    await to(3)
    await page.waitForTimeout(900)
    assert.equal(await playing(), 0, 'a blurred one waits')
    await over()
    const calm = await open(rows, [], true)
    await calm.page.locator('article .parts').first().waitFor()
    await calm.page.waitForTimeout(900)
    await calm.page.locator('article .parts').first().evaluate((e) => scrollBy(0, e.getBoundingClientRect().top - 100))
    await calm.page.waitForTimeout(1200)
    assert.equal(await calm.page.evaluate(() => [...document.querySelectorAll('article video')].filter((x) => !x.paused).length), 0, 'less motion: nothing starts')
    await calm.over()
    ok('feed: videos start by themselves, one at a time, and rest when they are gone')
  }

  if (ONLY.includes('full')) {
    const { page, until, press, slide, lift, shot, over } = await open([row(1, [film], { body: 'The river this morning' })])
    const box = page.locator('.parts').first(), v = box.locator('video[data-on]')
    await box.waitFor()
    await page.waitForTimeout(900) // the feed is drawn a second time when the fresh posts are in
    await box.scrollIntoViewIfNeeded()
    await until(async () => (await state(v)).at > 0.3, 'it starts by itself in the feed')
    await shot('feed')
    const side = async (share) => { const b = await box.boundingBox(); return [b.x + b.width * share, b.y + Math.min(b.height, +H - b.y - 120) * 0.4] }
    for (const share of [0.12, 0.88]) {
      await press(...(await side(share)))
      await until(async () => (await state(v)).rate === 2, `held at ${share}: 2x`)
      if (share > 0.5) await shot('held')
      assert.equal(await box.locator('.parts-fast').count(), 1)
      await lift()
      await until(async () => (await state(v)).rate === 1, 'let go: as before')
      await page.waitForTimeout(450)
      assert.equal((await state(v)).paused, false, 'letting go does not pause')
    }
    await press(...(await side(0.5)))
    await page.waitForTimeout(600)
    assert.equal((await state(v)).rate, 1, 'the middle stays at 1x')
    await lift()
    await page.waitForTimeout(450)
    if ((await state(v)).paused) await box.locator('.parts-bar button').first().click()
    const [x, y] = await side(0.12)
    await press(x, y)
    for (let i = 1; i < 6; i++) await slide(x, y - i * 12)
    await page.waitForTimeout(500)
    assert.equal((await state(v)).rate, 1, 'a swipe is not a hold')
    await lift()
    ok('feed: holding a side plays at 2x until it is let go')

    await box.getByRole('button', { name: 'Full screen' }).click()
    const full = page.locator('.full-media'), big = full.locator('video[data-on]'), room = full.locator('.full-room')
    await until(async () => (await state(big)).at > 0.3, 'it plays over the whole screen')
    assert.equal((await state(v)).paused, true, 'the one in the feed rests')
    await shot('full')
    await until(() => room.evaluate((r) => 'bare' in r.dataset), 'the bar goes away while it plays')
    await page.waitForTimeout(250)
    assert.equal(await full.locator('.full-foot').evaluate((e) => getComputedStyle(e).opacity), '0')
    await shot('bare')
    const mid = [+W / 2, +H * 0.4]
    if (phone) {
      await page.touchscreen.tap(...mid)
      await until(() => room.evaluate((r) => !('bare' in r.dataset)), 'a tap brings the bar back')
      assert.equal((await state(big)).paused, false, 'and does not pause')
      await page.touchscreen.tap(...mid)
    } else await page.mouse.click(...mid)
    await until(async () => (await state(big)).paused, 'the next tap pauses')
    await page.waitForTimeout(3300)
    assert.ok(await room.evaluate((r) => !('bare' in r.dataset)), 'paused: the bar stays')
    await full.getByRole('button', { name: 'Play', exact: true }).click()
    for (const s of ['0.15', '0.25', '0.5', '0.75', '1.25', '1.5', '2', '2.5', '3', '1']) {
      await page.mouse.move(mid[0], mid[1] + (Number(s) * 3))
      await full.getByRole('button', { name: /^(Speed|[\d.]+x)$/ }).focus()
      await full.getByRole('button', { name: /^(Speed|[\d.]+x)$/ }).click()
      if (s === '1.5') await shot('speed')
      await full.getByRole('radio', { name: `${s}x`, exact: true }).click()
      await until(async () => (await state(big)).rate === Number(s), `${s}x`)
      if (s === '1.5') {
        await press(+W * 0.1, +H * 0.4)
        await until(async () => (await state(big)).rate === 2, 'hold also works here')
        await lift()
        await until(async () => (await state(big)).rate === 1.5, 'and goes back to the chosen speed')
        await page.waitForTimeout(400)
      }
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll')
    ok('whole screen: ten speeds, the bar goes and comes')
    await over()
  }

  if (ONLY.includes('tools')) {
    const words = Array.from({ length: 40 }, (_, i) => `Line ${i + 1} of a long story about the river`).join('\n')
    const { page, base, until, shot, over, saved } = await open([row(1, [photo], { body: 'By the lake' }), row(2, [photo], { audience: 'private', author_id: user.id }), row(3, [], { body: words })])
    await page.getByRole('button', { name: 'Open the photo', exact: true }).first().click()
    const full = page.locator('.full-media'), tool = (name) => full.getByRole('button', { name, exact: true })
    await full.locator('img').waitFor()
    await shot('photo')
    assert.equal(await tool('Speed').count(), 0, 'a photo has no speed')
    await tool('Save').click()
    await tool('Saved').waitFor()
    assert.deepEqual([...saved], [id(1)])
    await tool('Share').click()
    await until(() => page.evaluate(() => window.copied.length === 1), 'shared')
    await tool('Copy').click()
    await shot('copy')
    await tool('Copy link').click()
    await tool('Copy').click()
    await tool('Copy words').click()
    await until(() => page.evaluate(() => window.copied.length === 3), 'copied')
    const link = `${await page.evaluate(() => location.origin)}/feed/${id(1)}`
    assert.deepEqual(await page.evaluate(() => window.copied), [`shared ${link}`, link, 'By the lake'])
    await tool('Message').click()
    const sheet = page.getByRole('dialog', { name: 'Send to' })
    await sheet.waitFor()
    await page.waitForTimeout(900)
    const at = await sheet.boundingBox()
    assert.ok(await page.evaluate(([x, y]) => Boolean(document.elementFromPoint(x, y)?.closest('.app-sheet')), [at.x + at.width / 2, at.y + 40]), 'the list of chats lies on top')
    await shot('message')
    await page.keyboard.press('Escape')
    await sheet.waitFor({ state: 'detached' })
    assert.equal(await full.count(), 1, 'Escape closes the list, not the photo')
    await page.keyboard.press('Escape')
    await full.waitFor({ state: 'detached' })
    ok('whole screen: save, share, copy, message')

    await page.getByRole('button', { name: 'More for this post' }).nth(1).click()
    assert.deepEqual(await page.locator('.pop button').allInnerTexts().then((l) => l.map((x) => x.trim()).filter((x) => /Message|Copy|Share/.test(x))), [], 'a post only I see gives no link away')
    await page.getByRole('button', { name: 'More for this post' }).nth(1).click()
    const last = page.locator('article').nth(2)
    await last.scrollIntoViewIfNeeded()
    const low = (await last.boundingBox()).height
    await last.getByRole('button', { name: 'Show more' }).click()
    await until(async () => (await last.boundingBox()).height > low + 300, 'a long text opens')
    await last.getByRole('button', { name: 'Show less' }).click()
    await last.getByRole('button', { name: 'More for this post' }).click()
    await page.waitForTimeout(500)
    await shot('menu')
    await last.getByRole('button', { name: 'Save', exact: true }).click()
    await until(() => saved.size === 2, 'saved from the menu')
    ok('the menu of a post has them too')

    await page.goto(base + '/settings')
    await page.getByRole('link', { name: /Saved posts/ }).click()
    await until(async () => (await page.locator('article').count()) === 2, 'both are on the list')
    await shot('saved')
    await page.goto(base + '/me')
    await page.getByRole('link', { name: 'Saved', exact: true }).click()
    await page.waitForURL('**/saved')
    saved.clear()
    await page.reload()
    await page.getByText('Nothing saved yet').waitFor()
    ok('saved posts: from Settings and from my profile')
    await over()
  }

  if (ONLY.includes('parts')) {
    const media = JSON.parse(readFileSync(join(dir, 'media.json'), 'utf8'))
    const { page, until, over } = await open([row(1, media)])
    await page.locator('.parts').first().getByRole('button', { name: 'Full screen' }).click()
    const full = page.locator('.full-media'), v = full.locator('video[data-on]')
    await until(async () => (await state(v)).at > 0.2, 'plays')
    await full.getByRole('button', { name: 'Speed' }).click()
    await full.getByRole('radio', { name: '3x', exact: true }).click()
    const first = await v.evaluate((x) => x.duration)
    await full.locator('input[type=range]').evaluate((e, x) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, x); e.dispatchEvent(new Event('input', { bubbles: true })) }, String(first - 2))
    await until(() => v.evaluate((x) => Number(x.dataset.from) > 0 && x.currentTime > 0.3), 'the next part')
    assert.equal((await state(v)).rate, 3, 'the next part keeps the speed')
    ok('the speed goes on in the next part of a long film')
    await over()
  }

  if (ONLY.includes('story')) {
    const { page, until, press, lift, shot, over } = await open([], [row(1, [photo], { author_id: 'a' }), row(2, [film], { author_id: 'a' })])
    await page.getByRole('button', { name: "Nusrat Jahan's story" }).first().click()
    const view = page.locator('.st-view'), v = view.locator('video')
    await until(async () => (await state(v)).at > 0.4, 'the story plays')
    await press(+W / 2 + (phone ? 0.45 * +W * 0.9 : 200), +H * 0.45)
    await until(async () => (await state(v)).rate === 2, 'the side: 2x')
    await shot('story-held')
    await lift()
    await until(async () => (await state(v)).rate === 1, 'let go')
    await page.waitForTimeout(450)
    assert.equal(await v.count(), 1, 'letting go does not go to the next story')
    await press(+W / 2, +H * 0.45)
    await until(async () => (await state(v)).paused, 'the middle: it waits')
    await lift()
    await until(async () => !(await state(v)).paused, 'and goes on')
    await page.waitForTimeout(450)
    await page.keyboard.press('ArrowRight')
    const bar = () => page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelectorAll('.st-time i')[1]).transform).a)
    await until(async () => (await bar()) > 0.05, 'the photo story runs')
    await press(+W * 0.95, +H * 0.45)
    await page.waitForTimeout(450)
    const was = await bar()
    await page.waitForTimeout(900)
    assert.ok(Math.abs((await bar()) - was) < 0.02, 'a photo story waits while held, also at its side')
    await lift()
    await until(async () => (await bar()) > was + 0.05, 'and goes on')
    ok('stories: the side of a video is faster, everything else waits')
    await over()
  }

  if (ONLY.includes('cut')) {
    const { page, until, shot, over } = await open([])
    let media, sent = []
    await page.route('**/rpc/storage_room', post((r) => reply(r, 9e8)))
    await page.route('**/rpc/create_story', post((r) => reply(r, id(7))))
    await page.route('**/rpc/attach_feed_media', post((r) => ((media = r.request().postDataJSON().p_media), reply(r, null))))
    await page.route('**/rpc/set_post_extras', post((r) => reply(r, null)))
    await page.route('**/functions/v1/feed-scan', post((r) => reply(r, { status: 'pending', reason: '', queued: true })))
    await page.route('**/storage/v1/object/feed-media/**', post((r) => (sent.push(r.request().url().split('/').pop()), reply(r, { Key: 'x', Id: 'x' }))))
    await page.locator('input[type=file]').first().setInputFiles(join(dir, 'film-130.mov'))
    const strip = page.locator('.st-strip')
    await strip.waitFor()
    await until(async () => (await strip.locator('img').count()) === 8, 'eight pictures of the film')
    await strip.locator('input').evaluate((e) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, '25'); e.dispatchEvent(new Event('input', { bubbles: true })) })
    await until(() => page.locator('.st-stage video').evaluate((v) => v.currentTime > 20 && v.currentTime < 30), 'the preview starts there')
    await shot('cut')
    await page.getByRole('button', { name: /^Share/ }).last().click()
    await until(() => media, 'it is sent', 90)
    const long = (l) => l.reduce((n, x) => n + x.s, 0), [m] = media
    assert.ok(m.hdParts && long(m.hdParts) > 85 && long(m.hdParts) <= 90.1, `the original: ${long(m.hdParts)} s`)
    assert.ok(!m.parts || (long(m.parts) > 85 && long(m.parts) <= 90.1), 'the copy is as long')
    ok(`a story out of 130 seconds: ${long(m.hdParts).toFixed(1)} s in ${sent.length} files`)
    await over()
  }
  console.log('all good')
} finally {
  await browser.close()
  own?.close()
}
