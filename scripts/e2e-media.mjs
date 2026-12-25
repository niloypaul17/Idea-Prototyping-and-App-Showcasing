// Posting an iPhone-like HDR video (MOV, HEVC, 4K) and a large photo with a GPS place, in a real browser. Nothing is
// sent to the live project: uploads are caught here and checked. Needs ffmpeg. Run: npm run build, then
//   node scripts/e2e-media.mjs [dist|url] [folder for the caught files]
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launch, openContext, signedIn } from './lib/look.mjs'

const [target = 'dist', out = mkdtempSync(join(tmpdir(), 'hm-media-'))] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a])
const mov = join(out, 'iphone.mov'), jpg = join(out, 'photo.jpg')
if (!existsSync(mov))
  ff('-f', 'lavfi', '-i', 'testsrc2=size=3840x2160:rate=30:duration=8', '-f', 'lavfi', '-i', 'sine=duration=8', '-vf', 'zscale=t=arib-std-b67:p=bt2020:m=bt2020nc:r=tv:tin=bt709:pin=bt709:min=bt709,format=yuv420p10le',
    '-c:v', 'libx265', '-preset', 'ultrafast', '-x265-params', 'log-level=error:colorprim=bt2020:transfer=arib-std-b67:colormatrix=bt2020nc', '-b:v', '25M', '-tag:v', 'hvc1', '-c:a', 'aac', '-metadata', 'location=+23.8103+090.4125/', mov)
if (!existsSync(jpg)) {
  ff('-f', 'lavfi', '-i', 'mandelbrot=size=4032x3024', '-frames:v', '1', '-q:v', '2', jpg)
  const place = Buffer.from('<x:xmpmeta exif:GPSLatitude="23,48.6N" hdrgm:Version="1.0"/>'), head = Buffer.from([0xff, 0xe1, 0, place.length + 2]), j = readFileSync(jpg)
  writeFileSync(jpg, Buffer.concat([j.subarray(0, 2), head, place, j.subarray(2)]))
}

const user = await signedIn(), browser = await launch()
const { ctx, base } = await openContext(browser, { target, user, width: 390, height: 844, theme: 'light' })
const page = await ctx.newPage(), sent = {}, errors = []
let attached, t0 = 0
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => /video copy|Content Security/.test(m.text()) && errors.push(m.text()))
const reply = (r, body) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) })
const post = (fn) => (r) => (r.request().method() === 'OPTIONS' ? r.fallback() : fn(r))
await page.route('**/rpc/create_feed_post', post((r) => reply(r, '00000000-0000-4000-8000-000000000001')))
let ready = true // false: a database that does not know originals yet
await page.route('**/rpc/original_fits', post((r) => (ready ? reply(r, true) : r.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, body: '{}' }))))
await page.route('**/rpc/attach_feed_media', post((r) => ((attached = r.request().postDataJSON().p_media), reply(r, null))))
await page.route('**/functions/v1/feed-scan', post((r) => reply(r, { status: 'published', reason: '' })))
await page.route('**/storage/v1/object/feed-media/**', post((r) => {
  const name = r.request().url().split('/').pop()
  if (name === '1.mp4') console.log(`  video copy made after ${((Date.now() - t0) / 1000).toFixed(1)} s`)
  const body = r.request().postDataBuffer()
  const from = body.indexOf('\r\n\r\n', body.indexOf('filename=')) + 4 // the file inside the form
  writeFileSync(join(out, name), (sent[name] = body.subarray(from, body.lastIndexOf('\r\n--'))))
  return reply(r, { Key: name, Id: name })
}))
async function share(files) {
  await page.goto(base + '/')
  await page.getByRole('button', { name: /What's on your mind/ }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('input[type=file]').setInputFiles(files)
  await dialog.locator('textarea').fill('test')
  await dialog.getByRole('button', { name: 'Post', exact: true }).click()
  await page.getByText('Your post is live').waitFor({ timeout: 60000 }).catch(async (e) => { console.log(await page.locator('.posting').innerText(), errors); throw e })
}
ready = false
await share([jpg])
assert.deepEqual([Object.keys(sent), attached.map((m) => m.hd)], [['0.jpg', '0-s.jpg'], [undefined]])
console.log('✔ without the new database rules only the copy and the small picture are sent')
ready = true
t0 = Date.now()
await share([jpg, mov])
console.log(`  ready and sent in ${((Date.now() - t0) / 1000).toFixed(1)} s:`, Object.entries(sent).map(([n, b]) => `${n} ${(b.length / 1048576).toFixed(2)} MB`).join(', '))
assert.deepEqual(errors, [])
assert.deepEqual(Object.keys(sent).sort(), ['0-hd.jpg', '0-s.jpg', '0.jpg', '1-hd.mov', '1-s.jpg', '1.mp4'])
assert.deepEqual(attached.map((m) => [m.low.split('/').pop(), m.w, m.h]), [['0-s.jpg', 2048, 1536], ['1-s.jpg', 1920, 1080]])
for (const n of ['0-s.jpg', '1-s.jpg']) assert.ok(sent[n].length < 0.22 * 1048576 && sent[n].length > 5000, `${n}: ${Math.round(sent[n].length / 1024)} KB`)
assert.deepEqual(attached.map((m) => [m.kind, m.path.split('/').pop(), m.hd?.split('/').pop()]), [['photo', '0.jpg', '0-hd.jpg'], ['video', '1.mp4', '1-hd.mov']])
for (const [n, from] of [['0-hd.jpg', jpg], ['1-hd.mov', mov]]) {
  const was = readFileSync(from)
  let changed = 0
  for (let i = 0; i < was.length; i++) if (was[i] !== sent[n][i]) changed++
  assert.ok(sent[n].length === was.length && changed > 0 && changed < 60, `${n}: only the place is blanked (${changed} bytes)`)
}
for (const b of Object.values(sent)) assert.ok(!b.includes('23.8103') && !b.includes('23,48.6'), 'no place in any file')
assert.ok(sent['0-hd.jpg'].includes('hdrgm:Version="1.0"'), 'the HDR note stays')
assert.ok(sent['0.jpg'].length < 0.9 * 1048576 && sent['1.mp4'].length < 10 * 1048576)
console.log('✔ originals untouched except the place; copies are small')
const [v, a] = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', join(out, '1.mp4')])).streams
assert.equal(`${v.codec_name} ${v.width}x${v.height} ${a.codec_name}`, 'h264 1920x1080 aac')
assert.ok(Math.abs(v.duration - 8) < 0.3)
console.log(`✔ the video copy plays everywhere: ${v.codec_name} ${v.width}x${v.height}, ${(v.bit_rate / 1e6).toFixed(1)} Mbit/s, colours ${v.color_transfer}`)
await browser.close()
