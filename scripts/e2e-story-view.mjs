// The story viewer and the sound choices, in a real browser: the line at the top keeps time, the story fills the screen,
// the sound button, and a video sent without its sound really has none. Nothing is written to the live project. Needs ffmpeg.
//   node scripts/e2e-story-view.mjs [dist|url]     ONLY=view|send for one half, OUT=<folder> W=390 H=844 THEME=dark for pictures
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launch, openContext, signedIn } from './lib/look.mjs'

const [target = 'dist'] = process.argv.slice(2)
const { ONLY = 'view send', OUT, W = 390, H = 844, THEME = 'light' } = process.env
const dir = join(tmpdir(), `hm-story-view-${ONLY.replace(' ', '-')}`) // one each, so both halves can run at the same time
mkdirSync(dir, { recursive: true })
const make = (name, ...how) => { const at = join(dir, name); if (!existsSync(at)) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...how, at]); return at }
const clip = make('clip.mp4', '-f', 'lavfi', '-i', 'testsrc2=size=540x960:rate=30:duration=4', '-f', 'lavfi', '-i', 'sine=duration=4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart')
const hdr = make('iphone.mov', '-f', 'lavfi', '-i', 'testsrc2=size=1080x1920:rate=30:duration=3', '-f', 'lavfi', '-i', 'sine=duration=3', '-vf', 'zscale=t=arib-std-b67:p=bt2020:m=bt2020nc:r=tv:tin=bt709:pin=bt709:min=bt709,format=yuv420p10le', '-c:v', 'libx265', '-preset', 'ultrafast', '-x265-params', 'log-level=error:colorprim=bt2020:transfer=arib-std-b67:colormatrix=bt2020nc', '-tag:v', 'hvc1', '-c:a', 'aac')
const photo = make('photo.jpg', '-f', 'lavfi', '-i', 'mandelbrot=size=1536x2048', '-frames:v', '1', '-q:v', '4')
const wide = make('wide.jpg', '-f', 'lavfi', '-i', 'mandelbrot=size=2048x1152', '-frames:v', '1', '-q:v', '4')
const probe = (f) => execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,color_transfer', '-of', 'csv=p=0', f]).toString().trim().split(/\r?\n/)

const user = await signedIn(), browser = await launch()
const { ctx, base } = await openContext(browser, { target, user, width: +W, height: +H, theme: THEME })
const page = await ctx.newPage(), errors = [], sent = {}
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => /Content Security|video sound|video copy/.test(m.text()) && errors.push(m.text()))
const shot = (n) => OUT && page.screenshot({ path: join(OUT, `story-${n}-${W}-${THEME}.png`) })
const ok = (m) => console.log(`✔ ${W}x${H} ${THEME}: ${m}`)
const cors = { 'access-control-allow-origin': '*', 'accept-ranges': 'bytes' }
const reply = (r, body) => r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) })
const post = (fn) => (r) => (r.request().method() === 'OPTIONS' ? r.fallback() : fn(r))
const part = (r, b, contentType) => {
  const m = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range ?? ''), from = m ? +m[1] : 0, to = m?.[2] ? Math.min(+m[2], b.length - 1) : b.length - 1
  return r.fulfill({ status: m ? 206 : 200, body: b.subarray(from, to + 1), contentType, headers: { ...cors, ...(m ? { 'content-range': `bytes ${from}-${to}/${b.length}` } : {}) } })
}
const song = { id: 1, title: 'Amar mukti aloy aloy (piano)', artist: 'Paramanu Sarkar', licence: 'CC BY 4.0', licence_url: 'https://creativecommons.org/licenses/by/4.0/', page: 'https://commons.wikimedia.org/', mp3: 'https://upload.wikimedia.org/x.mp3', seconds: 60, from: 0, len: 10, own: false }
const tale = (id, file, extras = {}) => ({ id, author_id: 'someone', author_name: 'Nusrat Jahan', author_avatar: null, circle_id: 'c', body: '', audience: 'public', status: 'published', media: [{ path: `p/${id}/${file}`, kind: file.endsWith('mp4') ? 'video' : 'photo' }], created_at: `2026-12-24T0${id.slice(1)}:00:00Z`, expires_at: '2099-01-01T00:00:00Z', seen: false, extras, social: { mentions: [], going: 0, im_going: false, tour: null } })
await page.route('**/rpc/stories_list', post((r) => reply(r, [
  tale('s1', 'photo.jpg', { overlays: [{ t: 'text', v: 'Sajek at dawn', x: 0.5, y: 0.4, s: 1.4, c: 'white' }] }), tale('s2', 'clip.mp4'), tale('s3', 'clip.mp4', { mute: true }), tale('s4', 'wide.jpg', { song, location: 'Ratargul' }), tale('s5', 'photo.jpg', { fit: 'whole' })])))
await page.route('**/rpc/feed_page', post((r) => reply(r, [])))
await page.route('**/rpc/record_story_view', post((r) => reply(r, null)))
await page.route('https://upload.wikimedia.org/**', (r) => part(r, readFileSync(clip), 'video/mp4')) // any sound will do
await page.route('**/object/sign/feed-media', post((r) => reply(r, r.request().postDataJSON().paths.map((path) => ({ path, signedURL: `/object/sign/feed-media/${path}?token=x`, error: null })))))
await page.route('**/object/sign/feed-media/**', (r) => { const n = new URL(r.request().url()).pathname.split('/').pop(); return part(r, readFileSync(join(dir, n)), n.endsWith('mp4') ? 'video/mp4' : 'image/jpeg') })
await page.route('**/rpc/original_fits', post((r) => reply(r, true)))
for (const f of ['create_feed_post', 'create_story', 'attach_feed_media', 'set_post_extras']) await page.route(`**/rpc/${f}`, post((r) => ((sent[f] = r.request().postDataJSON()), reply(r, f.startsWith('create') ? '11111111-1111-4111-8111-111111111111' : null))))
let answer
await page.route('**/functions/v1/feed-scan', post(async (r) => (await new Promise((f) => (answer = f)), reply(r, { status: 'published', reason: '' }))))
await page.route('**/storage/v1/object/feed-media/**', post((r) => {
  const name = r.request().url().split('/').pop(), body = r.request().postDataBuffer(), from = body.indexOf('\r\n\r\n', body.indexOf('filename=')) + 4
  writeFileSync((sent[name] = join(dir, `sent-${process.pid}-${name}`)), body.subarray(from, body.lastIndexOf('\r\n--')))
  return reply(r, { Key: name, Id: name })
}))
await page.goto(base + '/')

if (ONLY.includes('view')) {
  const view = page.locator('.st-view')
  await page.getByRole('button', { name: "Nusrat Jahan's story" }).click()
  await view.locator('img').first().waitFor()
  /** how full each line is, from 0 to 1 */
  const lines = () => view.locator('.st-time i').evaluateAll((l) => l.map((e) => new DOMMatrix(getComputedStyle(e).transform).a))
  const on = async (n) => { for (let i = 0; i < 80; i++, await page.waitForTimeout(100)) { const l = await lines(); if (l.findLastIndex((x) => x > 0) === n) return } assert.fail(`story ${n + 1} did not open`) }
  await on(0)
  const a = (await lines())[0]
  await page.waitForTimeout(2000)
  const b = (await lines())[0]
  assert.ok(b - a > 0.25 && b - a < 0.42, `2 of 6 seconds move the line by a third, not ${(b - a).toFixed(2)}`)
  const boxes = await view.evaluate((v) => [v, v.querySelector('.st-room'), v.querySelector('.st-stage'), v.querySelector('.st-stage img')].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round) }))
  assert.deepEqual([boxes[0], boxes[1]], [[0, 0, +W, +H], [0, 0, +W, +H]], 'the story has the whole screen')
  const [, , sw, sh] = boxes[2]
  assert.ok(Math.abs(sw / sh - 9 / 16) < 0.01 && (sw === +W || sh === +H), `the stage is 9:16 and touches the edges: ${sw}x${sh}`)
  assert.equal(await view.locator('.st-stage img').evaluate((e) => getComputedStyle(e).objectFit), 'cover', 'an upright photo fills it')
  await shot('photo')
  await on(1)
  assert.equal((await lines())[0], 1, 'the line of the story before is full')
  const film = () => view.locator('video').evaluate((v) => [v.currentTime / v.duration, v.muted])
  await page.waitForTimeout(1200)
  const [[share, muted], l] = await Promise.all([film(), lines()])
  assert.ok(Math.abs(share - l[1]) < 0.1 && share > 0.15, `the line follows the video: ${share.toFixed(2)} and ${l[1].toFixed(2)}`)
  assert.equal(muted, false, 'the video has its sound')
  await view.getByRole('button', { name: 'Turn sound off' }).click()
  assert.equal((await film())[1], true)
  await view.getByRole('button', { name: 'Turn sound on' }).click()
  assert.equal((await film())[1], false)
  await view.getByRole('button', { name: 'Turn sound off' }).click()
  await shot('video')
  ok('the line keeps time for a photo and a video, the story has the whole screen, the sound button works')
  await on(2)
  assert.equal(await view.getByRole('button', { name: /Turn sound/ }).count(), 0, 'nothing to hear: no sound button')
  await page.keyboard.press('ArrowRight'); await on(3)
  await view.getByRole('button', { name: 'Turn sound on' }).waitFor() // still off, as it was left
  assert.equal(await view.locator('.st-stage img').evaluate((e) => getComputedStyle(e).objectFit), 'contain', 'a wide photo is shown whole')
  await page.waitForTimeout(500); await shot('song')
  await page.keyboard.press('ArrowRight'); await on(4)
  assert.equal(await view.locator('.st-stage img').evaluate((e) => getComputedStyle(e).objectFit), 'contain', 'the choice of the author counts')
  await page.keyboard.press('ArrowLeft'); await on(3)
  const back = await lines(); assert.equal(back[4], 0, 'going back empties the line after it')
  await page.keyboard.press('Escape'); await view.waitFor({ state: 'detached' })
  ok('a silent video has no sound button, the choice stays, going back is right')
  // an iPhone that refuses sound by itself
  await page.evaluate(() => { const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { return this.muted || window.tapped ? play.call(this) : Promise.reject(new DOMException('no', 'NotAllowedError')) } })
  await page.getByRole('button', { name: "Nusrat Jahan's story" }).click(); await on(0)
  await view.getByRole('button', { name: 'Next' }).click(); await on(1)
  if (await view.locator('.st-sound').count() === 0) { await view.getByRole('button', { name: 'Turn sound on' }).click() } // the choice from before was "off"
  await view.locator('.st-sound').or(view.getByRole('button', { name: 'Turn sound off' })).first().waitFor()
  assert.ok((await film())[0] >= 0, 'it plays on')
  await page.keyboard.press('Escape')
}

if (ONLY.includes('send')) {
  // a story: an iPhone video without its sound
  await page.locator('section[aria-label="Stories"] input[type=file]').first().setInputFiles(clip)
  const d = page.getByRole('dialog', { name: 'New story' })
  await d.locator('video').waitFor()
  await d.getByRole('switch', { name: 'Sound of the video' }).click()
  assert.equal(await d.locator('video').evaluate((v) => v.muted), true, 'the preview is silent too')
  await page.waitForFunction(() => { const v = document.querySelector('.st-stage video'); return v && getComputedStyle(v).opacity === '1' && v.currentTime > 0.3 }, null, { timeout: 8000 }).catch(async () => assert.fail('the video does not show in the editor: ' + JSON.stringify(await d.locator('video').evaluate((v) => [getComputedStyle(v).opacity, v.readyState, v.networkState, v.videoWidth, v.currentTime, v.paused, v.error?.message]))))
  await shot('editor-video')
  await d.getByRole('button', { name: 'Share', exact: true }).click()
  await page.getByText('Haatmilao AI is checking it').waitFor({ timeout: 40000 })
  const card = await page.locator('.posting-card').evaluate((e) => { const c = getComputedStyle(e); return [c.backgroundColor, c.backdropFilter] })
  assert.ok(/^rgb\(/.test(card[0]) && card[1] === 'none', `the card is solid: ${card}`)
  await shot('posting'); answer()
  await page.getByText('Your story is live for 24 hours.').waitFor()
  assert.equal(sent.set_post_extras.p_extras.mute, true)
  assert.equal(probe(sent['0.mp4']).some((x) => x.includes('audio')), false, 'only the picture is in the file')
  ok('a story video goes up without its sound')

  // a post: HDR video without sound keeps its HDR, next to a photo
  await page.getByRole('button', { name: /What's on your mind/ }).first().click()
  const c = page.getByRole('dialog')
  await c.locator('input[type=file]').first().setInputFiles([hdr, photo])
  await c.getByRole('switch', { name: /Sound of the video/ }).click()
  await c.getByRole('switch', { name: /Sound of the video/ }).scrollIntoViewIfNeeded(); await shot('composer')
  await c.getByRole('button', { name: 'Post', exact: true }).click()
  await page.getByText('Haatmilao AI is checking it').waitFor({ timeout: 40000 }); answer()
  await page.getByText('Your post is live').waitFor()
  for (const f of ['0.mp4', '0-hd.mov']) if (sent[f]) assert.equal(probe(sent[f]).some((x) => x.includes('audio')), false, `${f} has no sound`)
  assert.ok(sent['0-hd.mov'] && probe(sent['0-hd.mov'])[0].includes('arib-std-b67'), 'the original is still HDR')
  ok('a post video goes up without its sound, the original keeps its HDR')

  // the look of a photo story: all of it, or the whole screen
  await page.locator('section[aria-label="Stories"] input[type=file]').first().setInputFiles(photo)
  await d.getByRole('button', { name: 'Show all of it' }).click()
  assert.equal(await d.locator('.st-stage img').evaluate((e) => getComputedStyle(e).objectFit), 'contain')
  await shot('editor-photo')
  await d.getByRole('button', { name: 'Fill the screen' }).click()
  await d.getByRole('button', { name: 'Close without sharing' }).click()
  ok('fill the screen or show all of it')
}
assert.deepEqual(errors, [])
await browser.close()
