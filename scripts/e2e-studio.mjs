// Post looks, swipe view, songs, tags and places, and the story layouts, in a real browser. The posts are made up here,
// everything that would write is answered by this script, and songs are a test sound (Wikimedia does not want scripts to
// download its files). Only the song search asks the real database. Run:
//   node scripts/e2e-studio.mjs <a short mp4> [dist|url] [chrome|webkit]     with OUT=<folder> W=390 THEME=dark HL=bn for pictures
// and ONLY=feed|post|story for one of the three parts
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { webkit } from 'playwright-core'
import { launch, openContext, signedIn } from './lib/look.mjs'

const [clip, target = 'dist', engine = 'chrome'] = process.argv.slice(2)
const { ONLY = 'feed post story', OUT, W = 390, H = 844, THEME = 'light', HL } = process.env
const user = await signedIn(), browser = engine === 'webkit' ? await webkit.launch() : await launch()
const { ctx, base } = await openContext(browser, { target, user, width: +W, height: +H, theme: THEME, lang: HL })
const page = await ctx.newPage(), errors = [], sent = {}
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => /Content Security/.test(m.text()) && errors.push(m.text()))
const shot = (n) => OUT && page.screenshot({ path: join(OUT, `studio-${n}-${engine}-${W}-${THEME}${HL ?? ''}.png`) })
const axe = readFileSync('node_modules/axe-core/axe.min.js', 'utf8')
/** problems for people with a screen reader, weak eyes or a keyboard (the size of a cut shape is measured wrongly: by its box) */
const reach = async (what, where) => {
  if (engine === 'webkit') return
  await page.evaluate(axe)
  const bad = await page.evaluate(async (w) => (await window.axe.run(w, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'], rules: { 'target-size': { enabled: !w.includes('look') } } })).violations.map((v) => `${v.id}: ${v.nodes.length} × ${v.nodes[0].target} ${v.nodes[0].any[0]?.message ?? v.nodes[0].all[0]?.message ?? ''}`), where)
  if (bad.length) errors.push(`${what}: ${bad.join(' | ')}`)
}
const ok = (m) => console.log(`✔ ${engine} ${W} ${THEME}: ${m}`)

// ---- the made-up world
const pictures = await page.evaluate(async () => {
  const sky = [['#f9c46b', '#e4572e'], ['#8ecae6', '#219ebc'], ['#cdeac0', '#588157'], ['#ffd6a5', '#bc6c25'], ['#a2d2ff', '#3a5a98'], ['#e9c46a', '#264653'], ['#ffcdb2', '#6d597a'], ['#d8f3dc', '#1b4332']]
  return Promise.all(sky.map(async ([a, b], n) => {
    const c = Object.assign(document.createElement('canvas'), { width: n % 2 ? 1200 : 900, height: n % 2 ? 900 : 1200 }), x = c.getContext('2d')
    const g = x.createLinearGradient(0, 0, 0, c.height); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height)
    x.fillStyle = '#fff8'; x.beginPath(); x.arc(c.width * 0.65, c.height * 0.3, 150, 0, 7); x.fill()
    x.fillStyle = '#0005'; x.beginPath(); x.moveTo(0, c.height); for (let i = 0; i <= 8; i++) x.lineTo((i * c.width) / 8, c.height * (0.62 + 0.1 * Math.sin(i * 2 + n))); x.lineTo(c.width, c.height); x.fill()
    x.fillStyle = '#fff'; x.font = '700 260px sans-serif'; x.fillText(n + 1, c.width * 0.36, c.height * 0.56)
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.8))
    return btoa(String.fromCharCode(...new Uint8Array(await blob.arrayBuffer())))
  }))
}).then((l) => l.map((b) => Buffer.from(b, 'base64')))
const plays = engine !== 'webkit' // WebKit on Windows has no sound and no video
const film = plays ? 'v' : 4
const files = (ns) => ns.map((n) => (n === 'v' ? { name: 'v.mp4', mimeType: 'video/mp4', buffer: readFileSync(clip) } : { name: `${n}.jpg`, mimeType: 'image/jpeg', buffer: pictures[n] }))
const sound = (() => { // 60 seconds that get louder and quieter
  const rate = 8000, n = rate * 60, b = Buffer.alloc(44 + n * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 4) * 9000 * (0.2 + 0.8 * Math.abs(Math.sin(i / rate / 6)))), 44 + i * 2)
  return b
})()
const cors = { 'access-control-allow-origin': '*', 'accept-ranges': 'bytes' }
const part = (r, b, contentType) => {
  const m = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range ?? ''), from = m ? +m[1] : 0, to = m?.[2] ? Math.min(+m[2], b.length - 1) : b.length - 1
  return r.fulfill({ status: m ? 206 : 200, body: b.subarray(from, to + 1), contentType, headers: { ...cors, ...(m ? { 'content-range': `bytes ${from}-${to}/${b.length}` } : {}) } })
}
let gone = false
await page.route('https://upload.wikimedia.org/**', (r) => (gone ? r.fulfill({ status: 404, headers: cors }) : part(r, sound, 'audio/wav')))
const reply = (r, body) => r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) })
const post = (fn) => (r) => (r.request().method() === 'OPTIONS' ? r.fallback() : fn(r))
const song = { id: 1, title: 'Amar mukti aloy aloy (piano)', artist: 'Paramanu Sarkar', licence: 'CC BY 4.0', licence_url: 'https://creativecommons.org/licenses/by/4.0/', page: 'https://commons.wikimedia.org/', mp3: 'https://upload.wikimedia.org/x.mp3', seconds: 60, from: 20, len: 10 }
const friend = { id: 'f1', name: 'Rafi Ahmed', avatar: null, shook: true }
const row = (id, ns, extras = {}, mentions = []) => ({ id, author_id: 'someone', author_name: 'Nusrat Jahan', author_avatar: null, circle_id: 'c', body: id, audience: 'public', status: 'published', reject_reason: '', media: ns.map((n) => (n === 'v' ? { path: `p/${id}/v.mp4`, kind: 'video' } : { path: `p/${id}/${n}.jpg`, kind: 'photo' })),
  created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 8e7).toISOString(), seen: false, reactions: {}, my_reaction: null, comment_count: 0, extras, social: { mentions, going: 0, im_going: false, tour: null } })
const posts = [
  row('ribbon', [0, 1, 2, 3], { look: 'ribbon', places: ['Ratargul', 'Jaflong', '', ''], location: 'Ratargul · Jaflong', song }, [friend]),
  ...['', 'swipe', 'pile', 'stairs', 'weave', 'kite', 'marigold', 'fan', 'tape', 'film'].map((look, i) => row(look || 'mosaic', [i % 8, (i + 1) % 8, 'v', (i + 3) % 8, (i + 4) % 8, (i + 5) % 8, (i + 6) % 8], { look: look || undefined, places: i % 2 ? undefined : ['Sajek Valley', '', '', 'Cox’s Bazar', '', '', ''] })),
  ...['', 'tape', 'film', 'ticket'].map((look, i) => row('one ' + look, [i + 3], { look: look || undefined, places: ['Kuakata'], location: 'Kuakata' }, i ? [] : [friend, { ...friend, id: 'f2', name: 'Sadia Islam', shook: false }])),
]
const tale = (id, extras, mentions) => row(id, [4], extras, mentions)
await page.route('**/rpc/feed_page', post((r) => reply(r, posts)))
await page.route('**/rpc/stories_list', post((r) => reply(r, [tale('s1', { song, location: 'Bisanakandi', overlays: [{ t: 'location', v: 'Bisanakandi', x: 0.5, y: 0.3, s: 1 }, { t: 'location', v: 'Jaflong', x: 0.5, y: 0.7, s: 1 }] }, [friend]), tale('s2', {}, [])])))
await page.route('**/rpc/my_handshakes', post((r) => reply(r, [{ id: '22222222-2222-4222-8222-222222222222', full_name: 'Rafi Ahmed', avatar: null }])))
await page.route('**/rpc/record_story_view', post((r) => reply(r, null)))
await page.route('**/object/sign/feed-media', post((r) => reply(r, r.request().postDataJSON().paths.map((path) => ({ path, signedURL: `/object/sign/feed-media/${path}?token=x`, error: null })))))
await page.route('**/object/sign/feed-media/**', (r) => { const n = new URL(r.request().url()).pathname.split('/').pop(); return n === 'v.mp4' ? part(r, readFileSync(clip), 'video/mp4') : part(r, pictures[+n[0]], 'image/jpeg') })
const uploads = []
await page.route('**/storage/v1/object/feed-media/**', post((r) => (r.request().method() === 'POST' && uploads.push(r.request().url()), reply(r, { Key: 'x', Id: 'x' }))))
for (const f of ['create_feed_post', 'create_story', 'attach_feed_media', 'set_post_extras', 'publish_unchecked', 'delete_feed_post']) await page.route(`**/rpc/${f}`, post((r) => ((sent[f] = r.request().postDataJSON()), reply(r, f.startsWith('create') ? '11111111-1111-4111-8111-111111111111' : null))))
await page.route('**/functions/v1/feed-scan', post((r) => reply(r, { status: 'published', reason: '' })))
const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

// ---- the feed
await page.goto(base + '/')
if (HL) { // pictures only: the steps below read English
  await page.locator('.look-sheet').first().waitFor()
  await page.waitForTimeout(1200)
  await page.locator('.look-sheet').first().scrollIntoViewIfNeeded(); await page.waitForTimeout(900); await shot('feed')
  await browser.close(); process.exit(0)
}
await page.getByRole('button', { name: 'Open the photo 1, Ratargul' }).waitFor()
if (ONLY.includes('feed')) {
await page.locator('.pair.is-met').first().waitFor({ state: 'attached', timeout: 1000 }).catch(() => {})
const articles = page.locator('article, .glass-panel').filter({ has: page.locator('.look-tile, .look-one') })
for (const [n, p] of [...posts.entries()].filter(([n]) => OUT || n < 3)) {
  const card = page.locator('[class*="look-"]').filter({ has: page.locator('img, video') }).and(page.locator('.look-sheet, .look-mosaic, .look-swipe, .look-film, .look-pile, .look-tape, .look-one')).nth(n)
  await card.scrollIntoViewIfNeeded()
  await page.waitForFunction((e) => [...e.querySelectorAll('img')].some((i) => i.naturalWidth), await card.elementHandle())
  await page.waitForTimeout(OUT ? 500 : 50)
  if (OUT) await card.screenshot({ path: join(OUT, `look-${String(n).padStart(2, '0')}-${p.id.replace(' ', '-')}-${W}-${THEME}.png`) })
}
assert.equal(await wide(), 0, 'nothing is wider than the screen')
await page.getByRole('button', { name: 'Open the photo 1, Ratargul' }).scrollIntoViewIfNeeded()
await page.waitForTimeout(1500); await shot('feed')
await reach('feed', '[class*=look-]')
ok(`${posts.length} posts in their looks, no sideways scroll`)

if (plays) {
  await page.getByRole('button', { name: 'Play the song' }).first().click()
  await page.getByRole('button', { name: 'Stop the song' }).waitFor()
  await page.waitForTimeout(400)
  await page.getByRole('button', { name: 'Stop the song' }).click()
  await page.getByRole('button', { name: 'Play the song' }).first().waitFor()
  ok('a song starts and stops from the post')
}

// ---- the full view: swipe
await page.getByRole('button', { name: 'Open the photo 2, Jaflong' }).click()
await page.getByText('2/4').waitFor()
await page.locator('.full-place', { hasText: 'Jaflong' }).waitFor()
await page.waitForTimeout(400); await shot('full'); await reach('full view', '.full-media')
await page.locator('.full-strip').evaluate((e) => e.scrollBy({ left: e.clientWidth }))
await page.getByText('3/4').waitFor()
assert.equal(await page.locator('.full-place').count(), 0, 'photo 3 has no place')
await page.keyboard.press('ArrowRight'); await page.getByText('4/4').waitFor()
await page.keyboard.press('Escape'); await page.locator('.full-media').waitFor({ state: 'detached' })
ok('a tap opens the right photo, a swipe goes on, each with its place')

// ---- the story viewer
await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(700); await shot('tray')
await page.getByRole('button', { name: "Nusrat Jahan's story" }).click()
const view = page.getByRole('dialog')
await view.getByText('Rafi Ahmed').first().waitFor()
assert.equal(await view.getByText('Bisanakandi').count() >= 1 && await view.getByText('Jaflong').count() >= 1, true)
await page.waitForTimeout(1500); await shot('story'); await reach('story', '[role=dialog]')
await page.keyboard.press('Escape'); if (await view.count()) await view.getByRole('button', { name: 'Close' }).click()
ok('a story shows both people, two places and its song')

}

// ---- writing a post
if (ONLY.includes('post')) {
await page.getByRole('button', { name: /What's on your mind/ }).first().click()
const d = page.getByRole('dialog')
await d.locator('input[type=file]').first().setInputFiles(files([0, 1, film, 2, 3]))
await d.getByRole('radio', { name: 'Marigold' }).click()
await d.getByRole('button', { name: 'Add a place to photo 2' }).click()
await d.getByText('Where is photo 2?').waitFor()
await d.getByRole('textbox', { name: /place|where/i }).first().fill('Lalakhal')
await page.waitForTimeout(300); await shot('place')
await d.getByRole('button', { name: 'Use "Lalakhal"' }).click()
await d.locator('textarea').fill('Five from the trip'); await d.getByRole('radio', { name: 'Marigold' }).scrollIntoViewIfNeeded(); await page.waitForTimeout(500); await shot('compose'); await reach('writing a post', '[role=dialog]')
await d.getByRole('button', { name: 'Tag', exact: true }).click(); await d.getByRole('button', { name: 'Tag Rafi Ahmed' }).waitFor(); await shot('tag'); await d.getByRole('button', { name: 'Tag Rafi Ahmed' }).click()
await d.getByRole('button', { name: 'Music', exact: true }).click()
await d.getByRole('searchbox', { name: 'Search a song' }).fill('mukti piano')
await d.getByText('Amar mukti aloy aloy (piano)').first().waitFor()
await page.waitForTimeout(300); await shot('songs'); await reach('songs', '[role=dialog]')
if (plays) await d.getByRole('button', { name: /Listen to Amar mukti/ }).first().click(), await d.getByRole('button', { name: /Stop Amar mukti/ }).first().waitFor()
await d.getByText('Amar mukti aloy aloy (piano)').first().click()
await d.getByRole('slider', { name: 'Where the part starts' }).fill('42'); await d.getByRole('radio', { name: '10 seconds' }).click()
await page.waitForTimeout(900); await shot('part'); await reach('part of the song', '[role=dialog]')
await d.getByRole('button', { name: 'Use this part' }).click()
assert.equal(await d.evaluate((e) => e.scrollWidth - e.clientWidth), 0)
if (!process.env.LOOK) {
  await d.getByRole('button', { name: 'Post', exact: true }).click()
  await d.waitFor({ state: 'detached', timeout: 1500 })
  await page.getByText('Your post is live').waitFor({ timeout: 60000 })
  const x = sent.set_post_extras.p_extras
  assert.deepEqual([x.look, x.places, x.song.from, x.song.len, Object.keys(x.song).filter((k) => x.song[k] !== undefined).sort()], ['marigold', ['', 'Lalakhal', '', '', ''], 42, 10, ['from', 'id', 'len', 'own']])
  assert.deepEqual(sent.attach_feed_media.p_media.map((m) => m.kind), ['photo', 'photo', film === 'v' ? 'video' : 'photo', 'photo', 'photo'])
  assert.ok(JSON.stringify(sent.set_post_extras).includes('22222222-2222-4222-8222-222222222222'), 'the tag is sent')
  ok('a post with 5 files, a look, a place, a song part and a handshake tag is sent')
}

}

// ---- a story of several photos
if (ONLY.includes('story')) {
await page.goto(base + '/'); uploads.length = 0
await page.locator('section[aria-label="Stories"] input[type=file]').first().setInputFiles(files([4, 5, 6, 7]))
const s = page.getByRole('dialog')
await s.getByRole('radio', { name: 'Kite' }).waitFor(); await shot('layouts')
for (const l of ['Ribbon', 'Stairs', 'Weave', 'Marigold', 'Fan', 'Kite']) {
  await s.getByRole('radio', { name: l }).click(); await s.locator('canvas').waitFor(); await page.waitForTimeout(120)
  if (OUT) await s.locator('canvas').screenshot({ path: join(OUT, `sheet-${l}-${W}.png`) })
}
const box = await s.locator('canvas').boundingBox(), before = await s.locator('canvas').evaluate((c) => c.toDataURL().length + c.toDataURL())
await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.12)
await s.getByRole('button', { name: 'Bigger' }).click({ clickCount: 3 })
await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.12); await page.mouse.down(); await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height * 0.12 + 30, { steps: 5 }); await page.mouse.up()
assert.notEqual(before, await s.locator('canvas').evaluate((c) => c.toDataURL().length + c.toDataURL()), 'the photo moved in its shape')
await s.getByRole('button', { name: 'Change places with the next photo' }).click()
await page.waitForTimeout(200); await shot('sheet'); await reach('story layout', '[role=dialog]')
for (const place of ['Sajek', 'Bandarban']) {
  await s.getByRole('button', { name: 'More', exact: true }).click()
  await s.getByRole('button', { name: 'Place', exact: true }).click()
  if (place === 'Sajek') await shot('attach')
  await s.getByRole('textbox', { name: /place|where/i }).first().fill(place); await s.getByRole('button', { name: `Use "${place}"` }).click()
}
await page.waitForTimeout(300); await shot('sheet-places'); await reach('story places', '[role=dialog]')
// what goes up, read in the page: Safari's engine does not hand files to this script
await page.evaluate(() => { const add = FormData.prototype.append; FormData.prototype.append = function (k, v, ...x) { if (v instanceof Blob) window.sentFile = createImageBitmap(v).then((i) => [v.type, v.size > 50000, i.width, i.height]); return add.call(this, k, v, ...x) } })
await s.getByRole('button', { name: 'Share', exact: true }).click()
await s.waitFor({ state: 'detached', timeout: 1500 }) // it closes at once and goes on in the background
await page.getByText('Your story is live for 24 hours.').waitFor({ timeout: 30000 })
assert.equal(sent.set_post_extras.p_extras.location, 'Sajek · Bandarban')
assert.deepEqual(sent.set_post_extras.p_extras.overlays.filter((o) => o.t === 'location').map((o) => o.v), ['Sajek', 'Bandarban'])
assert.deepEqual([uploads.length, await page.evaluate(() => window.sentFile)], [1, ['image/jpeg', true, 1080, 1920]], 'one picture goes up')
ok('four photos become one story with two places')

}

// ---- a song that Wikimedia has removed must not break the post
gone = true
await page.goto(base + '/')
await page.getByRole('button', { name: 'Play the song' }).first().click()
await page.getByText('This song is not available any more.').first().waitFor()
ok('a removed song only shows a note')
assert.deepEqual(errors, [])
await browser.close()
