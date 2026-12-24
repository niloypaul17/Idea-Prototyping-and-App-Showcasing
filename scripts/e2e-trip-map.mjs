// Browser check of the trip map: node scripts/e2e-trip-map.mjs [dist|url] [folder for pictures]
// Mitu makes a tour and a party (deleted at the end) and "travels" with a pretend position: record, change, a reload in the
// middle, a gap, stop, replay, both pictures, share. Rafi (in the tour) sees it without the ends and cannot delete it.
// The party's map records nothing. Then the open trip on five screen sizes, light and dark.
import assert from 'node:assert/strict'
import { launch, signedIn, openContext } from './lib/look.mjs'

const [target = 'dist', out] = process.argv.slice(2)
const [mitu, rafi] = await Promise.all([signedIn(), signedIn('rafi.demo@haatmilao.test')])
const browser = await launch()
const ids = []
const day = (n) => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10)
const ok = (what) => console.log('✔', what)
const must = ({ data, error }) => { if (error) throw error; return data }
const HOME = { latitude: 24.8949, longitude: 91.8687 } // Sylhet, near the bridge
const at = (north, east = 0) => ({ latitude: HOME.latitude + north / 111195, longitude: HOME.longitude + east / 100880, accuracy: 9 })
const setup = async (user, look) => {
  const c = await openContext(browser, { target, user, ...look })
  await c.ctx.grantPermissions(['geolocation'], { origin: c.base })
  await c.ctx.addInitScript(() => {
    navigator.canShare = undefined // save the picture instead of opening the share sheet
    const real = Date.now.bind(Date)
    Date.now = () => real() + Number(sessionStorage.getItem('skip') ?? 0) // so a trip of minutes takes seconds
  })
  return c
}
try {
  const tour = must(await mitu.db.rpc('create_tour', { p_title: 'Trip map test', p_destination: 'Lakkatura', p_start: day(0), p_end: day(1), p_meet_label: null, p_meet_lat: null, p_meet_lng: null, p_meet_at: null }))
  ids.push(tour)
  must(await mitu.db.rpc('set_tour_destination', { p_tour: tour, p_name: 'Lakkatura tea garden', p_lat: at(3900).latitude, p_lng: at(0, 700).longitude }))
  must(await mitu.db.rpc('add_tour_checkpoint', { p_tour: tour, p_name: 'Shahjalal Dargah', p_lat: at(1500).latitude, p_lng: at(0, 150).longitude }))
  const party = must(await mitu.db.rpc('create_event', { p_type: 'party', p_title: 'Trip map party', p_destination: 'Zindabazar', p_start: day(3), p_end: null, p_lat: HOME.latitude, p_lng: HOME.longitude, p_meet_at: null, p_budget: null }))
  ids.push(party)
  must(await rafi.db.rpc('join_tour', { p_code: must(await mitu.db.from('tours').select('invite_code').eq('id', tour).single()).invite_code }))

  const { ctx, base } = await setup(mitu, { width: 375, height: 812, theme: 'light' })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const shot = async (name, p = page) => out && p.screenshot({ path: `${out}/trip-${name}.jpg`, type: 'jpeg' })
  const go = async (north, east, secs = 30) => {
    await page.evaluate((s) => sessionStorage.setItem('skip', String(Number(sessionStorage.getItem('skip') ?? 0) + s * 1000)), secs)
    await ctx.setGeolocation(at(north, east))
    await page.waitForTimeout(260)
  }
  const press = (name, p = page) => p.getByRole('button', { name, exact: true }).click()
  const number = (label) => page.locator('dl > div', { hasText: label }).locator('dd').innerText()

  await ctx.setGeolocation(at(0))
  await page.goto(`${base}/events/${tour}?tab=map`)
  await page.getByText('Record a trip').waitFor()
  await page.locator('.trip-map .map-stop').first().waitFor()
  await page.waitForTimeout(1500)
  await shot('idle-375')
  await press('Bus')
  await press('Start')
  await page.getByText('Recording', { exact: true }).waitFor()
  for (let i = 1; i <= 8; i++) await go(i * 250, i * 30)
  const first = parseFloat(await number('Distance'))
  assert.ok(Math.abs(first - 2.01) < 0.15, `distance ${first}`)
  assert.match(await number('Speed'), /3\d km\/h/)
  await shot('recording-375')
  ok(`recording: ${first} km, ${await number('Time')}, ${await number('Speed')}`)

  await press('Change')
  await press('Walk')
  for (let i = 1; i <= 4; i++) await go(2000 + i * 40, 240)
  await page.locator('.chat-panel a[href="/events"], .chat-head-btn').first().waitFor()
  await page.reload()
  await page.getByText('Paused', { exact: true }).waitFor()
  const kept = parseFloat(await number('Distance'))
  assert.ok(Math.abs(kept - first - 0.16) < 0.05, `after the reload ${kept}`)
  ok(`a closed tab loses nothing: ${kept} km, paused`)

  await go(3000, 500, 600)
  await press('Continue')
  for (let i = 1; i <= 5; i++) await go(3000 + i * 40, 500 + i * 10)
  assert.ok(Math.abs(parseFloat(await number('Distance')) - kept - 0.2) < 0.08, 'the gap is not counted')
  ok('the part without the phone is a gap, not a line')

  await page.evaluate(() => { history.pushState({}, '', '/events'); dispatchEvent(new PopStateEvent('popstate')) })
  await page.locator('.trip-running').waitFor()
  await shot('elsewhere-375')
  await go(3260, 560)
  await page.locator('.trip-running').click()
  await page.getByText('Recording', { exact: true }).waitFor()
  ok('it goes on while another page is open, and the sign leads back')

  await press('Stop')
  await page.getByText('only on this phone').waitFor()
  await page.getByText('Places on the way: Shahjalal Dargah').waitFor()
  await page.waitForTimeout(1800)
  await shot('done-375')
  await press('Replay in 3D')
  await page.waitForTimeout(4500)
  await shot('replay-375')
  await press('Stop the replay')
  ok('stopped: numbers, places on the way, replay')

  for (const [name, h] of [['Post picture', 1350], ['Story picture', 1920]]) {
    const [file] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), press(name)])
    const path = out ? `${out}/picture-${h}.jpg` : await file.path()
    if (out) await file.saveAs(path)
    const { readFileSync } = await import('node:fs')
    const b = readFileSync(path)
    let i = 2
    while (b[i + 1] < 0xc0 || b[i + 1] > 0xc3) i += 2 + b.readUInt16BE(i + 2)
    assert.deepEqual([b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)], [1080, h])
  }
  ok('both pictures: 1080 x 1350 and 1080 x 1920')

  await press('Share with the group')
  await page.getByText('Shared. The people in this tour can see it now.').waitFor()
  assert.equal(await page.getByText('only on this phone').count(), 0)
  const [saved] = must(await rafi.db.from('tour_trips').select('*').eq('tour_id', tour))
  const pts = saved.parts.flatMap((p) => p.p)
  const away = (p, q) => Math.hypot((p[1] - q.latitude) * 111195, (p[0] - q.longitude) * 100880)
  assert.ok(pts.length > 3 && pts.length <= 500 && pts.every((p) => away(p, at(0)) >= 199 && away(p, at(3260, 560)) >= 199))
  ok(`shared without the first and last 200 m (${pts.length} points)`)

  const other = await setup(rafi, { width: 414, height: 896, theme: 'dark' })
  const p2 = await other.ctx.newPage()
  await p2.goto(`${other.base}/events/${tour}?tab=map`)
  await p2.getByRole('button', { name: /Trip of/ }).click()
  await p2.getByText('Replay in 3D').waitFor()
  assert.equal(await p2.getByText('Delete this trip').count(), 0)
  await p2.goto(`${other.base}/events/${party}?tab=map`)
  ok('a friend sees the trip and cannot delete it')

  const p3 = await ctx.newPage()
  await p3.goto(`${base}/events/${party}?tab=map`)
  await p3.locator('.tour-map').waitFor()
  assert.equal(await p3.getByText('Record a trip').count() + await p3.getByText('Where we went').count(), 0)
  ok('a party keeps the simple map: no recording, no route picture')

  // one pair at a time: ten 3D maps at once are too much for a computer without a graphics card
  if (out) for (const [width, height] of [[375, 812], [414, 896], [1280, 800], [1440, 900], [1920, 1080]]) await Promise.all(['light', 'dark'].map(async (theme) => {
    const c = await setup(mitu, { width, height, theme, lang: theme === 'dark' && width === 414 ? 'bn' : undefined })
    const p = await c.ctx.newPage()
    await p.goto(`${c.base}/events/${tour}?tab=map`)
    await p.locator('button[aria-expanded]', { hasText: /My trip|আমার যাত্রা/ }).click()
    await p.locator('.trip-map .map-stop').first().waitFor() // the map is there
    await p.waitForTimeout(2200)
    await p.locator('.chat-panel-body').evaluate((e) => e.scrollTo(0, 0))
    await shot(`open-${width}-${theme}`, p)
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll('.chat-panel-body')].some((e) => e.scrollWidth > e.clientWidth)), false, `${width} scrolls sideways`)
    const tiny = await p.evaluate(() => [...document.querySelectorAll('.chat-panel-body button')].filter((b) => b.offsetHeight && b.offsetHeight < 36).map((b) => b.innerText || b.title))
    assert.deepEqual(tiny, [])
    await c.ctx.close()
  }))
  if (out) ok('five sizes, light and dark: nothing scrolls sideways, no tiny buttons')

  await press('Delete this trip')
  await press('Yes, delete')
  await page.getByRole('button', { name: /My trip/ }).waitFor({ state: 'detached' })
  assert.equal(must(await mitu.db.from('tour_trips').select('id').eq('tour_id', tour)).length, 0)
  ok('the maker deletes it')
  assert.deepEqual(errors, [])
} finally {
  for (const id of ids) await mitu.db.rpc('delete_tour', { p_tour: id })
  await browser.close()
}
